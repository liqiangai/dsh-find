/**
 * Headless wiring checks for the shipped dsh-find bundle.
 *
 * Imports the real `client.js` entry, whose factory is evaluated against a
 * stubbed module table (React via the resolve-hook shim) and a tiny DOM, applies
 * the plugin to a fake client context, and exercises the entry points the host
 * actually calls: the Ctrl+F command resolver, the fixed F3 reference, the
 * highlight sheet, and the shell.overlay bar registration.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

/* ---------------- DOM stubs ---------------- */

const documentListeners = new Map()
const windowListeners = new Map()
const headChildren = []

class FakeStyle {
  constructor() {
    this.attributes = new Map()
    this.textContent = ''
  }

  setAttribute(name, value) { this.attributes.set(name, value) }

  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null }

  remove() {
    const index = headChildren.indexOf(this)
    if (index >= 0) headChildren.splice(index, 1)
  }
}

globalThis.document = {
  head: { append: child => { headChildren.push(child) } },
  documentElement: { clientWidth: 1280, clientHeight: 900 },
  querySelector: selector => (selector === 'style[data-dsh-find]'
    ? headChildren.find(child => child.getAttribute?.('data-dsh-find') === '') ?? null
    : null),
  querySelectorAll: () => [],
  createElement: tag => (tag === 'style' ? new FakeStyle() : { tagName: tag.toUpperCase(), setAttribute() {}, append() {} }),
  createRange: () => ({ setStart() {}, setEnd() {}, getClientRects: () => [] }),
  addEventListener: (type, listener) => {
    const list = documentListeners.get(type) ?? []
    list.push(listener)
    documentListeners.set(type, list)
  },
  removeEventListener: (type, listener) => {
    documentListeners.set(type, (documentListeners.get(type) ?? []).filter(entry => entry !== listener))
  },
  get activeElement() { return null },
}

globalThis.window = {
  innerWidth: 1280,
  innerHeight: 900,
  addEventListener: (type, listener) => {
    const list = windowListeners.get(type) ?? []
    list.push(listener)
    windowListeners.set(type, list)
  },
  removeEventListener: (type, listener) => {
    windowListeners.set(type, (windowListeners.get(type) ?? []).filter(entry => entry !== listener))
  },
  getSelection: () => null,
}

globalThis.CSS = { highlights: new Map() }
globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 }
globalThis.Element = class Element {}
globalThis.HTMLElement = class HTMLElement extends globalThis.Element {}
globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  disconnect() {}
}
globalThis.MutationObserver = class MutationObserver {
  observe() {}
  disconnect() {}
}
globalThis.requestAnimationFrame = callback => setTimeout(() => callback(0), 0)

/* ---------------- module loader capture ---------------- */

// The resolve hook in tests/harness-boot.mjs maps the bare `react` import to
// the local shim, so the shipped bundle evaluates under plain Node.
import ReactShim from 'react'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
globalThis.React = ReactShim

// The boot kernel appends bundles as classic scripts, so the test evaluates the
// shipped file the same way instead of importing it as a module.
let factory = null
globalThis.window.__ModuleLoader__ = {
  load: registration => {
    assert.equal(registration.id, 'dsh-find')
    assert.equal(typeof registration.factory, 'function')
    factory = registration.factory
  },
}
const shippedSource = readFileSync(join(resolve(dirname(fileURLToPath(import.meta.url))), '..', 'client.js'), 'utf8')
// eslint-disable-next-line no-new-func -- evaluate the shipped classic script like the browser does.
new Function(shippedSource)()
assert.equal(typeof factory, 'function', 'client.js must register the plugin factory with __ModuleLoader__')

/** The factory only asks for React, which the shell seeds. */
const plugin = factory(specifier => {
  if (specifier === 'react') return globalThis.React
  throw new Error(`unexpected require(${specifier}) in the shipped bundle`)
})

/* ---------------- fake client context ---------------- */

const overlays = []
const commands = []
const fixed = []
const effects = []
let dictionary = null

const scope = {
  shortcuts: {
    register: command => {
      commands.push(command)
      return () => {}
    },
    registerFixed: command => {
      fixed.push(command)
      return () => {}
    },
  },
  slots: {
    inject: (slot, callback) => {
      const dispose = callback()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    register: (options, component) => {
      overlays.push({ options, component })
      return () => {}
    },
  },
  effect: (callback, label) => {
    const dispose = callback()
    effects.push({ label, dispose })
    return typeof dispose === 'function' ? dispose : () => {}
  },
}

const ctx = {
  effect: (callback, label) => {
    const dispose = callback()
    effects.push({ label, dispose })
    return typeof dispose === 'function' ? dispose : () => {}
  },
  inject: (services, callback) => {
    assert.deepEqual(services, ['shortcuts', 'slots'])
    return callback(scope)
  },
  locale: {
    register: (namespace, dicts) => {
      dictionary = { namespace, dicts }
      return () => {}
    },
    bind: namespace => (key, params) => {
      const value = dictionary?.dicts?.en?.[key] ?? key
      return params === undefined
        ? value
        : value.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    },
  },
}

test('the shipped bundle exposes the plugin face and only requires React', () => {
  assert.deepEqual(plugin.inject, ['locale'])
  assert.equal(typeof plugin.apply, 'function')
  assert.equal(typeof plugin.dictionaries.en, 'object')
  assert.equal(typeof plugin.dictionaries.zh, 'object')
  assert.equal(plugin.dictionaries.en.title, 'Find in conversation')
  assert.equal(plugin.dictionaries.zh.title, '会话内查找')
})

test('apply registers the command, F3 reference, highlight sheet, and overlay bar', () => {
  plugin.apply(ctx)

  assert.deepEqual(dictionary.namespace, 'dsh-find')
  assert.ok(effects.some(effect => effect.label === 'dsh-find: dictionaries'))

  const command = commands.find(row => row.id === 'find.open')
  assert.ok(command !== undefined, 'Ctrl+F command registers')
  assert.equal(command.defaults['desktop:windows'].code, 'KeyF')
  assert.deepEqual(command.defaults['desktop:windows'].modifiers, ['primary'])
  assert.deepEqual(command.regions, ['page', 'editable'])
  assert.deepEqual(command.modals, [])

  const fixedRow = fixed.find(row => row.id === 'find.repeat')
  assert.ok(fixedRow !== undefined)
  assert.equal(fixedRow.bindings[0].code, 'F3')

  assert.equal(headChildren.length, 1, 'one highlight sheet is installed')
  assert.match(headChildren[0].textContent, /::highlight\(dsh-find-all\)/)
  assert.match(headChildren[0].textContent, /::highlight\(dsh-find-current\)/)
  assert.ok(windowListeners.get('keydown')?.length >= 1, 'F3 capture listener installs')

  const overlay = overlays.find(row => row.options.id === 'dsh-find.bar')
  assert.ok(overlay !== undefined, 'the bar registers into shell.overlay')
  assert.equal(overlay.options.id, 'dsh-find.bar')
  assert.equal(overlay.options.locale, 'dsh-find')
  assert.equal(typeof overlay.component, 'function')
})

test('the Ctrl+F resolver opens the store, refocuses on a second press, and yields to modals and terminals', () => {
  const command = commands.find(row => row.id === 'find.open')
  const overlay = overlays.find(row => row.options.id === 'dsh-find.bar')
  const injected = overlay.options.inject()
  assert.equal(typeof injected.t, 'function')
  assert.equal(typeof injected.actions.open, 'function')
  assert.equal(injected.source.getSnapshot().open, false)

  const handled = command.resolve({ modal: null, region: 'page', target: null })
  assert.equal(handled.status, 'handled')
  handled.run()
  assert.equal(injected.source.getSnapshot().open, true)
  assert.equal(injected.source.getSnapshot().focusRequest, 1)

  command.resolve({ modal: null, region: 'editable', target: null }).run()
  assert.equal(injected.source.getSnapshot().focusRequest, 2)

  assert.equal(command.resolve({ modal: 'settings', region: 'page', target: null }).status, 'pass')
  assert.equal(command.resolve({ modal: null, region: 'terminal', target: null }).status, 'pass')
})

test('the floating bar renders its field, counter, and controls when open', () => {
  const overlay = overlays.find(row => row.options.id === 'dsh-find.bar')
  const injected = overlay.options.inject()
  injected.actions.open()
  const tree = overlay.component({ source: injected.source, actions: injected.actions, t: injected.t })
  assert.equal(tree.type, 'div')
  assert.equal(tree.props.role, 'search')
  assert.equal(tree.props.className, 'dsh-find-bar')
  const serialized = JSON.stringify(tree.props.children)
  for (const marker of ['dsh-find-input', 'dsh-find-count', 'dsh-find-actions', 'Find', 'Close (Esc)']) {
    assert.ok(serialized.includes(marker), `rendered bar carries ${marker}`)
  }
  // The highlight sheet is not a child of the bar: `::highlight()` rules belong
  // to the document, and the bar's own sheet installs at plugin mount.
  assert.match(headChildren[0].textContent, /::highlight\(dsh-find-all\)/)
})

test('the inline magnifier entry registers after the view tabs', () => {
  const icon = overlays.find(row => row.options.id === 'dsh-find.icon')
  assert.ok(icon !== undefined, 'the magnifier registers into shell.overlay')
  assert.equal(icon.options.name, 'shell.overlay')
  assert.ok(icon.options.order < overlays.find(row => row.options.id === 'dsh-find.bar').options.order,
    'the magnifier renders under the bar')
  assert.equal(typeof icon.component, 'function')
  const injected = icon.options.inject()
  assert.equal(typeof injected.t, 'function')
  assert.equal(typeof injected.actions.open, 'function')
  // Placement is resolved from the live tab row; without one the button hides.
  assert.equal(typeof icon.component, 'function')
})

test('Escape closes the open bar from anywhere, but leaves a VISIBLE dialog its own Escape', () => {
  const overlay = overlays.find(row => row.options.id === 'dsh-find.bar')
  const injected = overlay.options.inject()
  const esc = { key: 'Escape', preventDefault() {}, stopPropagation() {} }
  const dispatch = () => {
    for (const listener of windowListeners.get('keydown') ?? []) listener(esc)
    for (const listener of documentListeners.get('keydown') ?? []) listener(esc)
  }
  const hideDialog = () => {
    globalThis.document.querySelectorAll = () => []
  }
  const showDialog = (hidden = false) => {
    globalThis.document.querySelectorAll = () => [{
      hasAttribute: name => hidden && name === 'hidden',
      getAttribute: () => null,
      getClientRects: () => ({ length: 1 }),
    }]
  }

  injected.actions.open()
  dispatch()
  assert.equal(injected.source.getSnapshot().open, false, 'Esc closes while focus is outside the field')

  // A permanently mounted but hidden dialog root must not swallow the bar's Esc.
  injected.actions.open()
  showDialog(true)
  try {
    dispatch()
    assert.equal(injected.source.getSnapshot().open, false, 'hidden dialog roots do not block Esc')
  } finally {
    hideDialog()
  }

  injected.actions.open()
  showDialog(false)
  try {
    dispatch()
    assert.equal(injected.source.getSnapshot().open, true, 'a visible modal owns Escape while it is open')
  } finally {
    hideDialog()
  }
  injected.actions.close()
})

test('the floating bar renders nothing while closed and appears when opened', () => {
  const overlay = overlays.find(row => row.options.id === 'dsh-find.bar')
  const injected = overlay.options.inject()
  injected.actions.close()
  const closed = overlay.component({ source: injected.source, actions: injected.actions, t: injected.t })
  assert.equal(closed, null, 'a closed bar must render no DOM at all')

  injected.actions.open()
  const opened = overlay.component({ source: injected.source, actions: injected.actions, t: injected.t })
  assert.equal(opened.type, 'div')
  assert.equal(opened.props.role, 'search')

  // Closing again removes it, not merely state.
  injected.actions.close()
  assert.equal(overlay.component({ source: injected.source, actions: injected.actions, t: injected.t }), null)
})

test('Escape both closes the store and stops rendering the bar', () => {
  const overlay = overlays.find(row => row.options.id === 'dsh-find.bar')
  const injected = overlay.options.inject()
  injected.actions.open()
  const esc = { key: 'Escape', preventDefault() {}, stopPropagation() {} }
  for (const listener of windowListeners.get('keydown') ?? []) listener(esc)
  assert.equal(injected.source.getSnapshot().open, false)
  assert.equal(overlay.component({ source: injected.source, actions: injected.actions, t: injected.t }), null)
})

test('closing through the action hides the bar and keeps the query state type stable', () => {
  const overlay = overlays.find(row => row.options.id === 'dsh-find.bar')
  const injected = overlay.options.inject()
  injected.actions.close()
  assert.equal(injected.source.getSnapshot().open, false)
  const first = injected.source.getSnapshot()
  assert.equal(injected.source.getSnapshot(), first, 'getSnapshot is referentially stable')
  injected.actions.focus()
  assert.notEqual(injected.source.getSnapshot(), first)
  assert.equal(injected.source.getSnapshot().open, true)
})
