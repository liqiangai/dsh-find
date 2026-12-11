/**
 * Preload for the client wiring harness: route the bare `react` specifier to
 * the local shim so the real plugin modules can be imported under plain Node
 * without installing a second React into the bundle.
 */
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const shim = pathToFileURL(join(here, 'react-shim.mjs')).href

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react') return { url: shim, shortCircuit: true }
    return nextResolve(specifier, context)
  },
})
