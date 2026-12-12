# dsh-find

VS Code-style find in the current conversation, for the DSH Web GUI and the DSH
Desktop window.

[中文](README.md)

## Use it

The search icon sits **inside the view tab row, right after 「统计」 and before the
More launcher**: that row has no plugin seat, so the icon floats in the shell
overlay and borrows the launcher's left margin to make room. Click it to open
the find bar; the bar opens after the row's last control, so the search box
reads as the row's next item. When the row is missing or too narrow, the bar
drops to the transcript's top right instead. `Ctrl+F` opens the same bar from
anywhere, and `Esc` closes it from anywhere (a visible modal keeps its own Esc;
hidden dialog roots do not block it).

| Action | Keys |
| --- | --- |
| Open the find bar | `Ctrl+F` (`Cmd+F` on macOS) or the header magnifier |
| Next match | `Enter` |
| Previous match | `Shift+Enter` |
| Repeat next / previous | `F3` / `Shift+F3` |
| Close | `Esc` from anywhere, or the bar's × button |
| Toggle case sensitivity | `Aa` button |
| Toggle whole word | `ab` button |

The find bar floats over the conversation. Every rendered match is highlighted,
the current match gets the strong highlight, and the bar shows `3 of 17`. A
selection in the conversation seeds the query when the bar opens, and closing the
bar returns the caret to where it was.

Matching runs case-insensitively by default and works across inline markup, so a
sentence split by `**bold**` or a link stays searchable as one phrase. A query
does not match across two rendered blocks (two paragraphs, two list items, a
message and its footer).

## Collapsed blocks

Folded rows are searched only when the visible transcript has no hit: opening
folded thinking rows, process groups, and tool bodies re-renders large parts of
the conversation, so the visible pass runs first and the expand pass is a
last resort. It opens at most 24 rows per search session and rescans once. A
`+n` badge next to the match count reports how many rows that search opened.

That also means a query that exists both in the visible text and inside a folded
row only highlights the visible hits; scroll to the folded row and open it to
search its text.

## Performance

- A scan walks visible text only, without the selector engine, and stops at
  400 000 characters.
- Painted matches are capped at 2 000, and each match's DOM range is created
  once and cached, so Enter/Shift+Enter only moves the strong highlight.
- While the answer streams, the bar rescans on a 700 ms debounce instead of on
  every mutation batch.
- The headless suite scans 2 500 paragraphs (~145 000 characters) in a few
  milliseconds and fails if it exceeds 400 ms.

The search covers the conversation transcript only. The composer, sidebars,
file previews, and terminal panels are not searched.

## Limits

- Match highlighting uses the CSS Custom Highlight API (Chromium 105+). Builds
  without it still count and jump between matches, but paint no marks.
- The bar follows the rendered transcript. Very long sessions render lazily, so
  matches far outside the rendered window appear after scrolling; the bar
  re-runs the query as the conversation grows.
- `Ctrl+F` is registered as an application command. If the platform reports it
  as taken, resolve the conflict in **Settings → General → Keyboard shortcuts**.
- Dragging the right sidebar narrows the centre column: the bar then leaves the
  tab row for the transcript's top right, uses the full column width, and
  switches to a compact layout (smaller controls and counter) so the input stays
  readable.

## Development

`client/flat.js` is the single source of truth: the DSH client module table
resolves `require` by package id, not by file path, so the whole plugin is one
factory and only asks the shell's seed table for React.

```
client/flat.js               source (one factory, sections marked ==== name ====)
client.js                   generated: __ModuleLoader__.load wrapper
tests/fixtures/engine.js     generated: the engine section, for unit tests
tests/engine.test.mjs        DOM-engine checks over a small shim
tests/wiring.test.mjs        loads client.js, mounts the plugin, drives Ctrl+F
tests/parity.test.mjs        generated artifacts match their source
scripts/build.mjs            writes client.js
scripts/extract-fixtures.mjs writes tests/fixtures/engine.js
scripts/validate.mjs         manifest, locale, icon, and bundle checks
```

```sh
npm run build   # after editing client/flat.js
npm run check   # generated artifacts current + 23 tests + bundle validation
```
