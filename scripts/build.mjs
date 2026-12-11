/**
 * Assemble `client.js` from the flat plugin factory.
 *
 * The DSH client module table resolves every `require` by package id, not by
 * file path, so a bundle that pulled in sibling files would miss the table.
 * `client/flat.js` therefore holds the whole plugin as one factory, and this
 * script only adds the `__ModuleLoader__.load` registration the shell's boot
 * kernel expects.
 *
 * The boot kernel appends bundles as CLASSIC scripts, so the generated file
 * must not contain `import` or `export`; the factory is a method on the
 * registration object instead of a module binding.
 *
 * Run after editing the flat source; `--check` verifies the committed bundle.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const flatPath = join(root, 'client', 'flat.js')
const outputPath = join(root, 'client.js')

/** The declaration the flat source must start its factory with. */
const DECLARATION = 'function factory(require) {'

/**
 * Build the classic-script bundle from the flat source.
 * @param {string} flat - flat factory source.
 * @returns {string} browser bundle source.
 */
export function buildBundle(flat) {
  if (!flat.includes(DECLARATION)) {
    throw new Error('client/flat.js must declare `function factory(require) {`')
  }
  const method = flat
    .trimEnd()
    .replace(DECLARATION, 'factory(require) {')
    .split(/\r?\n/)
    .map(line => (line === '' ? line : `  ${line}`))
    .join('\n')
  return `/**
 * Browser module entry for dsh-find — GENERATED from client/flat.js by
 * scripts/build.mjs. Edit the flat source, then run \`node scripts/build.mjs\`.
 *
 * Loaded as a classic script: no \`import\`, no \`export\`.
 */
window.__ModuleLoader__.load({
  id: 'dsh-find',
${method}
})
`
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  let wrapper
  try {
    wrapper = buildBundle(readFileSync(flatPath, 'utf8'))
  } catch (error) {
    console.error(`build: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
  if (wrapper !== undefined) {
    if (process.argv.includes('--check')) {
      if (readFileSync(outputPath, 'utf8') !== wrapper) {
        console.error('build: client.js is stale; run `node scripts/build.mjs`')
        process.exitCode = 1
      } else {
        console.log('build: client.js is current')
      }
    } else {
      writeFileSync(outputPath, wrapper, 'utf8')
      console.log(`build: wrote client.js (${Buffer.byteLength(wrapper, 'utf8')} bytes)`)
    }
  }
}
