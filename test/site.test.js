import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { org, software, tree } from './helpers.js';

const run = promisify(execFile);
const made = [];
after(() => Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true }))));

// ---- colour tokens ----

const css = await readFile('src/assets/style.css', 'utf8');

// Custom properties of the first block that follows `opener`, as a name to value map.
const tokensAfter = (opener) => {
  const body = css.slice(css.indexOf(opener)).match(/\{([^{}]*)\}/)[1];
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
};
const light = tokensAfter(':root');
const dark = { ...light, ...tokensAfter('@media (prefers-color-scheme: dark) {\n  :root') };

const rgbOf = (color) => {
  if (color.startsWith('#')) return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const [h, s, l] = color.match(/[\d.]+/g).map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  });
};
const luminance = (color) =>
  rgbOf(color)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const atLeast = (theme, fg, bg, ratio) =>
  assert.ok(contrast(theme[fg], theme[bg]) >= ratio, `${fg} on ${bg} is ${contrast(theme[fg], theme[bg]).toFixed(2)}, needs ${ratio}`);

test('accent text meets 4.5 on light card and main', () => {
  atLeast(light, 'accent', 'card', 4.5);
  atLeast(light, 'accent', 'main', 4.5);
});

test('dark accent meets 4.5 on dark card and main', () => {
  atLeast(dark, 'accent', 'card', 4.5);
  atLeast(dark, 'accent', 'main', 4.5);
});

test('text on accent fill meets 4.5 in both themes', () => {
  atLeast(light, 'on-accent', 'accent', 4.5);
  atLeast(dark, 'on-accent', 'accent', 4.5);
});

test('text and muted text meet 4.5 on card and main in both themes', () => {
  for (const theme of [light, dark]) {
    for (const fg of ['text', 'muted']) for (const bg of ['card', 'main']) atLeast(theme, fg, bg, 4.5);
  }
});

test('borders meet 3 on card and main in both themes', () => {
  for (const theme of [light, dark]) for (const bg of ['card', 'main']) atLeast(theme, 'border', bg, 3);
});

// ---- built pages ----

const build = async (baseUrl, dataDir = 'data') => {
  const out = await mkdtemp(path.join(tmpdir(), 'irof-site-'));
  made.push(out);
  await run('node_modules/.bin/eleventy', ['--quiet', `--output=${out}`], { env: { ...process.env, IROF_BASE_URL: baseUrl, IROF_DATA: dataDir } });
  return out;
};
const page = async (baseUrl, file = 'index.html', dataDir) => readFile(path.join(await build(baseUrl, dataDir), file), 'utf8');
const internalLinks = (html) => [...html.matchAll(/(?:href|src)="(\/[^"]*)"/g)].map(([, url]) => url);

test('home page has lang, skip link, main landmark and one h1', async () => {
  const html = await page('/irof/');
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<a href="#main"/);
  assert.match(html, /<main id="main"/);
  assert.equal(html.match(/<h1[\s>]/g).length, 1);
});

test('links carry the base url prefix, or none when the base is /', async () => {
  const prefixed = internalLinks(await page('/irof/'));
  assert.ok(prefixed.length > 0);
  assert.ok(prefixed.every((url) => url.startsWith('/irof/')), prefixed.join(' '));
  const bare = internalLinks(await page('/'));
  assert.ok(bare.length > 0);
  assert.ok(bare.every((url) => !url.startsWith('/irof/')), bare.join(' '));
});

test('home page shows the counts of listed orgs and software', async () => {
  const html = await page('/irof/');
  assert.match(html, /<strong>1<\/strong> organisations?/);
  assert.match(html, /<strong>22<\/strong> software/);
});

// ---- org pages ----

const withOrgs = (orgs) => (files) => ({ ...files, 'orgs.huml': orgs });
const hostile = '<script>alert(1)</script> & "quoted"';
const hostileHtml = '&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;quoted&quot;';

test('directory lists every listed org as a card and no pending org', async () => {
  const dir = await tree(
    withOrgs({
      'a-org': org({ name: 'A Org' }),
      'b-org': org({ name: 'B Org' }),
      'draft-org': org({ name: 'Draft Org', stage: 'pending' }),
    }),
  );
  const html = await page('/irof/', 'orgs/index.html', dir);
  assert.equal(html.match(/<article[\s>]/g).length, 2);
  assert.match(html, /<a href="\/irof\/orgs\/a-org\/">A Org<\/a>/);
  assert.match(html, /<a href="\/irof\/orgs\/b-org\/">B Org<\/a>/);
  assert.doesNotMatch(html, /Draft Org/);
});

test('org page shows its stack as a table with caption and scope headers', async () => {
  const html = await page('/irof/', 'orgs/foss-united/index.html');
  assert.match(html, /<caption>[^<]*FOSS United/);
  assert.match(html, /<th scope="col">Software<\/th>/);
  assert.match(html, /<th scope="row"><a href="\/irof\/software\/umami\/">Umami Analytics<\/a><\/th>/);
  assert.equal(html.match(/<h1[\s>]/g).length, 1);
});

test('a description with <script> and & is escaped on the card and the org page', async () => {
  const dir = await tree(withOrgs({ 'foss-united': org({ description: hostile }) }));
  for (const file of ['orgs/index.html', 'orgs/foss-united/index.html']) {
    const html = await page('/irof/', file, dir);
    assert.ok(html.includes(hostileHtml), `${file} should hold the escaped text`);
    assert.doesNotMatch(html, /<script>alert/);
  }
});

test('a listed org with an empty stack stops the build with a clear message', async () => {
  const dir = await tree(withOrgs({ 'foss-united': org({ stack: [] }) }));
  await assert.rejects(build('/irof/', dir), (err) => /at least one entry in its stack/.test(err.stderr + err.message));
});

// ---- software and facet pages ----

const read = (dir, file) => readFile(path.join(dir, file), 'utf8');
const withSoftware = (records) => (files) => ({ ...files, 'software.huml': records });
const withOrgsAndSoftware = (orgs, records) => (files) => withSoftware(records)(withOrgs(orgs)(files));

test('software page lists the orgs that use it and links its category', async () => {
  const html = await page('/irof/', 'software/umami/index.html');
  assert.match(html, /<h1>Umami Analytics<\/h1>/);
  assert.match(html, /<a href="\/irof\/orgs\/foss-united\/">FOSS United<\/a>/);
  assert.match(html, /<a href="\/irof\/software\/category\/analytics\/">analytics<\/a>/);
});

test('software with no users says none yet', async () => {
  const dir = await tree(
    withOrgsAndSoftware({ 'foss-united': org() }, { frappe: software(), lonely: software({ name: 'Lonely' }) }),
  );
  const html = await page('/irof/', 'software/lonely/index.html', dir);
  assert.match(html, /No organisation lists this software yet/);
});

test('software index lists every software as a card', async () => {
  const html = await page('/irof/', 'software/index.html');
  assert.equal(html.match(/<article[\s>]/g).length, 22);
});

test('a facet page lists only its members', async () => {
  const dir = await tree(
    withOrgs({ 'a-org': org({ name: 'A Org' }), 'b-org': org({ name: 'B Org', state: 'Tamil Nadu' }) }),
  );
  const out = await build('/irof/', dir);
  const karnataka = await read(out, 'orgs/state/karnataka/index.html');
  assert.match(karnataka, /A Org/);
  assert.doesNotMatch(karnataka, /B Org/);
  assert.match(await read(out, 'orgs/state/tamil-nadu/index.html'), /B Org/);
});

test('a software category facet lists only its members', async () => {
  const html = await page('/irof/', 'software/category/database/index.html');
  assert.match(html, /Redis/);
  assert.match(html, /MariaDB/);
  assert.doesNotMatch(html, /Umami/);
});

test('depends_on links resolve, even in a cycle', async () => {
  const dir = await tree(
    withOrgsAndSoftware(
      { 'foss-united': org({ stack: [{ software: 'a' }] }) },
      { a: software({ name: 'Alpha', depends_on: ['b'] }), b: software({ name: 'Beta', depends_on: ['a'] }) },
    ),
  );
  const out = await build('/irof/', dir);
  assert.match(await read(out, 'software/a/index.html'), /<a href="\/irof\/software\/b\/">Beta<\/a>/);
  assert.match(await read(out, 'software/b/index.html'), /<a href="\/irof\/software\/a\/">Alpha<\/a>/);
});

test('every internal link in the built site resolves to a file', async () => {
  const out = await build('/irof/');
  const files = (await readdir(out, { recursive: true })).filter((f) => f.endsWith('.html'));
  const broken = [];
  for (const file of files) {
    for (const url of internalLinks(await read(out, file))) {
      const target = url.replace(/^\/irof\//, '').split('#')[0];
      const resolved = target === '' || target.endsWith('/') ? `${target}index.html` : target;
      if (!(await readdir(path.dirname(path.join(out, resolved))).then((names) => names.includes(path.basename(resolved)), () => false))) {
        broken.push(`${file} -> ${url}`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

// ---- about, submit, 404, data.json and feed ----

const hostileTree = () => tree(withOrgs({ 'foss-united': org({ description: hostile }) }));
const listedAndPending = () =>
  tree(withOrgs({ 'a-org': org({ name: 'A Org' }), 'draft-org': org({ name: 'Draft Org', stage: 'pending' }) }));

test('data.json has only listed orgs and no derived fields', async () => {
  const data = JSON.parse(await page('/irof/', 'data.json', await listedAndPending()));
  assert.deepEqual(data.orgs.map((o) => o.slug), ['a-org']);
  assert.ok(data.orgs.every((o) => !('place' in o) && !('software' in o)));
  assert.ok(data.software.every((s) => !('usedBy' in s)));
});

test('data.json keeps a description exactly as the source wrote it', async () => {
  const data = JSON.parse(await page('/irof/', 'data.json', await hostileTree()));
  assert.equal(data.orgs[0].description, hostile);
});

test('feed ids carry the base url, and none when the base is /', async () => {
  const ids = async (base) => [...(await page(base, 'feed.xml')).matchAll(/<id>([^<]*)<\/id>/g)].map(([, id]) => id);
  const prefixed = await ids('/irof/');
  assert.ok(prefixed.length > 1);
  assert.ok(prefixed.every((id) => id.startsWith('https://fossunited.github.io/irof/')), prefixed.join(' '));
  const bare = await ids('/');
  assert.ok(bare.every((id) => id.startsWith('https://fossunited.github.io/') && !id.includes('/irof/')), bare.join(' '));
});

test('feed escapes a hostile description as text', async () => {
  const xml = await page('/irof/', 'feed.xml', await hostileTree());
  assert.ok(xml.includes(hostileHtml));
  assert.doesNotMatch(xml, /<script>/);
});

test('submit page links to the issue form', async () => {
  const html = await page('/irof/', 'submit/index.html');
  assert.match(html, /href="https:\/\/github\.com\/fossunited\/irof\/issues\/new\?template=add-org\.yml"/);
});

test('about page states the eligibility criteria and marks them as a draft', async () => {
  const html = await page('/irof/', 'about/index.html');
  assert.match(html, /based in or primarily works in India/);
  assert.match(html, /public and needs no login/);
  assert.match(html, /draft/i);
});

test('the 404 page exists and links home', async () => {
  const html = await page('/irof/', '404.html');
  assert.match(html, /<h1>Page not found<\/h1>/);
  assert.match(html, /<a href="\/irof\/">/);
});
