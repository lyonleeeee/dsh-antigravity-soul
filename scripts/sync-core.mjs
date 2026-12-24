#!/usr/bin/env node
/**
 * Inline `theme-core.cjs` into `client.js` (between the SHARED THEME CORE markers)
 * so host and browser share the exact same palette data and pure token mapping
 * without requiring a bundler. Use `--check` in tests to fail on drift.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coreSrc = readFileSync(join(root, 'theme-core.cjs'), 'utf8').trimEnd();
const clientPath = join(root, 'client.js');
const clientSrc = readFileSync(clientPath, 'utf8');

const BEGIN = '    // === BEGIN SHARED THEME CORE (generated from theme-core.cjs by npm run sync:core — do not edit inline) ===';
const END = '    // === END SHARED THEME CORE ===';

const start = clientSrc.indexOf(BEGIN);
const end = clientSrc.indexOf(END);
if (start === -1 || end === -1 || end < start) {
  console.error('sync-core: SHARED THEME CORE markers not found in client.js');
  process.exit(1);
}

const indentedCore = coreSrc
  .split('\n')
  .map((line) => (line ? `    ${line}` : ''))
  .join('\n');

const next = `${clientSrc.slice(0, start)}${BEGIN}\n${indentedCore}\n${END}${clientSrc.slice(end + END.length)}`;

if (process.argv.includes('--check')) {
  if (next !== clientSrc) {
    console.error('client.js shared core is out of sync — run `npm run sync:core`');
    process.exit(1);
  }
  console.log('shared core in sync');
} else if (next !== clientSrc) {
  writeFileSync(clientPath, next);
  console.log(`synced theme-core.cjs -> client.js (${coreSrc.length} bytes)`);
} else {
  console.log('shared core already in sync');
}
