/**
 * Standalone extraction of the engine section inlined in `client/flat.js`.
 *
 * Generated from the shipped source; edit `client/flat.js`, then run
 * `node scripts/extract-fixtures.mjs`. The parity check fails when this copy and
 * the shipped section drift apart.
 */
/** Attribute on the conversation body; one per rendered Session. */
const CONVERSATION = '[data-conversation-session]'

/** Attribute marks the composer seat, which the find bar never searches. */
const COMPOSER = '[data-conversation-region="composer"]'

/** Element tags whose text is never part of the scan. */
const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION'])

/** Interactive controls that can reveal collapsed content. */
const EXPANDABLE = 'button, [role="button"], summary, [aria-expanded]'

/** Upper bound on blocks opened by one search, so a pathological view cannot stall it. */
const MAX_EXPANSIONS = 24

/** Upper bound on text scanned per pass; a huge transcript is cut, not stalled. */
const MAX_SCAN_CHARS = 400000

/** Upper bound on painted matches; beyond it the count reads `2000+`. */
const MAX_MATCHES = 2000

/** Scrollable element that holds the conversation transcript. */
function findConversationContainer() {
  const body = document.querySelector(CONVERSATION)
  if (body === null) return null
  const scroll = body.querySelector('[data-conversation-scroll]')
  return scroll ?? body
}

/**
 * Whether a VISIBLE modal dialog owns Escape right now. Hidden dialog roots
 * are mounted permanently by parts of the shell, so a bare
 * `querySelector('[role="dialog"]')` would block the find bar's own Escape.
 */
function hasVisibleDialog() {
  for (const dialog of document.querySelectorAll('[role="dialog"]')) {
    if (dialog.hasAttribute('hidden') || dialog.getAttribute('aria-hidden') === 'true') continue
    if (dialog.getClientRects().length > 0) return true
  }
  return false
}

/** Translate match offsets into a DOM Range (cached on the match). */
function rangeOf(match) {
  if (match.range !== undefined && match.range.startContainer === match.startNode
    && match.range.startOffset === match.startOffset) return match.range
  const range = document.createRange()
  range.setStart(match.startNode, match.startOffset)
  range.setEnd(match.endNode, match.endOffset)
  match.range = range
  return range
}

/**
 * Create the highlight registry for one browser session, or an inert fallback.
 *
 * The registry only accepts `Highlight` instances; a plain `Set` throws, which
 * would leave every match unpainted. When the API is unavailable the bar still
 * counts and jumps, it just cannot paint.
 *
 * Ranges are cached on each match, so stepping through hits and repainting
 * after a layout change never rebuilds thousands of DOM ranges.
 */
function createHighlighter() {
  const registry = CSS.highlights
  if (registry === undefined || typeof Highlight !== 'function') {
    return { supported: false, paint: () => {}, setCurrent: () => {}, clear: () => {} }
  }
  let all
  let current
  try {
    all = new Highlight()
    current = new Highlight()
    registry.set('dsh-find-all', all)
    registry.set('dsh-find-current', current)
  } catch {
    return { supported: false, paint: () => {}, setCurrent: () => {}, clear: () => {} }
  }
  return {
    supported: true,
    paint(matches, index) {
      all.clear()
      current.clear()
      for (let i = 0; i < matches.length; i += 1) {
        const match = matches[i]
        if (match === undefined) continue
        all.add(rangeOf(match))
        if (i === index) current.add(rangeOf(match))
      }
    },
    /** Move the strong highlight without touching the full match set. */
    setCurrent(matches, index) {
      current.clear()
      const match = matches[index]
      if (match !== undefined) current.add(rangeOf(match))
    },
    clear() {
      all.clear()
      current.clear()
    },
  }
}

/** Lower-case a query, or keep it when case folding would break offset mapping. */
function fold(text, matchCase) {
  if (matchCase) return text
  const lowered = text.toLocaleLowerCase()
  // Folding may change length for a few scripts; offsets must stay aligned
  // with the original text nodes, so keep those texts exact.
  return lowered.length === text.length ? lowered : text
}

/** Word characters used by the whole-word boundary test; CJK counts as words. */
function isWordCharacter(char) {
  if (char === undefined) return false
  return /[\p{L}\p{N}_]/u.test(char)
}

/** Whether a control is a collapsed disclosure. */
function isCollapsedControl(control) {
  if (!(control instanceof HTMLElement)) return false
  if (control.hasAttribute('disabled')) return false
  const expanded = control.getAttribute('aria-expanded')
  if (expanded === 'true') return false
  if (expanded === 'false') return true
  const open = control.getAttribute('data-open')
  if (open === 'true') return false
  if (open === 'false') return true
  return control.getAttribute('data-variant') === 'think' && control.getAttribute('data-expanded') !== 'true'
}

/**
 * Every visible text node in the conversation, without the selector engine.
 *
 * Hidden subtrees are skipped: their text cannot paint a highlight, and they
 * are only opened (and rescanned) when the visible pass finds nothing. The
 * walk stops at MAX_SCAN_CHARS so a pathological transcript degrades instead
 * of freezing the page.
 */
function collectTextNodes(root) {
  const nodes = []
  let chars = 0
  let truncated = false
  const walk = (container) => {
    for (let child = container.firstChild; child !== null; child = child.nextSibling) {
      if (chars >= MAX_SCAN_CHARS) {
        truncated = true
        return
      }
      if (child.nodeType === Node.TEXT_NODE) {
        if (child.data.length > 0) {
          nodes.push(child)
          chars += child.data.length
        }
        continue
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue
      const element = child
      if (SKIPPED_TAGS.has(element.tagName)) continue
      if (element.hasAttribute('hidden') || element.hasAttribute('inert')) continue
      if (element.getAttribute('aria-hidden') === 'true') continue
      if (element.hasAttribute('data-dsh-find-ui')) continue
      if (element.getAttribute('data-conversation-region') === 'composer') continue
      walk(child)
      const shadow = element.shadowRoot
      if (shadow !== null && shadow !== undefined) walk(shadow)
    }
  }
  walk(root)
  return { nodes, truncated }
}

/** Ancestor element across a shadow boundary. */
function parentAcrossRoots(node) {
  if (node.parentElement !== null) return node.parentElement
  const root = node.getRootNode()
  return root instanceof ShadowRoot ? root.host : null
}

/**
 * Join node text in reading order. Inline text nodes stay adjacent, so a
 * sentence split by `<strong>`/`<a>` markers is still searchable as one
 * string. A different nearest block gets a space plus a `NUL` separator, which
 * keeps a query from matching across a rendered boundary (two list items, a
 * message and its footer).
 */
function flatten(nodes) {
  let text = ''
  const starts = []
  const ends = []
  let previous = null
  let previousBlock = null
  // Most text nodes in one block share a parent; resolve the nearest block
  // once per parent instead of walking ancestors for every node.
  const blockCache = new Map()
  const blockOf = (parent) => {
    if (parent === null) return null
    let block = blockCache.get(parent)
    if (block !== undefined) return block
    block = parent.closest('p') ?? parent.closest('li') ?? parent.closest('blockquote')
      ?? parent.closest('h1, h2, h3, h4, h5, h6') ?? parent.closest('pre')
      ?? parent.closest('table, tr, td, th') ?? parent.closest('div, section, article')
      ?? parent
    blockCache.set(parent, block)
    return block
  }
  for (const node of nodes) {
    const parent = node.parentElement
    const block = blockOf(parent)
    if (previous !== null) {
      const sameBlock = block !== null && block === previousBlock
      // Adjacent inline text nodes concatenate: their own whitespace already
      // separates words, and inserting one would change the query text.
      if (sameBlock && previous.parentElement === parent) {
        // no separator
      } else {
        const trailing = previous.data.endsWith(' ') || previous.data.endsWith('\n') || previous.data.endsWith('\t')
        const leading = /^[ \n\t]/.test(node.data)
        if (!sameBlock) text += trailing || leading ? ' \u0000 ' : '\u0000 '
        else if (!trailing && !leading) text += ' '
      }
    }
    starts.push(text.length)
    text += node.data
    ends.push(text.length)
    previous = node
    previousBlock = block
  }
  return { text, starts, ends }
}

/** Text node containing one flat offset. */
function nodeAt(flat, nodes, offset) {
  let low = 0
  let high = nodes.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    const start = flat.starts[middle] ?? 0
    const end = flat.ends[middle] ?? 0
    if (offset < start) high = middle - 1
    else if (offset >= end) low = middle + 1
    else {
      const node = nodes[middle]
      return node === undefined ? null : { node, offset: offset - start }
    }
  }
  return null
}

/** Convert one flat `[start, end)` span into a DOM match. */
function matchOf(flat, nodes, start, end) {
  const from = nodeAt(flat, nodes, start)
  const to = nodeAt(flat, nodes, end - 1)
  if (from === null || to === null) return null
  return { startNode: from.node, startOffset: from.offset, endNode: to.node, endOffset: to.offset + 1 }
}

/** Rebuild the searchable snapshot. */
/** Rebuild the searchable snapshot, or null when nothing visible holds text. */
function prepare(root) {
  const { nodes, truncated } = collectTextNodes(root)
  if (nodes.length === 0) return null
  return { nodes, flat: flatten(nodes), truncated }
}

/**
 * Locate every hit of one query in one snapshot.
 * @returns {{ matches: object[], truncated: boolean }} hits in reading order.
 */
function matchesIn(source, query, options) {
  const needle = fold(query, options.matchCase)
  if (needle === '') return { matches: [], truncated: false }
  const haystack = fold(source.flat.text, options.matchCase)
  const found = []
  let from = 0
  let truncated = source.truncated
  while (from <= haystack.length) {
    const index = haystack.indexOf(needle, from)
    if (index < 0) break
    from = index + Math.max(1, needle.length)
    if (options.wholeWord && (isWordCharacter(haystack[index - 1]) || isWordCharacter(haystack[index + needle.length]))) {
      continue
    }
    const match = matchOf(source.flat, source.nodes, index, index + needle.length)
    if (match !== null) {
      found.push(match)
      // Bound painted ranges: beyond this the count is approximate and the
      // per-keystroke cost stays flat on very large transcripts.
      if (found.length >= MAX_MATCHES) {
        truncated = true
        break
      }
    }
  }
  return { matches: found, truncated }
}

/** Nearest collapsed disclosure control above a hidden block (bounded walk). */
function controlFor(hidden) {
  let node = parentAcrossRoots(hidden)
  let depth = 0
  while (node !== null && node.tagName !== 'BODY' && depth < 6) {
    const candidates = node.querySelectorAll(EXPANDABLE)
    for (const candidate of candidates) {
      // A control inside the hidden block cannot open it.
      if (hidden.contains(candidate)) continue
      if (isCollapsedControl(candidate)) return candidate
    }
    node = parentAcrossRoots(node)
    depth += 1
  }
  return null
}

/** Collapsed blocks in this scope, in document order, bounded by MAX_EXPANSIONS. */
function collapsedBlocks(scope) {
  const hiddenTargets = []
  const controls = []
  // One walk over the elements of the scope: cheap attribute checks only, no
  // selector engine, so a large transcript cannot stall the expand pass.
  const walk = (element) => {
    for (let child = element.firstElementChild; child !== null; child = child.nextElementSibling) {
      if (hiddenTargets.length + controls.length > MAX_EXPANSIONS * 4) return
      if (child.getAttribute('data-conversation-region') === 'composer') continue
      if (child.hasAttribute('hidden')) {
        hiddenTargets.push(child)
        continue
      }
      if (isExpandableControl(child) && isCollapsedControl(child)) {
        controls.push(child)
        continue
      }
      walk(child)
    }
  }
  walk(scope)
  const blocks = []
  const claimed = new Set()
  for (const hidden of hiddenTargets) {
    if (blocks.length >= MAX_EXPANSIONS) break
    const control = controlFor(hidden)
    if (control !== null) claimed.add(control)
    blocks.push({ target: hidden, control })
  }
  for (const control of controls) {
    if (blocks.length >= MAX_EXPANSIONS) break
    if (claimed.has(control)) continue
    if (hiddenTargets.some(hidden => hidden === control || control.contains(hidden))) continue
    blocks.push({ target: control, control })
  }
  return blocks
}

/** Whether an element matches the expandable-control list (no selector engine). */
function isExpandableControl(element) {
  if (element.tagName === 'BUTTON' || element.tagName === 'SUMMARY') return true
  if (element.getAttribute('role') === 'button') return true
  return element.hasAttribute('aria-expanded')
}

/** A stable key for one collapsed block, so one session opens it only once. */
function signature(block) {
  const target = block.target
  const row = target.closest('[data-variant], [data-open], [data-turn-process]')
  return `${target.tagName}|${target.className}|${row?.tagName ?? ''}${row?.className ?? ''}|${(target.textContent ?? '').slice(0, 48)}`
}

/** Open one collapsed block, preferring the app's own reveal path. */
function openBlock(block) {
  if (block.target.hasAttribute('hidden')) {
    // The chat fold rows listen for `beforematch` and expand themselves.
    block.target.dispatchEvent(new Event('beforematch', { bubbles: false, cancelable: false }))
    if (!block.target.hasAttribute('hidden')) return
  }
  if (block.control !== null && block.control !== block.target && block.control.isConnected) {
    block.control.click()
    return
  }
  // A control whose body is unmounted is itself the target.
  if (block.control === block.target) block.control.click()
}

/** Give React one frame to commit an expansion. */
function nextFrame() {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 16)
      return
    }
    requestAnimationFrame(() => { setTimeout(resolve, 0) })
  })
}

/**
 * Search the conversation.
 *
 * The visible pass is the whole cost of a normal search: hidden subtrees are
 * skipped, so folded thinking rows and process groups are only opened when
 * the visible pass finds NOTHING. That keeps every keystroke proportional to
 * the transcript instead of re-rendering every collapsed row, and it bounds
 * expansion work (MAX_EXPANSIONS) and scan size (MAX_SCAN_CHARS).
 *
 * @param {HTMLElement|null} container - conversation scrollport.
 * @param {string} query - reader query.
 * @param {{ matchCase: boolean, wholeWord: boolean }} options - matching flags.
 * @param {AbortSignal} signal - cancellation for a superseded search.
 * @param {Set<string>} opened - signatures already opened in this session.
 * @returns {Promise<{ matches: object[], expanded: number, truncated: boolean }>} result.
 */
async function findInConversation(container, query, options, signal, opened) {
  if (container === null) return { matches: [], expanded: 0, truncated: false }
  if (fold(query, options.matchCase) === '') return { matches: [], expanded: 0, truncated: false }

  let source = prepare(container)
  const first = source === null ? { matches: [], truncated: false } : matchesIn(source, query, options)
  if (signal.aborted) return { matches: [], expanded: 0, truncated: false }
  // A visible hit is enough: opening every folded row would re-render the
  // whole transcript and is the slow path that froze the page.
  if (first.matches.length > 0 || first.truncated) {
    return { matches: first.matches, expanded: 0, truncated: first.truncated }
  }

  const blocks = collapsedBlocks(container)
  let expanded = 0
  for (const block of blocks) {
    if (signal.aborted) return { matches: [], expanded, truncated: false }
    const key = signature(block)
    if (opened.has(key)) continue
    opened.add(key)
    expanded += 1
    openBlock(block)
  }
  if (expanded === 0) return { matches: [], expanded: 0, truncated: false }
  await nextFrame()
  if (signal.aborted) return { matches: [], expanded, truncated: false }
  source = prepare(container)
  if (source === null) return { matches: [], expanded, truncated: false }
  const second = matchesIn(source, query, options)
  return { matches: second.matches, expanded, truncated: second.truncated }
}

/**
 * Scroll the conversation so the current match sits comfortably in view.
 *
 * A hidden match is revealed first: `beforematch` opens the collapsed row and
 * React re-lays out, after which one more frame exposes a rectangle to scroll
 * to. Matches already on screen still scroll, so repeated Enter presses walk
 * the transcript instead of leaving the reader where they were.
 */
async function revealMatch(match, container) {
  let rect = rangeOf(match).getClientRects()[0]
  if (rect === undefined) {
    let node = match.startNode.parentElement
    while (node !== null) {
      if (node.hasAttribute('hidden')) {
        node.dispatchEvent(new Event('beforematch', { bubbles: false, cancelable: false }))
        break
      }
      node = parentAcrossRoots(node)
    }
    await nextFrame()
    await nextFrame()
    rect = rangeOf(match).getClientRects()[0]
  }
  if (rect === undefined) {
    match.startNode.parentElement?.scrollIntoView({ block: 'center', inline: 'nearest' })
    return
  }
  const target = container.getBoundingClientRect()
  const offset = Math.max(24, (target.height - rect.height) / 2)
  // Respect reduced motion; the host sheet declares no scroll behavior.
  const behavior = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth'
  container.scrollTo({ top: Math.max(0, container.scrollTop + rect.top - target.top - offset), behavior })
}

/** The single-line selection inside the conversation, when the reader has one. */
function selectedConversationText() {
  const selection = window.getSelection()
  if (selection === null || selection.isCollapsed) return ''
  const text = selection.toString()
  if (text.trim() === '' || text.length > 120 || text.includes('\n')) return ''
  const anchor = selection.anchorNode
  const element = anchor === null ? null
    : anchor.nodeType === Node.TEXT_NODE ? anchor.parentElement
      : anchor instanceof Element ? anchor : null
  if (element === null || element.closest(CONVERSATION) === null) return ''
  return text
}

/** Size of the inline magnifier and its fallback gap when the row has none. */
const FIND_ICON_SIZE = 24
const FIND_ICON_FALLBACK_GAP = 8

/** Leftover tab-row width needed to keep the bar in the row; below it the bar drops below the header. */
const MIN_ROW_SEAT_WIDTH = 420

/** The view tab row's geometry, or null while it is not rendered. */
function findTabRow() {
  const tabs = document.querySelector('[data-conversation-tabs]')
  if (tabs === null) return null
  const rect = tabs.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  let more = tabs.nextElementSibling
  while (more !== null && more.getBoundingClientRect().width === 0) more = more.nextElementSibling
  // Tab buttons carry a negative block margin, so the tab-list box is not the
  // visual row: vertical alignment must follow the tab button box instead.
  const anchor = tabs.querySelector('button')
  return { tabs, rect, more, anchor }
}

/** Element whose left margin the magnifier borrows so it sits before the More launcher. */
let shiftedMore = null
let shiftedMoreMargin = ''
/** Spacing around the magnifier, captured before the launcher is pushed aside. */
let seatGap = FIND_ICON_FALLBACK_GAP

/** The row's own spacing between the tab list and the launcher (captured unshifted). */
function rowGap(row) {
  if (row.more === null || row.more === undefined) return FIND_ICON_FALLBACK_GAP
  const moreRect = row.more.getBoundingClientRect()
  return Math.max(4, Math.min(24, moreRect.left - row.rect.right))
}

/** Vertical centre of the tab labels, which is what "aligned" means here. */
function rowCenterY(row) {
  const box = row.anchor === null || row.anchor === undefined ? row.rect : row.anchor.getBoundingClientRect()
  return box.top + box.height / 2
}

/** Gap to use now: the captured one once the launcher has been pushed aside. */
function currentGap(row) {
  if (row.more !== null && row.more !== undefined && row.more === shiftedMore) return seatGap
  return rowGap(row)
}

/** Make room for the magnifier immediately after the tab list, keeping equal gaps. */
function reserveIconSeat(more, gap) {
  if (more === null || more === undefined) {
    releaseIconSeat()
    return
  }
  if (more === shiftedMore) {
    more.style.marginLeft = `${FIND_ICON_SIZE + seatGap}px`
    return
  }
  releaseIconSeat()
  shiftedMore = more
  shiftedMoreMargin = more.style.marginLeft
  seatGap = gap
  more.style.marginLeft = `${FIND_ICON_SIZE + seatGap}px`
}

/** Give the borrowed margin back; safe to call repeatedly. */
function releaseIconSeat() {
  if (shiftedMore === null) return
  shiftedMore.style.marginLeft = shiftedMoreMargin
  shiftedMore = null
  shiftedMoreMargin = ''
  seatGap = FIND_ICON_FALLBACK_GAP
}

/**
 * Place the magnifier immediately after 「对话 / 轨迹 / 统计」, BEFORE the More
 * launcher: the row has no plugin seat, so the icon floats in the overlay and
 * borrows the launcher's left margin to make room. The icon takes the row's
 * own gap on both sides, so it sits in the row as if it were a tab control.
 * It hides (and gives the margin back) when the row is absent or too narrow.
 */
function placeIcon() {
  const row = findTabRow()
  if (row === null) {
    releaseIconSeat()
    return { visible: false, left: 0, top: 0 }
  }
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth
  const layer = document.querySelector('[data-shell-overlay]')
  const bounds = layer?.getBoundingClientRect()
  const rightLimit = bounds === undefined ? viewportWidth - 16 : bounds.right - 16
  const topLimit = bounds === undefined ? 8 : bounds.top + 8
  const gap = currentGap(row)
  const left = row.rect.right + gap
  if (left + FIND_ICON_SIZE > rightLimit) {
    releaseIconSeat()
    return { visible: false, left, top: 0 }
  }
  reserveIconSeat(row.more, rowGap(row))
  return {
    visible: true,
    left,
    top: Math.max(topLimit, Math.round(rowCenterY(row) - FIND_ICON_SIZE / 2)),
  }
}

/**
 * Keep the bar over the transcript and inside the frame's overlay layer.
 *
 * The preferred seat is directly AFTER the view tabs: the magnifier sits right
 * after 「统计」 and the bar opens right after the row's More launcher, so both
 * read as the row's next items. When that row is missing, or the free space
 * after it is narrower than the bar's minimum, the bar drops to the
 * transcript's top right instead.
 */
function placeBar(container, barWidth, barHeight = 38) {
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth
  const layer = document.querySelector('[data-shell-overlay]')
  const bounds = layer?.getBoundingClientRect()
  const rightLimit = bounds === undefined ? viewportWidth - 16 : bounds.right - 16
  const topLimit = bounds === undefined ? 8 : bounds.top + 8
  if (container === null) {
    return { left: Math.max(16, rightLimit - barWidth), top: topLimit + 8, width: barWidth }
  }
  const rect = container.getBoundingClientRect()
  const right = Math.min(rect.right - 16, rightLimit)
  // Seat the bar in the view tab row only when the leftover space can hold a
  // readable bar. A dragged-in right sidebar shrinks that space, so the bar
  // drops to the transcript's full width instead of squeezing its input.
  const row = findTabRow()
  if (row !== null) {
    const moreRect = row.more?.getBoundingClientRect()
    const gap = currentGap(row)
    const left = moreRect !== undefined && moreRect.width > 0
      ? moreRect.right + gap
      : row.rect.right + gap + FIND_ICON_SIZE + gap
    const available = right - left
    if (available >= MIN_ROW_SEAT_WIDTH) {
      return {
        left,
        top: Math.max(topLimit, Math.round(rowCenterY(row) - barHeight / 2)),
        width: Math.min(barWidth, available),
      }
    }
  }
  const layerBottom = bounds === undefined
    ? (window.innerHeight || document.documentElement.clientHeight || 800)
    : bounds.bottom
  // Use the whole transcript width below the header, not the leftover after
  // the tabs: a narrow column still gets a usable input.
  const edge = Math.min(rect.right - 12, rightLimit)
  const width = Math.max(280, Math.min(barWidth, rect.width - 24))
  return {
    left: Math.max(16, edge - width),
    top: Math.max(topLimit, Math.min(rect.top + 8, layerBottom - 120)),
    width,
  }
}

/** The helpers the shipped bundle relies on, re-exported for the parity check. */
export { findConversationContainer, createHighlighter, findInConversation, revealMatch, selectedConversationText, placeBar, placeIcon }
