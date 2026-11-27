// Fixtures shared by the test files: sample records and a data tree written to a temp folder.
import { after } from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stringify } from '../lib/data.js';

const made = [];
after(() => Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true }))));

export const org = (overrides = {}) => ({
  name: 'FOSS United',
  type: 'non-profit',
  state: 'Karnataka',
  website: 'https://fossunited.org',
  description: 'A foundation that supports free and open source software.',
  stage: 'listed',
  evidence_url: 'https://fossunited.org/stack',
  updated: '2026-11-27',
  stack: [{ software: 'frappe' }],
  ...overrides,
});

export const software = (overrides = {}) => ({
  name: 'Frappe',
  website: 'https://frappe.io',
  license: 'MIT',
  category: 'productivity',
  description: 'A low-code web framework.',
  ...overrides,
});

export const goodFiles = () => ({
  'orgs.huml': { 'foss-united': org() },
  'software.huml': { frappe: software() },
  'vocab.huml': { categories: ['productivity'], org_types: ['non-profit'] },
});

// Writes a data tree to a temp folder. `change` edits the files map before writing.
export const tree = async (change = (files) => files) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'irof-data-'));
  made.push(dir);
  for (const [name, value] of Object.entries(change(goodFiles()))) {
    await writeFile(path.join(dir, name), typeof value === 'string' ? value : stringify(value));
  }
  return dir;
};
