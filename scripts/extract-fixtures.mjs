/**
 * Regenerate the standalone test fixtures from the shipped bundle.
 *
 * `client/flat.js` is the single source of truth (the shipped `client.js` is
 * generated from it). The engine section is extracted into
 * `tests/fixtures/engine.js` so the DOM behavior can be unit-tested with plain
 * imports without exporting internals from the product bundle.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const START = '  /* ==== engine.js ==== */'
const END = '  /* ==== find-bar.js ==== */'

/**
 * Build the fixture text from the flat source.
 * @returns {string} fixture module source.
 */
export function buildEngineFixture() {
  const flat = readFileSync(join(root, 'client', 'flat.js'), 'utf8')
  const start = flat.indexOf(START)
  const end = flat.indexOf(END)
  if (start < 0 || end < 0 || end <= start) throw new Error('extract-fixtures: engine section markers are missing')
  const section = flat.slice(start + START.length, end)
  const body = section
    .split(/\r?\n/)
    .map(line => (line.startsWith('  ') ? line.slice(2) : line))
    .join('\n')
    .trim()
  return `/**
 * Standalone extraction of the engine section inlined in \`client/flat.js\`.
 *
 * Generated from the shipped source; edit \`client/flat.js\`, then run
 * \`node scripts/extract-fixtures.mjs\`. The parity check fails when this copy and
 * the shipped section drift apart.
 */
${body}

/** The helpers the shipped bundle relies on, re-exported for the parity check. */
export { findConversationContainer, createHighlighter, findInConversation, revealMatch, selectedConversationText, placeBar, placeIcon }
`
}

/** Path of the generated fixture. */
export const fixturePath = join(root, 'tests', 'fixtures', 'engine.js')

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  mkdirSync(dirname(fixturePath), { recursive: true })
  const fixture = buildEngineFixture()
  if (process.argv.includes('--check')) {
    if (readFileSync(fixturePath, 'utf8') !== fixture) {
      console.error('extract-fixtures: tests/fixtures/engine.js is stale; run `node scripts/extract-fixtures.mjs`')
      process.exitCode = 1
    } else {
      console.log('extract-fixtures: engine fixture is current')
    }
  } else {
    writeFileSync(fixturePath, fixture, 'utf8')
    console.log(`extract-fixtures: wrote tests/fixtures/engine.js (${Buffer.byteLength(fixture, 'utf8')} bytes)`)
  }
}
