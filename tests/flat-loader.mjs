/**
 * Shared loader for the flat plugin factory.
 *
 * `client/flat.js` is one factory that asks the host module table for React.
 * The tests evaluate the same source once and keep both the exports and the
 * captured `require`, so the DOM engine is exercised through the code that
 * actually ships.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const source = readFileSync(join(here, '..', 'client', 'flat.js'), 'utf8')
const body = source.replace(
  /^function factory\(require\) \{$/m,
  'return function factory(require) {',
)

/**
 * Evaluate the flat module body into a factory.
 * @returns {Function} a `factory(require)` function.
 */
export function loadFlatModule() {
  // eslint-disable-next-line no-new-func -- the harness evaluates the shipped source itself.
  const evaluate = new Function(`${body}\n}`)
  return evaluate()
}

/**
 * Build the module table handed to the factory; only React is seeded.
 * @param {object} react - React-shaped object.
 * @returns {Function} the `require` implementation.
 */
export function flatRequire(react) {
  return (specifier) => {
    if (specifier === 'react') return react
    throw new Error(`unexpected require(${specifier}) in the flat factory`)
  }
}

/**
 * Load one plugin instance plus its exports.
 * @param {object} react - React-shaped object.
 * @returns {{ plugin: object, capture: Set<string> }} exports and the requested specifiers.
 */
export function createPlugin(react) {
  const capture = new Set()
  const plugin = loadFlatModule()((specifier) => {
    capture.add(specifier)
    if (specifier === 'react') return react
    throw new Error(`unexpected require(${specifier}) in the flat factory`)
  })
  return { plugin, capture }
}
