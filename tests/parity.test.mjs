/**
 * Parity checks: the shipped bundle, the flat source, and the extracted engine
 * fixture must describe the same implementation.
 *
 * `client/flat.js` is the single source of truth. `client.js` is generated from
 * it by `scripts/build.mjs`, and `tests/fixtures/engine.js` by
 * `scripts/extract-fixtures.mjs`; this test fails when either artifact drifts.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildBundle } from '../scripts/build.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const flat = readFileSync(join(root, 'client', 'flat.js'), 'utf8')
const shipped = readFileSync(join(root, 'client.js'), 'utf8')
const fixture = readFileSync(join(root, 'tests', 'fixtures', 'engine.js'), 'utf8')

test('client.js is the generated wrapper around client/flat.js', () => {
  assert.equal(shipped, buildBundle(flat), 'run `node scripts/build.mjs` after editing the flat source')
})

test('the bundle is a classic script: no import or export statements', () => {
  assert.doesNotMatch(shipped, /^\s*import\b/m, 'the boot kernel loads bundles as classic scripts')
  assert.doesNotMatch(shipped, /^\s*export\b/m, 'a classic script cannot declare exports')
  assert.doesNotMatch(shipped, /import\.meta/, 'import.meta is not available in a classic script')
})

test('the shipped bundle registers exactly one factory and requires only React', () => {
  const requires = [...shipped.matchAll(/require\(\s*'([^']+)'\s*\)/g)].map(match => match[1])
  assert.deepEqual([...new Set(requires)], ['react'])
  const loads = [...shipped.matchAll(/__ModuleLoader__\.load\(/g)]
  assert.equal(loads.length, 1)
  assert.match(shipped, /id: 'dsh-find'/)
})

test('the engine fixture matches the engine section inlined in the shipped code', () => {
  const start = flat.indexOf('  /* ==== engine.js ==== */')
  const end = flat.indexOf('  /* ==== find-bar.js ==== */')
  assert.ok(start >= 0 && end > start, 'engine section markers are present')
  const section = flat
    .slice(start + '  /* ==== engine.js ==== */'.length, end)
    .split(/\r?\n/)
    .map(line => (line.startsWith('  ') ? line.slice(2) : line))
    .join('\n')
    .trim()
  assert.ok(fixture.includes(section), 'tests/fixtures/engine.js is stale; run `node scripts/extract-fixtures.mjs`')
})

test('the engine fixture exports the helpers the tests import', () => {
  for (const name of [
    'findConversationContainer', 'createHighlighter', 'findInConversation', 'revealMatch',
    'selectedConversationText', 'placeBar',
  ]) {
    assert.match(fixture, new RegExp(`export \\{[^}]*${name}`), `fixture exports ${name}`)
  }
})
