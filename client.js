/**
 * Browser module entry for dsh-find — GENERATED from client/flat.js by
 * scripts/build.mjs. Edit the flat source, then run `node scripts/build.mjs`.
 *
 * Loaded as a classic script: no `import`, no `export`.
 */
window.__ModuleLoader__.load({
  id: 'dsh-find',
  /**
   * Flat, dependency-free factory for dsh-find.
   *
   * The DSH client module table resolves every `require` by package id, not by
   * file path, so a bundle with several relative modules would either miss the
   * table or collide with another package's ids. The whole plugin therefore lives
   * in this one factory, which only asks the shell's seed table for React.
   *
   * Sections are marked `==== <name> ====` for navigation; they were separate
   * modules before the inlining.
   */
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /* ==== store.js ==== */
    /**
     * Find-bar state, shared by the Ctrl+F command and the shell.overlay entry.
     *
     * A plain observable instead of a slot store: the command runs outside React
     * and the bar renders inside a root-scoped slot entry, so both sides hold
     * this one source through the injection face. `getSnapshot` returns the same
     * object until something changes, which is what React's
     * `useSyncExternalStore` needs.
     */

    /** Immutable find-bar state. */
    const INITIAL_FIND_STATE = Object.freeze({ open: false, focusRequest: 0 })

    /**
     * Create the find-bar source.
     * @returns the observable source and the three actions both entry points use.
     */
    function createFindStore() {
      let state = INITIAL_FIND_STATE
      const listeners = new Set()
      const emit = (next) => {
        state = Object.freeze(next)
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.error('dsh-find: subscriber failed', error)
          }
        }
      }
      return {
        /** Current immutable state; stable identity until an action runs. */
        getSnapshot: () => state,
        /** Subscribe one React tree; returns its unsubscribe. */
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        actions: {
          /** Open the bar and take keyboard focus. */
          open: () => { emit({ open: true, focusRequest: state.focusRequest + 1 }) },
          /** Hide the bar and release its highlights. */
          close: () => { if (state.open) emit({ open: false, focusRequest: state.focusRequest }) },
          /** Focus an already open bar again, as pressing Ctrl+F twice does. */
          focus: () => { emit({ open: true, focusRequest: state.focusRequest + 1 }) },
        },
      }
    }

    /* ==== icons.js ==== */
    /**
     * Magnifier used by the input's leading slot.
     * @param props - rendered pixel size and optional class.
     * @returns the lens glyph.
     */
    function IconSearch({ size = 14, className }) {
      return h('svg', { className, width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 7, cy: 7, r: 4.5, stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'm10.4 10.4 3.3 3.3', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }))
    }

    /**
     * Chevron for the previous/next controls; pointing up means previous.
     * @param props - rendered size, optional class, and direction.
     * @returns the chevron glyph.
     */
    function IconChevron({ size = 14, className, up = false }) {
      return h('svg', {
        className, width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
        style: up ? { transform: 'rotate(180deg)' } : undefined,
      }, h('path', { d: 'm4 6 4 4 4-4', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    /**
     * Dismiss glyph for the close control.
     * @param props - rendered pixel size and optional class.
     * @returns the cross glyph.
     */
    function IconClose({ size = 14, className }) {
      return h('svg', { className, width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'm4.5 4.5 7 7M11.5 4.5l-7 7', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }))
    }

    /**
     * "Aa" case toggle mark.
     * @param props - rendered pixel size and optional class.
     * @returns the case glyph.
     */
    function IconMatchCase({ size = 14, className }) {
      return h('svg', { className, width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M1.5 12.5 5.2 3.5h1.6l3.7 9', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { d: 'M2.9 9.2h6.2', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
        h('path', { d: 'M10.6 12.5l2.2-5.4h.9l2.2 5.4', stroke: 'currentColor', strokeWidth: 1.1, strokeLinecap: 'round' }),
        h('path', { d: 'M11.5 10.6h3.5', stroke: 'currentColor', strokeWidth: 1.1, strokeLinecap: 'round' }))
    }

    /**
     * Whole-word toggle mark: "ab" between word boundaries.
     * @param props - rendered pixel size and optional class.
     * @returns the whole-word glyph.
     */
    function IconWholeWord({ size = 14, className }) {
      return h('svg', { className, width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M2 3.5v9M14 3.5v9', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }),
        h('path', {
          d: 'M5 11.5V7.2c0-1 .7-1.7 1.7-1.7s1.7.7 1.7 1.7v4.3M5 9.2h3.4M11.6 11.5V4',
          stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round',
        }),
        h('circle', { cx: 11.6, cy: 9.6, r: 1.6, stroke: 'currentColor', strokeWidth: 1.2 }))
    }

    /* ==== engine.js ==== */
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

    /* ==== find-bar.js ==== */
    /** Imperative seat the Ctrl+F and F3 commands reach through. */
    const findBarHandle = { current: null }

    /** Width of the bar in CSS pixels; placeBar keeps it inside the column. */
    const BAR_WIDTH = 600

    /** Debounce before a typed query runs. */
    const QUERY_DEBOUNCE_MS = 120

    /** Quiet period before a DOM change re-runs the query. */
    const MUTATION_DEBOUNCE_MS = 700

    /** Overlay-layer query; the layer bounds where the floating bar may sit. */
    const OVERLAY_LAYER = '[data-shell-overlay]'

    /** Render the bar, or nothing while it is closed. */
    function FindBar({ source, actions, t }) {
      const { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } = React
      const open = useSyncExternalStore(source.subscribe, () => source.getSnapshot().open)
      const focusRequest = useSyncExternalStore(source.subscribe, () => source.getSnapshot().focusRequest)

      const [query, setQuery] = useState('')
      const [settledQuery, setSettledQuery] = useState('')
      const [matchCase, setMatchCase] = useState(false)
      const [wholeWord, setWholeWord] = useState(false)
      const [matches, setMatches] = useState([])
      const [current, setCurrent] = useState(-1)
      const [expanded, setExpanded] = useState(0)
      const [placement, setPlacement] = useState(null)

      const inputRef = useRef(null)
      const barRef = useRef(null)
      const highlighterRef = useRef(null)
      const containerRef = useRef(null)
      const searchRef = useRef(null)
      const openedRef = useRef(new Set())
      const matchesRef = useRef([])
      const currentRef = useRef(-1)
      const optionsRef = useRef({ matchCase: false, wholeWord: false })
      const restoreFocusRef = useRef(null)
      const pendingRef = useRef(false)
      const runRef = useRef(() => {})
      const mutationTimerRef = useRef(null)
      const previousOpenRef = useRef(false)

      optionsRef.current = { matchCase, wholeWord }

      /** Resolve the scrollport and remember it for reconnects. */
      const container = useCallback(() => {
        const next = findConversationContainer()
        containerRef.current = next
        return next
      }, [])

      /** Re-run the settled query, restoring the reader's position when possible. */
      const run = useCallback(() => {
        const text = settledQuery
        searchRef.current?.abort()
        if (text === '') {
          highlighterRef.current?.clear()
          matchesRef.current = []
          currentRef.current = -1
          setMatches([])
          setCurrent(-1)
          setExpanded(0)
          return
        }
        const controller = new AbortController()
        searchRef.current = controller
        const previous = matchesRef.current[currentRef.current]
        const previousAt = currentRef.current
        void findInConversation(container(), text, optionsRef.current, controller.signal, openedRef.current).then(result => {
          if (controller.signal.aborted) return
          const restored = previous === undefined
            ? -1
            : result.matches.findIndex(match =>
              match.startNode === previous.startNode && match.startOffset === previous.startOffset)
          const next = restored >= 0
            ? restored
            : Math.max(0, Math.min(previousAt < 0 ? 0 : previousAt, result.matches.length - 1))
          matchesRef.current = result.matches
          currentRef.current = result.matches.length === 0 ? -1 : next
          setMatches(result.matches)
          setCurrent(currentRef.current)
          setExpanded(result.expanded)
          highlighterRef.current ??= createHighlighter()
          highlighterRef.current.paint(result.matches, currentRef.current)
          const scrollport = containerRef.current ?? container()
          const match = result.matches[currentRef.current]
          if (scrollport !== null && match !== undefined) void revealMatch(match, scrollport)
        })
      }, [settledQuery, container])
      runRef.current = run

      // Debounce typed input into one settled query.
      useEffect(() => {
        if (query === settledQuery) return
        const timer = setTimeout(() => { setSettledQuery(query) }, QUERY_DEBOUNCE_MS)
        return () => { clearTimeout(timer) }
      }, [query, settledQuery])

      // One search per settled query or option change.
      useEffect(() => {
        pendingRef.current = true
        runRef.current()
        const microtask = queueMicrotask(() => { pendingRef.current = false })
        return () => { void microtask }
      }, [settledQuery, matchCase, wholeWord])

      // Follow conversation growth while the bar is open, on a slow cadence: a
      // streaming answer mutates the DOM constantly, and rescanning it per token
      // batch is what made long sessions feel slow.
      useEffect(() => {
        if (!open || settledQuery === '') return undefined
        const scrollport = container()
        if (scrollport === null) return undefined
        const observer = new MutationObserver(() => {
          if (pendingRef.current || mutationTimerRef.current !== null) return
          mutationTimerRef.current = setTimeout(() => {
            mutationTimerRef.current = null
            runRef.current()
          }, MUTATION_DEBOUNCE_MS)
        })
        observer.observe(scrollport, { childList: true, characterData: true, subtree: true })
        return () => {
          observer.disconnect()
          if (mutationTimerRef.current !== null) {
            clearTimeout(mutationTimerRef.current)
            mutationTimerRef.current = null
          }
        }
      }, [open, settledQuery, container])

      // Keep the bar over the transcript as columns, the composer, and the window move.
      useLayoutEffect(() => {
        if (!open) return undefined
        const update = () => {
          const bar = barRef.current?.getBoundingClientRect()
          const width = bar !== undefined && bar.width > 0 ? bar.width : BAR_WIDTH
          const height = bar !== undefined && bar.height > 0 ? bar.height : 38
          setPlacement(placeBar(container() ?? containerRef.current, width, height))
        }
        update()
        const layer = document.querySelector(OVERLAY_LAYER)
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
        if (observer !== null) {
          if (layer !== null) observer.observe(layer)
          const scrollport = container()
          if (scrollport !== null) observer.observe(scrollport)
        }
        window.addEventListener('resize', update)
        const timer = setInterval(update, 1000)
        return () => {
          observer?.disconnect()
          window.removeEventListener('resize', update)
          clearInterval(timer)
        }
      }, [open, container])

      // Open and close lifecycle: seed from the selection, own focus, clean up.
      useLayoutEffect(() => {
        if (open && !previousOpenRef.current) {
          restoreFocusRef.current = document.activeElement
          openedRef.current.clear()
          const seeded = selectedConversationText()
          if (seeded !== '') {
            setQuery(seeded)
            setSettledQuery(seeded)
          }
          const input = inputRef.current
          if (input !== null) {
            input.focus({ preventScroll: true })
            input.select()
          }
          return
        }
        if (!open && previousOpenRef.current) {
          searchRef.current?.abort()
          highlighterRef.current?.clear()
          matchesRef.current = []
          currentRef.current = -1
          setMatches([])
          setCurrent(-1)
          setExpanded(0)
          const restore = restoreFocusRef.current
          restoreFocusRef.current = null
          if (restore instanceof HTMLElement && restore.isConnected) restore.focus({ preventScroll: true })
        }
      }, [open])

      useEffect(() => { previousOpenRef.current = open }, [open])

      // Ctrl+F while the bar is open refocuses and reselects the query.
      useEffect(() => {
        if (!open) return
        const input = inputRef.current
        if (input === null) return
        input.focus({ preventScroll: true })
        input.select()
      }, [open, focusRequest])

      /** Step to another match and bring it into view. */
      const step = useCallback(direction => {
        const list = matchesRef.current
        if (list.length === 0) return
        const next = (currentRef.current + direction + list.length) % list.length
        currentRef.current = next
        setCurrent(next)
        // Only the strong highlight moves; the full match set is untouched.
      highlighterRef.current?.setCurrent(list, next)
        const match = list[next]
        const scrollport = containerRef.current ?? findConversationContainer()
        if (match !== undefined && scrollport !== null) void revealMatch(match, scrollport)
      }, [])

      /** Close the bar and hand focus back. */
      const close = useCallback(() => { actions.close() }, [actions])

      // Publish the imperative seat while the bar is mounted.
      useLayoutEffect(() => {
        findBarHandle.current = {
          open: () => { actions.open() },
          close,
          step,
        }
        return () => { findBarHandle.current = null }
      }, [actions, close, step])

      useEffect(() => () => {
        searchRef.current?.abort()
        highlighterRef.current?.clear()
        if (mutationTimerRef.current !== null) clearTimeout(mutationTimerRef.current)
      }, [])

      /** Keyboard contract owned by the field. */
      const onKeyDown = useCallback(event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close()
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          event.stopPropagation()
          if (matchesRef.current.length === 0) {
            runRef.current()
            return
          }
          step(event.shiftKey ? -1 : 1)
          return
        }
        if (event.key === 'F3') {
          event.preventDefault()
          event.stopPropagation()
          step(event.shiftKey ? -1 : 1)
        }
      }, [close, step])

      /** Restore the current emphasis when the field regains focus. */
      const onFieldFocus = useCallback(() => {
        highlighterRef.current?.paint(matchesRef.current, currentRef.current)
      }, [])

      /** Keep Tab inside the bar, as the host's own floating rows do. */
      const onBarKeyDown = useCallback(event => {
        if (event.key !== 'Tab' || barRef.current === null) return
        const focusable = [...barRef.current.querySelectorAll('input, button')]
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }, [])

      // Closed means GONE: the entry stays mounted so the store subscription and
      // imperative handle survive, but it must render no bar at all.
      if (!open) return null

      const total = matches.length
      const position = current >= 0 && total > 0 ? current + 1 : 0
      const hasQuery = settledQuery !== ''
      const counter = !hasQuery ? '\u00a0' : total === 0 ? t('noResults') : t('count', { current: position, total })
      const style = placement === null
        ? { top: 16, right: 16, width: BAR_WIDTH, visibility: 'hidden' }
        : { left: placement.left, top: placement.top, width: placement.width }
      // Narrow bars shed padding and button size so the input keeps its room.
      const compact = placement !== null && placement.width < 480

      const stepButton = (label, up, direction) => h('button', {
        type: 'button',
        className: 'dsh-find-button',
        'aria-label': label,
        title: label,
        disabled: total === 0,
        onClick: () => { step(direction) },
      }, h(IconChevron, { size: 14, up }))

      const toggleButton = (label, pressed, onClick, Icon) => h('button', {
        type: 'button',
        className: 'dsh-find-button',
        'aria-label': label,
        'aria-pressed': pressed,
        title: label,
        onClick,
      }, h(Icon, { size: 14 }))

      return h('div', {
        'data-dsh-find-ui': '',
        'data-compact': compact ? '' : undefined,
        ref: barRef,
        role: 'search',
        'aria-label': t('label'),
        className: 'dsh-find-bar',
        style,
        onKeyDown: onBarKeyDown,
      },
        h('span', { className: 'dsh-find-leading', 'aria-hidden': true }, h(IconSearch, { size: 14 })),
        h('input', {
          ref: inputRef,
          className: 'dsh-find-input',
          type: 'text',
          spellCheck: false,
          autoComplete: 'off',
          autoCorrect: 'off',
          autoCapitalize: 'off',
          'aria-label': t('label'),
          'aria-describedby': 'dsh-find-status',
          placeholder: t('placeholder'),
          value: query,
          onChange: event => { setQuery(event.target.value) },
          onKeyDown,
          onFocus: onFieldFocus,
        }),
        h('span', {
          id: 'dsh-find-status',
          className: 'dsh-find-count',
          'data-empty': hasQuery && total === 0 ? '' : undefined,
          role: 'status',
          'aria-live': 'polite',
          title: t('expandHint'),
        },
          counter,
          expanded > 0
            ? h('span', {
              className: 'dsh-find-expanded',
              title: t('expanded', { count: expanded }),
              'aria-hidden': true,
            }, `+${expanded}`)
            : null),
        h('div', { className: 'dsh-find-actions' },
          toggleButton(t('matchCase'), matchCase, () => { setMatchCase(value => !value) }, IconMatchCase),
          toggleButton(t('wholeWord'), wholeWord, () => { setWholeWord(value => !value) }, IconWholeWord),
          h('span', { className: 'dsh-find-divider', 'aria-hidden': true }),
          stepButton(t('previous'), true, -1),
          stepButton(t('next'), false, 1),
          h('span', { className: 'dsh-find-divider', 'aria-hidden': true }),
          h('button', {
            type: 'button',
            className: 'dsh-find-button',
            'aria-label': t('close'),
            title: t('close'),
            onClick: close,
          }, h(IconClose, { size: 14 }))))
    }

    /**
     * Inline entry point: the magnifier that follows the view tabs, right after
     * 「对话 / 轨迹 / 统计 / …」. It floats in the shell overlay because the tab row
     * has no plugin seat, and tracks that row's live right edge. Clicking it opens
     * the find bar (or refocuses an open one); Ctrl+F still works from anywhere.
     */
    function FindIconButton({ source, actions, t }) {
      const open = React.useSyncExternalStore(source.subscribe, () => source.getSnapshot().open)
      const [placement, setPlacement] = React.useState(null)
      React.useLayoutEffect(() => {
        const update = () => { setPlacement(placeIcon()) }
        update()
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
        const layer = document.querySelector('[data-shell-overlay]')
        if (observer !== null && layer !== null) observer.observe(layer)
        window.addEventListener('resize', update)
        const timer = setInterval(update, 1000)
        return () => {
          observer?.disconnect()
          window.removeEventListener('resize', update)
          clearInterval(timer)
          // Give the borrowed More-launcher margin back when the entry unmounts.
          releaseIconSeat()
        }
      }, [])
      if (placement === null || !placement.visible) return null
      return h('button', {
        type: 'button',
        className: 'dsh-find-icon-button',
        'data-active': open ? '' : undefined,
        'aria-label': t('title'),
        'aria-pressed': open,
        'aria-keyshortcuts': 'Control+F',
        title: `${t('title')} (Ctrl+F)`,
        style: { position: 'fixed', left: placement.left, top: placement.top, zIndex: 23 },
        onClick: () => {
          // An open bar takes focus back instead of stacking a second one.
          if (open) actions.focus()
          else actions.open()
        },
      }, h(IconSearch, { size: 14 }))
    }

    /** Scoped styles; every color is a host theme token. */
    const FIND_BAR_STYLES = `
  .dsh-find-bar {
    position: fixed;
    z-index: 24;
    display: flex;
    align-items: center;
    gap: 4px;
    box-sizing: border-box;
    height: 38px;
    padding: 0 6px 0 10px;
    font-family: var(--dsw-font-family, inherit);
    font-size: 13px;
    line-height: 18px;
    color: var(--dsw-alias-label-primary);
    background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-2));
    border: 0.5px solid var(--dsw-alias-border-l2);
    border-radius: var(--dsw-radius-lg, 10px);
    box-shadow: 0 8px 24px var(--dsw-alias-bg-mask-2, rgb(0 0 0 / 18%)), 0 1px 3px var(--dsw-alias-bg-mask-1, rgb(0 0 0 / 10%));
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
  }
  .dsh-find-leading { display: inline-flex; flex: none; color: var(--dsw-alias-label-tertiary); }
  .dsh-find-input {
    flex: 1 1 auto;
    min-width: 0;
    height: 26px;
    padding: 0 2px;
    border: none;
    outline: none;
    background: transparent;
    font: inherit;
    color: var(--dsw-alias-label-primary);
  }
  .dsh-find-input::placeholder { color: var(--dsw-alias-label-tertiary); }
  .dsh-find-count {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 48px;
    max-width: 120px;
    overflow: hidden;
    padding: 0 2px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--dsw-alias-label-tertiary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dsh-find-count[data-empty] { color: var(--dsw-alias-state-warn-label, var(--dsw-alias-state-warn-primary)); }
  .dsh-find-expanded {
    padding: 0 4px;
    border-radius: 999px;
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-secondary);
    font-size: 11px;
  }
  .dsh-find-actions { display: inline-flex; flex: none; align-items: center; gap: 1px; }
  .dsh-find-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: var(--dsw-radius-md, 6px);
    background: transparent;
    color: var(--dsw-alias-label-secondary);
    cursor: pointer;
  }
  .dsh-find-button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
  .dsh-find-button:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active); }
  .dsh-find-button[aria-pressed="true"] {
    background: var(--dsw-alias-interactive-bg-active);
    color: var(--dsw-alias-label-primary);
    box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l3);
  }
  .dsh-find-button:disabled { opacity: 0.4; cursor: default; }
  .dsh-find-button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: -1px; }
  .dsh-find-divider { width: 1px; height: 16px; margin: 0 3px; background: var(--dsw-alias-border-l3); }
  /* Narrow column (dragged-in right sidebar): keep the input readable. */
  .dsh-find-bar[data-compact] { gap: 2px; padding: 0 4px 0 8px; }
  .dsh-find-bar[data-compact] .dsh-find-count { min-width: 36px; max-width: 60px; font-size: 11px; }
  .dsh-find-bar[data-compact] .dsh-find-button { width: 24px; height: 24px; }
  .dsh-find-bar[data-compact] .dsh-find-divider { margin: 0 1px; }
  .dsh-find-bar[data-compact] .dsh-find-input { min-width: 72px; }
  `

    /** Highlight pseudo-element colors; the global registry lives on the document. */
    const HIGHLIGHT_STYLES = `
  ::highlight(dsh-find-all) {
    background-color: rgba(255, 196, 61, 0.5);
  }
  ::highlight(dsh-find-current) {
    background-color: rgba(59, 130, 246, 0.78);
    color: #ffffff;
  }
  `

    /** Header entry button, sized and colored like the header's own icon buttons. */
    const HEADER_BUTTON_STYLES = `
  .dsh-find-icon-button {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: var(--dsw-radius-md, 6px);
    background: transparent;
    color: var(--dsw-alias-label-secondary);
    cursor: pointer;
  }
  .dsh-find-icon-button:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
  .dsh-find-icon-button:active { background: var(--dsw-alias-interactive-bg-active); }
  .dsh-find-icon-button[data-active] {
    background: var(--dsw-alias-interactive-bg-active);
    color: var(--dsw-alias-label-primary);
    box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l3);
  }
  .dsh-find-icon-button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: -1px; }
  `

    /** Install the plugin's one stylesheet; a second install is a no-op. */
    function installPluginStyles() {
      if (document.querySelector('style[data-dsh-find]') !== null) return
      const style = document.createElement('style')
      style.setAttribute('data-dsh-find', '')
      style.textContent = `${FIND_BAR_STYLES}\n${HEADER_BUTTON_STYLES}\n${HIGHLIGHT_STYLES}`
      document.head.append(style)
    }

    /* ==== index.js ==== */
    /** Dictionary namespace for the bar's copy. */
    const NAMESPACE = 'dsh-find'

    /** Localized copy; both baseline locales carry the same keys. */
    const en = {
      title: 'Find in conversation',
      placeholder: 'Find',
      label: 'Find in conversation',
      previous: 'Previous match (Shift+Enter)',
      next: 'Next match (Enter)',
      close: 'Close (Esc)',
      matchCase: 'Match case',
      wholeWord: 'Match whole word',
      noResults: 'No results',
      count: '{current} of {total}',
      expanded: 'Opened {count} collapsed block(s) while searching',
      expandHint: 'Collapsed blocks are opened while searching so their text is included',
      highlightUnavailable: 'This browser cannot paint match highlights',
    }

    const zh = {
      title: '会话内查找',
      placeholder: '查找',
      label: '在会话中查找',
      previous: '上一个匹配 (Shift+Enter)',
      next: '下一个匹配 (Enter)',
      close: '关闭 (Esc)',
      matchCase: '区分大小写',
      wholeWord: '全字匹配',
      noResults: '无结果',
      count: '{current} / {total}',
      expanded: '已展开 {count} 个含匹配的折叠区块',
      expandHint: '含匹配的折叠区块会自动展开',
      highlightUnavailable: '当前浏览器无法绘制匹配高亮',
    }

    /** Namespace copy contributed to the client locale runtime. */
    const dictionaries = { en, zh }

    /** One bar per window, mounted for the lifetime of the client tree. */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NAMESPACE, dictionaries), 'dsh-find: dictionaries')
      const t = ctx.locale.bind(NAMESPACE)
      const store = createFindStore()

      ctx.inject(['shortcuts', 'slots'], (scope) => {
        scope.effect(() => {
          const dispose = scope.shortcuts.register({
            id: 'find.open',
            label: () => t('title'),
            aliases: ['find', 'search', '查找', '搜索'],
            defaults: {
              'desktop:macos': { code: 'KeyF', modifiers: ['primary'] },
              'desktop:windows': { code: 'KeyF', modifiers: ['primary'] },
              'desktop:linux': { code: 'KeyF', modifiers: ['primary'] },
            },
            regions: ['page', 'editable'],
            modals: [],
            resolve: ({ modal, region }) => {
              if (modal !== null) return { status: 'pass' }
              if (region === 'terminal') return { status: 'pass' }
              return {
                status: 'handled',
                run: () => {
                  if (findBarHandle.current !== null) findBarHandle.current.open()
                  else store.actions.open()
                },
              }
            },
          })
          return () => { dispose() }
        }, 'dsh-find: Ctrl+F command')

        // F3 repeats the walk without moving the caret out of the field.
        scope.effect(() => scope.shortcuts.registerFixed({
          id: 'find.repeat',
          label: () => t('next'),
          keys: ['F3'],
          bindings: [{ code: 'F3', modifiers: [] }],
          group: 'application',
        }), 'dsh-find: F3 reference')

        scope.effect(() => {
          const onKeyDown = (event) => {
            if (event.key !== 'F3' || event.ctrlKey || event.altKey || event.metaKey) return
            if (hasVisibleDialog()) return
            const target = event.target
            if (target instanceof Element
              && (target.closest('[data-dsh-find-ui]') !== null || target.closest('.xterm') !== null)) return
            if (findBarHandle.current === null) return
            event.preventDefault()
            event.stopPropagation()
            findBarHandle.current.step(event.shiftKey ? -1 : 1)
          }
          window.addEventListener('keydown', onKeyDown, true)
          return () => { window.removeEventListener('keydown', onKeyDown, true) }
        }, 'dsh-find: F3 repeat')

        // Esc closes the bar from anywhere: after clicking into the transcript
        // the field no longer has focus, and the bar must still dismiss like a
        // native find widget. Only a VISIBLE modal dialog keeps its own Esc.
        // Both document and window are bound, capture first, so the bar wins over
        // the conversation's own Escape handling.
        scope.effect(() => {
          const onKeyDown = (event) => {
            if (event.key !== 'Escape' || !store.getSnapshot().open) return
            if (hasVisibleDialog()) return
            event.preventDefault()
            event.stopPropagation()
            store.actions.close()
          }
          document.addEventListener('keydown', onKeyDown, true)
          window.addEventListener('keydown', onKeyDown, true)
          return () => {
            document.removeEventListener('keydown', onKeyDown, true)
            window.removeEventListener('keydown', onKeyDown, true)
          }
        }, 'dsh-find: Escape closes')

        scope.effect(() => {
          installPluginStyles()
          return () => {
            document.querySelector('style[data-dsh-find]')?.remove()
          }
        }, 'dsh-find: plugin styles')

        // The magnifier follows the view tabs (after the More launcher); Ctrl+F
        // stays the keyboard path.
        const disposeIcon = scope.slots.inject('shell.overlay', () => scope.slots.register({
          name: 'shell.overlay',
          id: 'dsh-find.icon',
          order: 39,
          locale: NAMESPACE,
          inject: () => ({ source: store, actions: store.actions, t }),
        }, FindIconButton))

        const dispose = scope.slots.inject('shell.overlay', () => scope.slots.register({
          name: 'shell.overlay',
          id: 'dsh-find.bar',
          order: 40,
          locale: NAMESPACE,
          inject: () => ({ source: store, actions: store.actions, t }),
        }, FindBar))
        return () => {
          disposeIcon()
          dispose()
        }
      })
    }

    return { inject: ['locale'], apply, dictionaries }
  }
})
