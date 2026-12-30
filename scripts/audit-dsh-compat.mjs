#!/usr/bin/env node
/**
 * Audit the theme's CSS hooks against the installed DSH client bundles.
 *
 * - Extracts every `[class*='…']` selector from client.js and requires the class
 *   fragment to exist in some @deepseek-ai/dsh-client* bundle of the running DSH.
 * - Extracts `[data-…]` attribute selectors and warns when a non-plugin attribute
 *   is absent (e.g. a platform-only attribute removed/bundled elsewhere).
 *
 * Usage: node scripts/audit-dsh-compat.mjs [path-to-app.asar]
 * Exit code 1 when a class hook is missing from DSH — that means an upgrade
 * renamed the DOM class and the matching rule silently stopped applying.
 */
import { openSync, readSync, closeSync, existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const asar = process.argv[2] || '/Applications/DeepSeek Harness.app/Contents/Resources/app.asar'
if (!existsSync(asar)) { console.error('DSH app.asar not found:', asar); process.exit(2) }

const fd = openSync(asar, 'r')
const head = Buffer.alloc(16); readSync(fd, head, 0, 16, 0)
const jsonLen = head.readUInt32LE(12)
const hb = Buffer.alloc(jsonLen); readSync(fd, hb, 0, jsonLen, 16)
const header = JSON.parse(hb.toString('utf8'))
const base = 16 + jsonLen
const texts = []
const walk = (node, pre) => {
  for (const [k, v] of Object.entries(node.files || {})) {
    const p = pre ? pre + '/' + k : k
    if (v.files) { walk(v, p); continue }
    if (!/dsh-client[^/]*\/.*\/client\.js$/.test(p) || v.size > 2000000) continue
    const buf = Buffer.alloc(v.size); readSync(fd, buf, 0, v.size, base + Number(v.offset))
    texts.push(buf.toString('utf8'))
  }
}
walk(header, '')
closeSync(fd)
const blob = texts.join('\n')

const src = readFileSync(join(root, 'client.js'), 'utf8')
const classHooks = [...new Set([...src.matchAll(/class\*=['"]([^'"]+)['"]/g)].map((m) => m[1]))]
const dataAttrs = [...new Set([...src.matchAll(/\[(data-[a-z0-9-]+)/g)].map((m) => m[1]))]
const missingClasses = classHooks.filter((c) => !blob.includes(c))
const pluginOwn = (a) => a.startsWith('data-ag-') || a.startsWith('data-dsh-antigravity')
const missingData = dataAttrs.filter((a) => !pluginOwn(a) && !blob.includes(a))

console.log(`DSH client bundles scanned: ${texts.length}`)
console.log(`class hooks: ${classHooks.length} · missing: ${missingClasses.length}`)
for (const m of missingClasses) console.error('  MISSING class hook:', m)
console.log(`data attrs: ${dataAttrs.length} · missing(non-plugin): ${missingData.length}`)
for (const m of missingData) console.warn('  missing data attr (may be platform-only):', m)
if (missingClasses.length > 0) { console.error('DSH class DOM contract changed — fix the selectors above.'); process.exit(1) }
console.log('OK: all class hooks exist in this DSH build')
