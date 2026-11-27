// All data handling in one file: file syntax, schema checks, loading and the site model. Run `node lib/data.js [dir]` to check a data folder.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as huml from '@huml-lang/huml';
import Ajv from 'ajv';

// ---- File syntax. The only code that knows the format; change it here. ----

export const EXT = 'huml';
const DIRECTIVE = '%HUML v0.2.0';

// Parse text into plain values. Errors name the file and the line.
export function parse(text, file) {
  try {
    return huml.parse(text);
  } catch (err) {
    throw new Error(`${file}: ${err.message}`, { cause: err });
  }
}

// Serialize plain values, with the version line the parser requires.
export function stringify(value) {
  return `${DIRECTIVE}\n${huml.stringify(value)}`;
}

// ---- Schema checks. Each returns messages, empty when valid. ----

const ajv = new Ajv({ allErrors: true });
ajv.addSchema(JSON.parse(readFileSync(new URL('../schema/irof.schema.json', import.meta.url), 'utf8')));

const checker = (name) => {
  const validate = ajv.compile({ $ref: `irof#/$defs/${name}` });
  return (record) => {
    validate(record);
    return (validate.errors ?? []).filter((e) => e.keyword !== 'if').map((e) => `${e.instancePath || '/'} ${e.message}`);
  };
};

export const validateOrg = checker('org');
export const validateSoftware = checker('software');
export const isSlug = ajv.compile({ $ref: 'irof#/$defs/slug' });

// ---- Loading. Collects every problem, then fails once. ----

export class DataError extends Error {
  constructor(file, message) {
    super(`${file}: ${message}`);
    this.file = file;
  }
}

// The parser message already holds the file name, so use the inner one.
const reason = (err) => err.cause?.message ?? err.message;

const read = async (dataDir, file) => parse(await readFile(path.join(dataDir, file), 'utf8'), file);

// Reads a table file: a map of slug to record. Every problem is reported against the file and slug.
async function readTable(dataDir, name, validate, fail) {
  const file = `${name}.${EXT}`;
  try {
    return Object.entries(await read(dataDir, file)).flatMap(([slug, record]) => {
      const problems = validate(record);
      if (!isSlug(slug)) problems.push(`"${slug}" is not a valid slug`);
      problems.forEach((p) => fail(file, `${slug}: ${p}`));
      return problems.length ? [] : [{ ...record, slug }];
    });
  } catch (err) {
    fail(file, reason(err));
    return [];
  }
}

async function readVocab(dataDir, fail) {
  const file = `vocab.${EXT}`;
  try {
    const { categories, org_types } = await read(dataDir, file);
    if (![categories, org_types].every((l) => Array.isArray(l) && l.every((v) => typeof v === 'string'))) {
      throw new Error('categories and org_types must be lists of strings');
    }
    return { categories, orgTypes: org_types };
  } catch (err) {
    fail(file, reason(err));
    return { categories: [], orgTypes: [] };
  }
}

const unknownIn = (slugs, known) => slugs.filter((slug) => !known.has(slug));
const repeated = (slugs) => slugs.filter((slug, i) => slugs.indexOf(slug) !== i);

function checkLinks({ orgs, software, vocab }, fail) {
  const orgsFile = `orgs.${EXT}`;
  const softwareFile = `software.${EXT}`;
  const known = new Set(software.map((s) => s.slug));
  const categories = new Set(vocab.categories);

  for (const org of orgs) {
    const slugs = org.stack.map((a) => a.software);
    unknownIn(slugs, known).forEach((s) => fail(orgsFile, `${org.slug}: stack names unknown software "${s}"`));
    repeated(slugs).forEach((s) => fail(orgsFile, `${org.slug}: stack names "${s}" more than once`));
    if (org.stage === 'listed' && !org.stack.length) {
      fail(orgsFile, `${org.slug}: a listed org needs at least one entry in its stack`);
    }
  }

  for (const item of software) {
    if (!categories.has(item.category)) fail(softwareFile, `${item.slug}: category "${item.category}" is not in the vocabulary`);
    unknownIn(item.depends_on ?? [], known).forEach((s) => fail(softwareFile, `${item.slug}: depends_on names unknown software "${s}"`));
  }
}

// Returns the whole data set, or throws an AggregateError holding every DataError found.
export async function loadAll(dataDir) {
  const errors = [];
  const fail = (file, message) => errors.push(new DataError(file, message));

  const data = {
    orgs: await readTable(dataDir, 'orgs', validateOrg, fail),
    software: await readTable(dataDir, 'software', validateSoftware, fail),
    vocab: await readVocab(dataDir, fail),
  };
  checkLinks(data, fail);

  if (errors.length) throw new AggregateError(errors, [`${errors.length} data problem(s):`, ...errors.map((e) => e.message)].join('\n'));
  return data;
}

// ---- Site model. Pure: loaded data in, what the pages need out. ----

const keyOf = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const byName = (a, b) => a.name.localeCompare(b.name);

// Groups items by a field into facets, sorted by label. Each facet knows its page path and title,
// so one template can render every kind. Empty groups never exist.
const facetsBy = (items, field, { base, kind, title }) =>
  [...Map.groupBy(items, (item) => item[field])]
    .map(([label, members]) => ({ key: keyOf(label), label, kind, path: `${base}${keyOf(label)}/`, title: title(label), items: members }))
    .sort((a, b) => a.label.localeCompare(b.label));

// Keeps listed orgs only, resolves each org's stack to software records, links each software back
// to the orgs that name it, and builds the facets.
// depends_on is resolved one level to plain records and never followed, so a cycle cannot loop.
export function derive({ orgs, software }) {
  const bySlug = new Map(software.map((item) => [item.slug, item]));
  const asWritten = orgs.filter((org) => org.stage === 'listed').sort(byName);
  const listed = asWritten.map((org) => ({
    ...org,
    place: [org.city, org.state].filter(Boolean).join(', '),
    software: org.stack.map((a) => bySlug.get(a.software)),
  }));
  const usedBy = (slug) =>
    listed.flatMap((org) => org.stack.filter((a) => a.software === slug).map((adoption) => ({ org, adoption })));
  const items = software
    .map((item) => ({
      ...item,
      usedBy: usedBy(item.slug),
      dependencies: (item.depends_on ?? []).map((slug) => bySlug.get(slug)),
    }))
    .sort(byName);

  const facets = {
    orgType: facetsBy(listed, 'type', { base: '/orgs/type/', kind: 'orgs', title: (label) => `Organisations of type ${label}` }),
    state: facetsBy(listed, 'state', { base: '/orgs/state/', kind: 'orgs', title: (label) => `Organisations in ${label}` }),
    category: facetsBy(items, 'category', { base: '/software/category/', kind: 'software', title: (label) => `Software in category ${label}` }),
  };

  return {
    orgs: listed,
    software: items,
    facets,
    facetPages: Object.values(facets).flat(),
    published: { orgs: asWritten, software: [...software].sort(byName) },
    stats: { orgs: listed.length, software: items.length },
  };
}

// ---- Issue form to org. Turns a GitHub issue-form body into a pending org entry. ----

// Field name to the label the issue form shows, which GitHub also writes as the heading in the body.
export const ISSUE_FIELDS = {
  name: 'Organisation name',
  type: 'Type',
  state: 'State',
  city: 'City',
  website: 'Website',
  description: 'Description',
  evidence_url: 'Evidence URL',
  software: 'Software',
  consent: 'Consent',
};

// Splits an issue body into label to value. CRLF and trailing spaces are cleaned first.
const sections = (body) => {
  const clean = body.replace(/\r\n?/g, '\n').split('\n').map((line) => line.trimEnd()).join('\n');
  return Object.fromEntries(
    clean.split(/^### /m).slice(1).map((part) => {
      const [label, ...value] = part.split('\n');
      return [label.trim(), value.join('\n').trim()];
    }),
  );
};

// Returns the org as a HUML entry to append, or throws a message a maintainer can act on.
// `known` is { orgs: slugs, software: records }. Nothing about the submitter is read or kept.
export function issueToOrg(body, known, now = new Date()) {
  const got = sections(body);
  const field = (key) => (/^_No response_$/i.test(got[ISSUE_FIELDS[key]] ?? '') ? '' : (got[ISSUE_FIELDS[key]] ?? ''));

  if (!/^- \[x\]/im.test(field('consent'))) throw new Error('the consent checkbox is not ticked');

  const slug = keyOf(field('name'));
  if (known.orgs.includes(slug)) throw new Error(`"${slug}" already exists in orgs.${EXT}, nothing was written`);

  const lines = field('software').split('\n').map((line) => line.replace(/^[-*]\s*/, '').trim()).filter(Boolean);
  const find = (text) => known.software.find((s) => s.slug === keyOf(text) || keyOf(s.name) === keyOf(text));
  const unknown = lines.filter((line) => !find(line));
  if (unknown.length) throw new Error(`software not in the directory yet: ${unknown.join(', ')}`);

  const org = {
    name: field('name'),
    type: field('type'),
    state: field('state'),
    ...(field('city') && { city: field('city') }),
    website: field('website'),
    description: field('description'),
    stage: 'pending',
    evidence_url: field('evidence_url'),
    updated: now.toISOString().slice(0, 10),
    stack: [...new Set(lines.map((line) => find(line).slug))].map((software) => ({ software })),
  };
  const problems = validateOrg(org);
  if (problems.length) throw new Error(`the issue is not a valid organisation:\n${problems.join('\n')}`);
  return { slug, block: huml.stringify({ [slug]: org }) };
}

// Appends the org to orgs.huml. If the data no longer loads, the file is put back as it was.
export async function addOrg(dataDir, body, now) {
  const file = path.join(dataDir, `orgs.${EXT}`);
  const before = await readFile(file, 'utf8');
  const data = await loadAll(dataDir);
  const { slug, block } = issueToOrg(body, { orgs: data.orgs.map((o) => o.slug), software: data.software }, now);
  await writeFile(file, `${before.trimEnd()}\n${block}`);
  try {
    await loadAll(dataDir);
  } catch (err) {
    await writeFile(file, before);
    throw err;
  }
  return slug;
}

// ---- Command line ----
//   node lib/data.js [dir]                       check the data, print every problem, exit non-zero on any
//   node lib/data.js add-org <issue-file> [dir]  append the org in an issue body, print its slug

if (import.meta.main) {
  const [first, ...rest] = process.argv.slice(2);
  try {
    if (first === 'add-org') {
      console.log(await addOrg(rest[1] ?? 'data', await readFile(rest[0], 'utf8')));
    } else {
      const data = await loadAll(first ?? 'data');
      console.log(`data ok :: ${data.orgs.length} orgs, ${data.software.length} software`);
    }
  } catch (err) {
    (err.errors ?? [err]).forEach((e) => console.error(e.message));
    process.exitCode = 1;
  }
}
