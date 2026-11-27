import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse, stringify, validateOrg, validateSoftware, loadAll, derive, issueToOrg, addOrg, ISSUE_FIELDS, DataError } from '../lib/data.js';
import { org, software, tree } from './helpers.js';

const run = promisify(execFile);

const withoutKey = (obj, key) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key));
const withStack = (change) => org({ stack: [{ ...org().stack[0], ...change }] });

// ---- file syntax ----

const sample = `%HUML v0.2.0
name: "FOSS United"
description: "Runs on \\"open\\" & free software."
stack::
  - ::
    software: "frappe"
    role: "self-hosted"
`;

const parsed = {
  name: 'FOSS United',
  description: 'Runs on "open" & free software.',
  stack: [{ software: 'frappe', role: 'self-hosted' }],
};

test('parses the sample org', () => {
  assert.deepEqual(parse(sample, 'sample.huml'), parsed);
});

test('error names the line', () => {
  const badIndent = '%HUML v0.2.0\nname: "x"\nstack::\n   - ::\n';
  assert.throws(() => parse(badIndent, 'sample.huml'), /sample\.huml.*4/);
});

test('round trips', () => {
  assert.deepEqual(parse(stringify(parsed), 'x'), parsed);
});

test('output starts with the version directive', () => {
  assert.match(stringify(parsed), /^%HUML v0\.2\.0\n/);
});

test('survives trailing space and quote in a string', () => {
  const value = { description: 'He said "hi" & left ' };
  assert.deepEqual(parse(stringify(value), 'x'), value);
});

// ---- schema ----

test('accepts a minimal listed org', () => {
  assert.deepEqual(validateOrg(org()), []);
});

test('rejects a missing evidence_url when stage is listed', () => {
  assert.notDeepEqual(validateOrg(withoutKey(org(), 'evidence_url')), []);
});

test('accepts a pending org without evidence_url', () => {
  assert.deepEqual(validateOrg(withoutKey(org({ stage: 'pending' }), 'evidence_url')), []);
});

test('rejects description over 280 characters', () => {
  assert.notDeepEqual(validateOrg(org({ description: 'x'.repeat(281) })), []);
});

test('rejects status and role, data shows only what a source said', () => {
  assert.notDeepEqual(validateOrg(withStack({ status: 'using' })), []);
  assert.notDeepEqual(validateOrg(withStack({ role: 'self-hosted' })), []);
});

test('rejects org type outside company|non-profit|government|education|community|other', () => {
  assert.notDeepEqual(validateOrg(org({ type: 'club' })), []);
});

test('rejects a website that is not an http url', () => {
  assert.notDeepEqual(validateOrg(org({ website: 'javascript:alert(1)' })), []);
});

test('accepts an extra map', () => {
  assert.deepEqual(validateOrg(org({ extra: { employees: 40 } })), []);
});

test('rejects an unknown top-level field', () => {
  assert.notDeepEqual(validateOrg(org({ colour: 'blue' })), []);
});

test('accepts software with SPDX license string', () => {
  assert.deepEqual(validateSoftware(software({ license: 'MIT OR Apache-2.0' })), []);
});

test('accepts software without a license', () => {
  assert.deepEqual(validateSoftware(withoutKey(software(), 'license')), []);
});

// ---- loader ----

const errorsOf = async (dir) => {
  try {
    await loadAll(dir);
  } catch (err) {
    return err.errors;
  }
  return assert.fail('expected loadAll to fail');
};

// Changes fields of one record, or adds the record, inside a table file.
const change = (file, slug, patch) => (files) => ({
  ...files,
  [file]: { ...files[file], [slug]: { ...files[file][slug], ...patch } },
});

test('loads a valid tree', async () => {
  const data = await loadAll(await tree());
  assert.equal(data.orgs[0].slug, 'foss-united');
  assert.equal(data.software[0].slug, 'frappe');
  assert.deepEqual(data.vocab, { categories: ['productivity'], orgTypes: ['non-profit'] });
});

test('fails when a key is not a valid slug', async () => {
  const errors = await errorsOf(await tree(change('orgs.huml', 'FOSS_United', org())));
  assert.ok(errors.some((e) => e.file === 'orgs.huml' && /FOSS_United.*slug/.test(e.message)));
});

test('fails on duplicate software in one stack', async () => {
  const twice = { software: 'frappe' };
  const errors = await errorsOf(await tree(change('orgs.huml', 'foss-united', { stack: [...org().stack, twice] })));
  assert.ok(errors.some((e) => /more than once/.test(e.message)));
});

test('fails on unknown software slug in a stack', async () => {
  const stack = [{ software: 'nothing' }];
  const errors = await errorsOf(await tree(change('orgs.huml', 'foss-united', { stack })));
  assert.ok(errors.some((e) => /unknown software "nothing"/.test(e.message)));
});

test('fails on unknown software slug in depends_on', async () => {
  const errors = await errorsOf(await tree(change('software.huml', 'frappe', { depends_on: ['nothing'] })));
  assert.ok(errors.some((e) => /unknown software "nothing"/.test(e.message)));
});

test('fails when a listed org has an empty stack', async () => {
  const stack = [];
  const errors = await errorsOf(await tree(change('orgs.huml', 'foss-united', { stack })));
  assert.ok(errors.some((e) => /at least one entry/.test(e.message)));
});

test('fails when a category is outside the vocabulary', async () => {
  const errors = await errorsOf(await tree(change('software.huml', 'frappe', { category: 'games' })));
  assert.ok(errors.some((e) => /category "games"/.test(e.message)));
});

test('reports the file and record in the error', async () => {
  const errors = await errorsOf(await tree(change('software.huml', 'frappe', { license: '' })));
  assert.ok(errors[0] instanceof DataError);
  assert.equal(errors[0].file, 'software.huml');
  assert.match(errors[0].message, /^software\.huml: frappe: /);
});

test('reports a parse error with its file and line', async () => {
  const broken = (files) => ({ ...files, 'orgs.huml': '%HUML v0.2.0\nfoss-united::\n  name: "x"\n   stage: "y"\n' });
  const errors = await errorsOf(await tree(broken));
  assert.match(errors[0].message, /orgs\.huml.*4/);
});

test('collects every error before failing', async () => {
  const both = (files) => change('software.huml', 'frappe', { category: 'games' })(change('orgs.huml', 'foss-united', { stage: 'maybe' })(files));
  const errors = await errorsOf(await tree(both));
  assert.ok(new Set(errors.map((e) => e.file)).size >= 2);
});

test('the error message lists every problem, so a build log shows the cause', async () => {
  const both = (files) => change('software.huml', 'frappe', { category: 'games' })(change('orgs.huml', 'foss-united', { stage: 'maybe' })(files));
  await assert.rejects(loadAll(await tree(both)), (err) => /software\.huml: frappe: category "games"/.test(err.message) && /orgs\.huml: foss-united: /.test(err.message));
});

test('command line exits 0 on a good tree and non-zero on a bad one', async () => {
  const check = (dir) => run('node', ['lib/data.js', dir]);
  await check(await tree());
  const bad = await tree(change('software.huml', 'frappe', { category: 'games' }));
  await assert.rejects(check(bad), (err) => err.code !== 0 && /category "games"/.test(err.stderr));
});

// ---- derive ----

const slugged = (slug, record, extra = {}) => ({ slug, ...record, ...extra });
const dataset = ({ orgs, software }) => ({ orgs, software, vocab: { categories: [], orgTypes: [] } });
const stackOf = (...slugs) => slugs.map((software) => ({ software }));

const site = () =>
  derive(
    dataset({
      orgs: [
        slugged('zed-org', org({ name: 'Zed Org', state: 'Tamil Nadu', stack: stackOf('frappe') })),
        slugged('alpha-org', org({ name: 'Alpha Org', type: 'company', stack: stackOf('frappe', 'redis') })),
        slugged('draft-org', org({ name: 'Draft Org', stage: 'pending', stack: stackOf('lonely') })),
        slugged('empty-org', org({ name: 'Empty Org', stack: [] })),
      ],
      software: [
        slugged('redis', software({ name: 'Redis', category: 'database' })),
        slugged('frappe', software({ name: 'Frappe' })),
        slugged('lonely', software({ name: 'Lonely', category: 'devtools' })),
      ],
    }),
  );

test('excludes pending orgs and sorts the rest by name', () => {
  assert.deepEqual(site().orgs.map((o) => o.slug), ['alpha-org', 'empty-org', 'zed-org']);
  assert.deepEqual(site().stats, { orgs: 3, software: 3 });
});

test('links software to the orgs that use it', () => {
  const frappe = site().software.find((s) => s.slug === 'frappe');
  assert.deepEqual(frappe.usedBy.map((u) => u.org.slug), ['alpha-org', 'zed-org']);
  assert.equal(frappe.usedBy[0].adoption.software, 'frappe');
});

test('a software only a pending org uses has an empty usedBy', () => {
  assert.deepEqual(site().software.find((s) => s.slug === 'lonely').usedBy, []);
});

test('gives each org its software records in stack order and a place', () => {
  const [alpha] = site().orgs;
  assert.deepEqual(alpha.software.map((s) => s.slug), ['frappe', 'redis']);
  assert.equal(alpha.place, 'Karnataka');
  assert.equal(site().orgs.find((o) => o.slug === 'zed-org').place, 'Tamil Nadu');
});

test('an org with an empty stack still derives', () => {
  assert.ok(site().orgs.some((o) => o.slug === 'empty-org' && o.stack.length === 0));
});

test('facets are sorted, keyed for urls and non-empty', () => {
  const { orgType, state, category } = site().facets;
  assert.deepEqual(state.map((f) => f.key), ['karnataka', 'tamil-nadu']);
  assert.equal(state[1].label, 'Tamil Nadu');
  assert.deepEqual(orgType.map((f) => f.label), ['company', 'non-profit']);
  assert.deepEqual(category.map((f) => f.key), ['database', 'devtools', 'productivity']);
  assert.deepEqual(category.find((f) => f.key === 'productivity').items.map((s) => s.slug), ['frappe']);
});

test('facets carry a path, kind and title, and facetPages lists them all', () => {
  const { facets, facetPages } = site();
  assert.deepEqual(facets.state[1], { key: 'tamil-nadu', label: 'Tamil Nadu', kind: 'orgs', path: '/orgs/state/tamil-nadu/', title: 'Organisations in Tamil Nadu', items: facets.state[1].items });
  assert.equal(facets.orgType[0].path, '/orgs/type/company/');
  assert.equal(facets.category[0].title, 'Software in category database');
  assert.equal(facets.category[0].kind, 'software');
  assert.equal(facetPages.length, facets.orgType.length + facets.state.length + facets.category.length);
});

test('published holds the listed orgs and all software as written, with no derived fields', () => {
  const { published } = site();
  assert.deepEqual(published.orgs.map((o) => o.slug), ['alpha-org', 'empty-org', 'zed-org']);
  assert.equal(published.software.length, 3);
  assert.ok(published.orgs.every((o) => !('place' in o) && !('software' in o)));
  assert.ok(published.software.every((s) => !('usedBy' in s) && !('dependencies' in s)));
});

test('a depends_on cycle does not hang', () => {
  const loop = derive(
    dataset({
      orgs: [],
      software: [
        slugged('a', software({ name: 'A', depends_on: ['b'] })),
        slugged('b', software({ name: 'B', depends_on: ['a'] })),
      ],
    }),
  );
  assert.deepEqual(loop.software.map((s) => s.depends_on), [['b'], ['a']]);
  assert.equal(loop.software[0].dependencies[0].slug, 'b');
  assert.equal(loop.software[0].dependencies[0].dependencies, undefined);
});

// ---- seed data ----

test('seed data loads and foss-united is listed', async () => {
  const data = await loadAll('data');
  const seeded = data.orgs.find((o) => o.slug === 'foss-united');
  assert.equal(seeded.stage, 'listed');
  assert.match(seeded.evidence_url, /^https:\/\/fossunited\.org\//);
});

// ---- issue form to org ----

const today = new Date('2026-12-01T10:00:00Z');

// Builds an issue body the way GitHub renders an issue form: a heading per field, then its value.
const issueBody = (overrides = {}) => {
  const fields = {
    name: 'FOSS 4ever',
    type: 'community',
    state: 'Kerala',
    city: 'Kochi',
    website: 'https://example.org',
    description: 'A community that runs on free software.',
    evidence_url: 'https://example.org/stack',
    software: 'Frappe',
    consent: '- [X] I confirm the evidence page is public and I may submit this organisation.',
    ...overrides,
  };
  return Object.entries(ISSUE_FIELDS).map(([key, label]) => `### ${label}\n\n${fields[key] || '_No response_'}\n`).join('\n');
};

const orgsFile = (dir) => path.join(dir, 'orgs.huml');

test('converts a full issue to a pending org that loadAll accepts', async () => {
  const dir = await tree();
  const slug = await addOrg(dir, issueBody(), today);
  const added = (await loadAll(dir)).orgs.find((o) => o.slug === slug);
  assert.equal(slug, 'foss-4ever');
  assert.deepEqual(added, {
    slug, name: 'FOSS 4ever', type: 'community', state: 'Kerala', city: 'Kochi', website: 'https://example.org',
    description: 'A community that runs on free software.', stage: 'pending', evidence_url: 'https://example.org/stack',
    updated: '2026-12-01', stack: [{ software: 'frappe' }],
  });
});

test('tolerates CRLF line endings and trailing spaces', async () => {
  const messy = issueBody().replace(/\n/g, '  \r\n');
  const [plain, crlf] = [await tree(), await tree()];
  await addOrg(plain, issueBody(), today);
  await addOrg(crlf, messy, today);
  assert.deepEqual((await loadAll(crlf)).orgs, (await loadAll(plain)).orgs);
});

test('keeps a quote, an ampersand and a tag inside a description', async () => {
  const dir = await tree();
  const description = 'He said "hi" & <b>left</b>';
  await addOrg(dir, issueBody({ description }), today);
  assert.equal((await loadAll(dir)).orgs.find((o) => o.slug === 'foss-4ever').description, description);
});

test('rejects an existing slug and writes nothing', async () => {
  const dir = await tree();
  const before = await readFile(orgsFile(dir), 'utf8');
  await assert.rejects(addOrg(dir, issueBody({ name: 'FOSS United' }), today), /"foss-united" already exists/);
  assert.equal(await readFile(orgsFile(dir), 'utf8'), before);
});

test('rejects software that is not in the directory and writes nothing', async () => {
  const dir = await tree();
  const before = await readFile(orgsFile(dir), 'utf8');
  await assert.rejects(addOrg(dir, issueBody({ software: 'Frappe\nNothing Yet' }), today), /not in the directory yet: Nothing Yet/);
  assert.equal(await readFile(orgsFile(dir), 'utf8'), before);
});

test('matches software by name or slug, ignoring bullets and repeats', () => {
  const known = { orgs: [], software: [{ slug: 'frappe', name: 'Frappe' }] };
  const { block } = issueToOrg(issueBody({ software: '- Frappe\n* frappe\nFRAPPE' }), known, today);
  assert.equal(block.match(/software: "frappe"/g).length, 1);
});

test('requires the consent checkbox', () => {
  const known = { orgs: [], software: [{ slug: 'frappe', name: 'Frappe' }] };
  assert.throws(() => issueToOrg(issueBody({ consent: '- [ ] I confirm the evidence page is public.' }), known, today), /consent/);
});

test('collects no submitter personal data', async () => {
  const dir = await tree();
  await addOrg(dir, `${issueBody()}\nSubmitted by @octocat <octo@example.org>\n`, today);
  const added = parse(await readFile(orgsFile(dir), 'utf8'), 'orgs.huml')['foss-4ever'];
  const allowed = ['name', 'type', 'state', 'city', 'website', 'description', 'stage', 'evidence_url', 'updated', 'stack'];
  assert.ok(Object.keys(added).every((key) => allowed.includes(key)));
  assert.doesNotMatch(await readFile(orgsFile(dir), 'utf8'), /octocat|octo@/);
});

test('the issue form asks for exactly the fields the parser reads', async () => {
  const form = await readFile('.github/ISSUE_TEMPLATE/add-org.yml', 'utf8');
  for (const label of Object.values(ISSUE_FIELDS)) assert.ok(form.includes(`label: ${label}`), `form lacks "${label}"`);
});
