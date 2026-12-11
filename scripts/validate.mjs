/**
 * Static validation of the dsh-find bundle.
 *
 * Checks the manifest, every shipped file and export path, the patch row, locale
 * parity, the icon, and the shipped bundle's module shape. Exits non-zero on any
 * failure so it can gate the release.
 */
import { readFileSync, existsSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (label, condition, detail = '') => {
  if (!condition) failures += 1
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${label}${detail ? `  ${detail}` : ''}`)
}
const text = path => readFileSync(join(root, path), 'utf8')
const json = path => JSON.parse(text(path))

const manifest = json('package.json')
check('manifest: package name', manifest.name === 'dsh-find', manifest.name)
check('manifest: bundle patch declared', manifest.dsh?.bundle?.patch === './cordis.patch.yml')
check('manifest: client platform', manifest.dsh?.client?.platform === 'web')
check('manifest: client injects layout', (manifest.dsh?.client?.inject ?? []).includes('@deepseek-ai/dsh-client-ui-layout'))
check('manifest: host export', manifest.exports?.['.'] === './index.js')
check('manifest: client export', manifest.exports?.['./client'] === './client.js')
check('manifest: locale export', manifest.exports?.['./locale/*.json'] === './locale/*.json')
check('manifest: icon export', manifest.exports?.['./icon'] === './icon.svg')

const shipped = ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'locale/en.json', 'locale/zh.json']
for (const path of shipped) {
  check(`shipped file exists: ${path}`, existsSync(join(root, path)) && statSync(join(root, path)).isFile())
}
check('source: flat factory present', existsSync(join(root, 'client/flat.js')))
check('source: build script present', existsSync(join(root, 'scripts/build.mjs')))
check('source: fixture extractor present', existsSync(join(root, 'scripts/extract-fixtures.mjs')))
check('source: tests present', existsSync(join(root, 'tests/parity.test.mjs')))
for (const pattern of manifest.files ?? []) {
  if (pattern.includes('*')) continue
  check(`files covers: ${pattern}`, shipped.includes(pattern) || existsSync(join(root, pattern)))
}

const patch = text('cordis.patch.yml')
check('patch: one inserted row', /- insert:\s*\n\s+- id: dsh-find\s*\n\s+name: 'dsh-find'/.test(patch), patch.trim().replace(/\n/g, ' | '))

const en = json('locale/en.json')
const zh = json('locale/zh.json')
check('locale: meta title', typeof en.meta?.title === 'string' && en.meta.title.length > 0)
check('locale: meta description', typeof en.meta?.description === 'string' && en.meta.description.length > 40)
check('locale: no detail image declaration', en.meta?.detail === undefined && zh.meta?.detail === undefined)
const enKeys = Object.keys(en).filter(key => key !== 'meta').sort()
const zhKeys = Object.keys(zh).filter(key => key !== 'meta').sort()
check('locale: en and zh key parity', JSON.stringify(enKeys) === JSON.stringify(zhKeys), `${enKeys.join(',')} vs ${zhKeys.join(',')}`)
check('locale: zh meta translated', zh.meta?.title !== en.meta?.title)

const icon = text('icon.svg')
check('icon: svg root', icon.trimStart().startsWith('<svg') && icon.includes('viewBox="0 0 36 36"'))
check('icon: no scripts or styles', !/script|style=|foreignObject|<text/i.test(icon))
check('icon: within size budget', Buffer.byteLength(icon, 'utf8') <= 256 * 1024)

const client = text('client.js')
check('client: registers one factory', /__ModuleLoader__\.load\(\{/.test(client) && /id: 'dsh-find'/.test(client))
const requires = [...client.matchAll(/require\(\s*'([^']+)'\s*\)/g)].map(match => match[1])
check('client: only React is required', [...new Set(requires)].join(',') === 'react', [...new Set(requires)].join(','))
check('client: no sibling module loads', !/require\(\s*'\.\//.test(client))
const flat = text('client/flat.js')
check('flat: one factory function', /function factory\(require\) \{/.test(flat))
check('flat: injects locale', /inject: \['locale'\]/.test(flat))
check('flat: registers Ctrl+F', flat.includes("code: 'KeyF', modifiers: ['primary']"))
check('flat: command id', flat.includes("id: 'find.open'"))
check('flat: shell overlay entry', flat.includes("slots.inject('shell.overlay'"))
check('flat: fixed F3 reference', flat.includes("id: 'find.repeat'"))
check('flat: CSS highlight styles', flat.includes('::highlight(dsh-find-all)') && flat.includes('::highlight(dsh-find-current)'))
check('flat: conversation scope', flat.includes("'[data-conversation-session]'"))
check('flat: composer excluded', flat.includes('data-conversation-region="composer"'))
check('flat: reveal path', flat.includes("new Event('beforematch'"))

console.log(`\n${failures === 0 ? 'all bundle checks passed' : `${failures} bundle check(s) failed`}`)
process.exitCode = failures === 0 ? 0 : 1
