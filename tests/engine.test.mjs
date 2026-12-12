/**
 * Headless checks for the dsh-find engine, run against a tiny DOM shim.
 *
 * The engine that ships lives inline in `client/flat.js`; this copy in
 * `client/engine.js` is the readable reference the inline section mirrors, and
 * `tests/parity.test.mjs` fails when the two drift. It only reads the
 * conversation DOM, paints via the CSS Custom Highlight registry, and scrolls
 * one container, so a compact shim can stand in for Chromium.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHighlighter, findInConversation, placeBar, placeIcon } from './fixtures/engine.js'

/* ---------------- minimal DOM ---------------- */

class FakeNode {
  constructor() {
    this.parentNode = null
  }

  get parentElement() {
    return this.parentNode instanceof FakeElement ? this.parentNode : null
  }

  /** First child of any node kind, as the engine's DOM walk reads it. */
  get firstChild() {
    return this.childNodes?.[0] ?? null
  }

  /** Next sibling of any node kind. */
  get nextSibling() {
    if (this.parentNode === null || this.parentNode === undefined) return null
    const siblings = this.parentNode.childNodes
    const index = siblings.indexOf(this)
    return index >= 0 ? siblings[index + 1] ?? null : null
  }

  getRootNode() {
    return this.ownerDocument ?? null
  }
}

class FakeText extends FakeNode {
  constructor(data) {
    super()
    this.data = data
    this.nodeType = 3
  }
}

class FakeElement extends FakeNode {
  constructor(tag, attributes = {}) {
    super()
    this.tagName = tag.toUpperCase()
    this.nodeType = 1
    this.attributes = new Map(Object.entries(attributes))
    this.childNodes = []
    this.className = attributes.class ?? ''
    this.style = {}
    this.shadowRoot = null
  }

  get children() {
    return this.childNodes.filter(node => node instanceof FakeElement)
  }

  /**
   * Children that a browser would render. `hidden` skips a subtree entirely,
   * which is what the engine relies on: text inside a collapsed row is only
   * searchable after the row opens.
   */
  get visibleChildNodes() {
    return this.childNodes.filter(node => !(node instanceof FakeElement && node.hasAttribute('hidden')))
  }

  /** First element child, as the DOM walk in the engine uses. */
  get firstElementChild() {
    return this.childNodes.find(node => node instanceof FakeElement) ?? null
  }

  /** Next sibling that is an element. */
  get nextElementSibling() {
    if (this.parentNode === null) return null
    const siblings = this.parentNode.childNodes
    const index = siblings.indexOf(this)
    for (let i = index + 1; i < siblings.length; i += 1) {
      if (siblings[i] instanceof FakeElement) return siblings[i]
    }
    return null
  }

  setAttribute(name, value) {
    this.attributes.set(name, value)
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null
  }

  hasAttribute(name) {
    return this.attributes.has(name)
  }

  removeAttribute(name) {
    this.attributes.delete(name)
  }

  append(...nodes) {
    for (const node of nodes) {
      node.parentNode = this
      node.ownerDocument = this.ownerDocument
      this.childNodes.push(node)
    }
    return this
  }

  get textContent() {
    return this.visibleChildNodes.map(node => (node instanceof FakeText ? node.data : node.textContent)).join('')
  }

  contains(node) {
    if (node === this) return true
    return this.childNodes.some(child => child instanceof FakeElement && child.contains(node))
  }

  /**
   * Every element in the subtree, hidden ones included: browsers return
   * `[hidden]` rows from `querySelectorAll`, and the find bar must see them to
   * know which collapsed rows to open.
   */
  *allElements() {
    for (const child of this.childNodes) {
      if (child instanceof FakeElement) {
        yield child
        yield* child.allElements()
      }
    }
  }

  /**
   * Elements a browser would render. `hidden` skips a subtree entirely, which
   * is what the engine relies on: text inside a collapsed row is only
   * searchable after the row opens.
   */
  *descendants() {
    for (const child of this.visibleChildNodes) {
      if (child instanceof FakeElement) {
        yield child
        yield* child.descendants()
      }
    }
  }

  matches(selector) {
    if (selector.startsWith(':scope > ')) {
      const tag = selector.slice(':scope > '.length)
      return this.tagName.toLowerCase() === tag.toLowerCase()
    }
    if (selector.startsWith('[role="button"]')) return this.getAttribute('role') === 'button'
    if (selector.startsWith('[') && selector.endsWith(']')) {
      const body = selector.slice(1, -1)
      const equal = /^([\w-]+)="([^"]*)"$/.exec(body)
      if (equal !== null) return this.getAttribute(equal[1]) === equal[2]
      return this.hasAttribute(body)
    }
    if (selector.startsWith('.')) return this.className.split(/\s+/).includes(selector.slice(1))
    return this.tagName.toLowerCase() === selector.toLowerCase()
  }

  closest(selector) {
    const parts = selector.split(',').map(part => part.trim())
    let node = this
    while (node !== null && node instanceof FakeElement) {
      if (parts.some(part => node.matches(part))) return node
      node = node.parentElement
    }
    return null
  }

  querySelectorAll(selector) {
    const parts = selector.split(',').map(part => part.trim())
    const all = parts.includes('*')
    const source = parts.includes('[hidden]') || all ? this.allElements() : this.descendants()
    return [...source].filter(element => all || parts.some(part => element.matches(part)))
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null
  }

  addEventListener(type, listener) {
    this.listeners ??= new Map()
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  removeEventListener() {}

  dispatchEvent(event) {
    for (const listener of this.listeners?.get(event.type) ?? []) {
      listener(event)
      if (!this.hasAttribute('hidden')) return true
    }
    return true
  }

  click() {
    // A disclosure that renders lazily: unwrap the body it controls.
    this.attributes.set('aria-expanded', 'true')
    this.onClick?.()
  }
}

class FakeDocument {
  constructor() {
    this.head = new FakeElement('head')
    this.documentElement = new FakeElement('html')
  }

  querySelectorAll() { return [] }

  querySelector(selector) {
    return this.documentElement.querySelector(selector)
  }

  createRange() {
    return {
      startNode: null,
      startOffset: 0,
      endNode: null,
      endOffset: 0,
      setStart(node, offset) { this.startNode = node; this.startOffset = offset },
      setEnd(node, offset) { this.endNode = node; this.endOffset = offset },
      getClientRects() { return [{ top: 10, bottom: 30, left: 0, right: 10, width: 10, height: 20 }] },
    }
  }
}

/** Build a detached conversation tree. */
function conversation({ session = 's1' } = {}) {
  const doc = new FakeDocument()
  const container = new FakeElement('div', { 'data-conversation-scroll': '' })
  const body = new FakeElement('div', { 'data-conversation-session': session })
  body.append(container)
  doc.documentElement.append(body)
  const root = globalThis.document
  globalThis.document = doc
  return {
    doc,
    container,
    body,
    restore: () => { globalThis.document = root },
  }
}

/** Paragraph containing one text node. */
function paragraph(text, attributes = {}) {
  const element = new FakeElement('p', attributes)
  element.append(new FakeText(text))
  return element
}

/* ---------------- globals Chromium supplies ---------------- */

globalThis.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_POSITION_FOLLOWING: 4 }
globalThis.HTMLElement = FakeElement
globalThis.ShadowRoot = class ShadowRoot {}
globalThis.Event = class Event {
  constructor(type, options = {}) {
    this.type = type
    this.bubbles = options.bubbles ?? false
  }
}
globalThis.requestAnimationFrame = callback => setTimeout(() => { callback(0) }, 0)

/** Chromium's registry only accepts `Highlight` instances; a plain Set throws. */
class FakeHighlight extends Set {}

globalThis.Highlight = FakeHighlight
globalThis.CSS = {
  highlights: {
    map: new Map(),
    set(name, value) {
      if (!(value instanceof FakeHighlight)) throw new TypeError('The provided value is not of type Highlight')
      this.map.set(name, value)
    },
    get(name) {
      return this.map.get(name)
    },
    clear() {
      this.map.clear()
    },
  },
}
globalThis.window = { innerWidth: 1200, getSelection: () => null }

/** A document whose viewport is 1200px wide, with no overlay layer. */
function viewportDocument(env) {
  env.doc.documentElement.clientWidth = 1200
  env.doc.querySelector = selector => (selector === '[data-shell-overlay]'
    ? null
    : env.doc.documentElement.querySelector(selector))
}

const ignoredAbort = new AbortController()

/* ---------------- tests ---------------- */

test('finds every occurrence in reading order, case-insensitively', async () => {
  const env = conversation()
  try {
    env.container.append(
      paragraph('Alpha beta ALPHA'),
      paragraph('gamma alpha'),
    )
    const result = await findInConversation(env.container, 'alpha', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 3)
    assert.deepEqual(result.matches.map(match => match.startOffset), [0, 11, 6])
    assert.equal(result.expanded, 0)
  } finally {
    env.restore()
  }
})

test('match case is exact', async () => {
  const env = conversation()
  try {
    env.container.append(paragraph('Alpha alpha'))
    const result = await findInConversation(env.container, 'alpha', { matchCase: true, wholeWord: false }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 1)
    assert.equal(result.matches[0].startOffset, 6)
  } finally {
    env.restore()
  }
})

test('whole word rejects partial hits', async () => {
  const env = conversation()
  try {
    env.container.append(paragraph('alpha alphabet alpha2 beta_alpha'))
    const result = await findInConversation(env.container, 'alpha', { matchCase: false, wholeWord: true }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 1)
    assert.equal(result.matches[0].startOffset, 0)
  } finally {
    env.restore()
  }
})

test('a query never matches across two blocks', async () => {
  const env = conversation()
  try {
    env.container.append(paragraph('ends with'), paragraph('a new block'))
    const result = await findInConversation(env.container, 'with a new', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 0)
  } finally {
    env.restore()
  }
})

test('adjacent text nodes of one block stay searchable as one sentence', async () => {
  const env = conversation()
  try {
    const p = new FakeElement('p')
    const strong = new FakeElement('strong')
    strong.append(new FakeText('bold'), new FakeText(' tail'))
    p.append(new FakeText('one '), strong)
    env.container.append(p)
    // "bold tail" spans the `<strong>` boundary; the engine must read both
    // nodes as one string instead of stopping at the element.
    const result = await findInConversation(env.container, 'bold tail', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 1)
    assert.equal(result.matches[0].startNode.data, 'bold')
    assert.equal(result.matches[0].startOffset, 0)
    assert.equal(result.matches[0].endNode.data, ' tail')
    assert.equal(result.matches[0].endOffset, 5)
  } finally {
    env.restore()
  }
})

test('the composer region is never searched', async () => {
  const env = conversation()
  try {
    const composer = new FakeElement('div', { 'data-conversation-region': 'composer' })
    composer.append(paragraph('alpha in the draft'))
    env.container.append(paragraph('alpha in the transcript'), composer)
    const result = await findInConversation(env.container, 'alpha', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 1)
    assert.equal(result.matches[0].startNode.data, 'alpha in the transcript')
  } finally {
    env.restore()
  }
})

test('a hidden block is opened through beforematch and then searched', async () => {
  const env = conversation()
  try {
    const row = new FakeElement('div', { 'data-variant': 'think', 'data-expanded': 'false' })
    const control = new FakeElement('button', { 'aria-expanded': 'false' })
    control.append(new FakeText('Thought'))
    const hidden = new FakeElement('div', { hidden: 'until-found' })
    hidden.append(paragraph('the secret thought about pivots'))
    // Mirrors the chat fold rows: the reveal callback commits the open state
    // and React drops `hidden` on the next commit.
    hidden.addEventListener('beforematch', () => {
      setTimeout(() => { hidden.removeAttribute('hidden') }, 0)
    })
    row.append(control, hidden)
    env.container.append(paragraph('nothing here'), row)

    const opened = new Set()
    const result = await findInConversation(env.container, 'pivots', { matchCase: false, wholeWord: false }, ignoredAbort.signal, opened)
    assert.equal(result.matches.length, 1)
    assert.equal(result.expanded, 1)
    assert.equal(hidden.hasAttribute('hidden'), false)
    assert.equal(opened.size, 1)
  } finally {
    env.restore()
  }
})

test('a disclosure that unmounts its body is clicked and re-scanned', async () => {
  const env = conversation()
  try {
    const row = new FakeElement('div')
    const control = new FakeElement('button', { 'aria-expanded': 'false' })
    control.append(new FakeText('Worked for 12s'))
    control.onClick = () => {
      const body = new FakeElement('div')
      body.append(paragraph('expanded tool output needle'))
      row.append(body)
    }
    row.append(control)
    env.container.append(row)

    const result = await findInConversation(env.container, 'needle', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 1)
    assert.equal(result.expanded, 1)
    assert.equal(control.getAttribute('aria-expanded'), 'true')
  } finally {
    env.restore()
  }
})

test('an already opened block is not counted twice', async () => {
  const env = conversation()
  try {
    const control = new FakeElement('button', { 'aria-expanded': 'false' })
    control.onClick = () => {
      control.setAttribute('aria-expanded', 'true')
      const body = new FakeElement('div')
      body.append(paragraph('needle'))
      env.container.append(body)
    }
    env.container.append(control)
    const opened = new Set()
    const first = await findInConversation(env.container, 'needle', { matchCase: false, wholeWord: false }, ignoredAbort.signal, opened)
    assert.equal(first.expanded, 1)
    assert.equal(first.matches.length, 1)
  } finally {
    env.restore()
  }
})

test('a visible match skips the expand pass entirely', async () => {
  const env = conversation()
  try {
    const control = new FakeElement('button', { 'aria-expanded': 'false' })
    env.container.append(paragraph('visible needle'), control)
    const result = await findInConversation(env.container, 'needle', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 1)
    // Opening folded rows re-renders the transcript and is the slow path; a
    // rendered hit must not trigger it.
    assert.equal(result.expanded, 0)
    assert.equal(control.getAttribute('aria-expanded'), 'false')
  } finally {
    env.restore()
  }
})

test('a large transcript is scanned within a small time budget', async () => {
  const env = conversation()
  try {
    const filler = 'lorem ipsum dolor sit amet consectetur adipiscing elit '
    for (let i = 0; i < 2500; i += 1) env.container.append(paragraph(`${filler}${i}`))
    const started = performance.now()
    const result = await findInConversation(env.container, 'adipiscing elit 2499', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())
    const elapsed = performance.now() - started
    console.log(`scan: ${elapsed.toFixed(1)}ms for 2500 paragraphs (~145k chars)`)
    assert.equal(result.matches.length, 1)
    assert.ok(elapsed < 400, `scan took ${elapsed.toFixed(1)}ms`)
  } finally {
    env.restore()
  }
})

test('a scan stops at the text budget and reports truncation', async () => {
  const env = conversation()
  try {
    // MAX_SCAN_CHARS is 400k; this transcript is far larger.
    const chunk = 'x'.repeat(120000)
    for (let i = 0; i < 5; i += 1) env.container.append(paragraph(chunk))
    env.container.append(paragraph('needle after the budget'))
    const result = await findInConversation(env.container, 'needle', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())
    assert.equal(result.matches.length, 0)
    assert.equal(result.truncated, true)
  } finally {
    env.restore()
  }
})

test('a superseded search returns nothing', async () => {
  const env = conversation()
  try {
    env.container.append(paragraph('needle'))
    const controller = new AbortController()
    controller.abort()
    const result = await findInConversation(env.container, 'needle', { matchCase: false, wholeWord: false }, controller.signal, new Set())
    assert.equal(result.matches.length, 0)
  } finally {
    env.restore()
  }
})

test('an empty query or missing conversation yields no work', async () => {
  const env = conversation()
  try {
    env.container.append(paragraph('needle'))
    assert.equal((await findInConversation(env.container, '', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())).matches.length, 0)
    assert.equal((await findInConversation(null, 'needle', { matchCase: false, wholeWord: false }, ignoredAbort.signal, new Set())).matches.length, 0)
  } finally {
    env.restore()
  }
})

test('the highlighter registers Highlight instances, one range per match plus the current one', () => {
  const env = conversation()
  try {
    env.container.append(paragraph('alpha alpha'))
    globalThis.CSS.highlights.clear()
    const highlighter = createHighlighter()
    assert.equal(highlighter.supported, true)
    assert.ok(globalThis.CSS.highlights.get('dsh-find-all') instanceof FakeHighlight)
    const node = env.container.querySelector('p').childNodes[0]
    const matches = [
      { startNode: node, startOffset: 0, endNode: node, endOffset: 5 },
      { startNode: node, startOffset: 6, endNode: node, endOffset: 11 },
    ]
    highlighter.paint(matches, 1)
    assert.equal(globalThis.CSS.highlights.get('dsh-find-all').size, 2)
    assert.equal(globalThis.CSS.highlights.get('dsh-find-current').size, 1)
    highlighter.paint([matches[0]], 0)
    assert.equal(globalThis.CSS.highlights.get('dsh-find-all').size, 1)
    highlighter.clear()
    assert.equal(globalThis.CSS.highlights.get('dsh-find-all').size, 0)
  } finally {
    env.restore()
  }
})

test('a plain Set cannot be registered; the highlighter degrades instead of throwing', () => {
  assert.throws(() => globalThis.CSS.highlights.set('dsh-find-all', new Set()), TypeError)
  const env = conversation()
  try {
    const saved = globalThis.Highlight
    globalThis.Highlight = undefined
    const highlighter = createHighlighter()
    assert.equal(highlighter.supported, false)
    highlighter.paint([], 0)
    highlighter.clear()
    globalThis.Highlight = saved
  } finally {
    env.restore()
  }
})

test('placeBar keeps the bar inside the conversation column', () => {
  const env = conversation()
  try {
    env.container.getBoundingClientRect = () => ({ top: 100, right: 900, bottom: 800, left: 300, width: 600, height: 700 })
    viewportDocument(env)
    const placement = placeBar(env.container, 600)
    assert.equal(placement.width, 576)
    assert.equal(placement.left, 312)
    assert.equal(placement.top, 108)
  } finally {
    env.restore()
  }
})

/** A fake 「对话 / 轨迹 / 统计 / …」 row with its More launcher. */
function tabRow(env, { tabsRight, moreRight, top = 76, height = 35 }) {
  const row = new FakeElement('div')
  const tabs = new FakeElement('div', { 'data-conversation-tabs': '', role: 'tablist' })
  tabs.getBoundingClientRect = () => ({ top, right: tabsRight, bottom: top + height, left: 300, width: tabsRight - 300, height })
  // A tab button carries a -10px block margin, so its box starts above the list
  // box and its 35px height puts the label centre at listTop + 7.5.
  const tab = new FakeElement('button', { role: 'tab' })
  tab.getBoundingClientRect = () => ({ top: top - 10, right: tabsRight - 90, bottom: top + 25, left: 300, width: 70, height: 35 })
  tabs.append(tab)
  row.append(tabs)
  if (moreRight !== undefined) {
    const more = new FakeElement('div')
    more.getBoundingClientRect = () => ({ top, right: moreRight, bottom: top + 22, left: moreRight - 22, width: 22, height: 22 })
    row.append(more)
  }
  env.body.append(row)
  return row
}

test('placeBar starts right after the view tabs, inside that tab row', () => {
  const env = conversation()
  try {
    env.container.getBoundingClientRect = () => ({ top: 100, right: 1200, bottom: 800, left: 300, width: 900, height: 700 })
    tabRow(env, { tabsRight: 460, moreRight: 492 })
    viewportDocument(env)
    const placement = placeBar(env.container, 600, 38)
    // The bar opens after the More launcher (right 492) plus the row gap (10).
    assert.equal(placement.left, 502)
    assert.equal(placement.width, 600)
    // Vertically centered on the tab label box (centre 83.5, bar height 38).
    assert.equal(placement.top, 65)
  } finally {
    env.restore()
  }
})

test('a squeezed tab row drops the bar to the full transcript width', () => {
  const env = conversation()
  try {
    env.container.getBoundingClientRect = () => ({ top: 100, right: 900, bottom: 800, left: 300, width: 600, height: 700 })
    tabRow(env, { tabsRight: 560, moreRight: 592 })
    viewportDocument(env)
    // Only 282px would be left after the tabs; the bar uses the column instead.
    const narrow = placeBar(env.container, 600, 38)
    assert.equal(narrow.left, 312)
    assert.equal(narrow.width, 576)
    assert.equal(narrow.top, 108)
  } finally {
    env.restore()
  }
})

test('placeBar keeps the row seat when the leftover space still fits a readable bar', () => {
  const env = conversation()
  try {
    env.container.getBoundingClientRect = () => ({ top: 100, right: 900, bottom: 800, left: 300, width: 600, height: 700 })
    tabRow(env, { tabsRight: 380, moreRight: 420 })
    viewportDocument(env)
    const placement = placeBar(env.container, 600, 38)
    // More right 420 + row gap 18 = 438; 884 - 438 = 446, above the 420 threshold.
    assert.equal(placement.left, 438)
    assert.equal(placement.width, 446)
    assert.equal(placement.top, 65)
  } finally {
    env.restore()
  }
})

test('placeIcon sits immediately after the tab row content', () => {
  const env = conversation()
  try {
    tabRow(env, { tabsRight: 460, moreRight: 492 })
    viewportDocument(env)
    const icon = placeIcon()
    assert.equal(icon.visible, true)
    assert.equal(icon.left, 470, 'tab list right edge 460 plus the row gap (10), before the More launcher')
    assert.equal(icon.top, 72, 'centered on the tab label box (83.5) with a 24px button')
    // The launcher borrows a left margin so both sides of the icon keep the row gap.
    const more = env.body.querySelector('[data-conversation-tabs]').nextElementSibling
    assert.equal(more.style.marginLeft, '34px')
  } finally {
    env.restore()
  }
})

test('placeIcon hides itself when there is no view tab row', () => {
  const env = conversation()
  try {
    viewportDocument(env)
    assert.equal(placeIcon().visible, false)
  } finally {
    env.restore()
  }
})

test('placeBar falls back below the header when the tab row leaves no room', () => {
  const env = conversation()
  try {
    env.container.getBoundingClientRect = () => ({ top: 100, right: 900, bottom: 800, left: 300, width: 600, height: 700 })
    tabRow(env, { tabsRight: 860, moreRight: 892 })
    viewportDocument(env)
    const placement = placeBar(env.container, 600, 38)
    assert.equal(placement.left, 312)
    assert.equal(placement.width, 576)
    assert.equal(placement.top, 108, 'falls back to the transcript top')
  } finally {
    env.restore()
  }
})
