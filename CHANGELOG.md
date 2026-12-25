# Changelog

## 0.39.0

- New: the breadcrumb picker, the table of contents over a narrow view and its
  branches open softly in 250 ms and close in 167 ms (#293). They can be used from
  the first frame, and a fast open-close-open does not jump. Scrolling, sorting and
  folding a section stay instant; arrows no longer turn just because of scrolling.
- With "reduce motion" in the system or in VS Code everything is there at once, now also a jump
  to a heading.
- Fixed: the table of contents over a narrow view covered the upper edge of its
  button; it now stands above it, in line with it.
- Development: `pnpm run test:ui` measures this in a real Chromium.

## 0.38.0

- Requires VS Code 1.150 or later (was 1.100).
- Updated the bundled renderer: markdown-it 15.2 and shiki 4.8. Directly below a
  link reference definition, an indented line or a list that does not start at 1
  is now a paragraph, as CommonMark has it.
- Development: Node.js 26.15.1, pnpm 12.30.1 and every package at its newest
  version; the build runs without hints and warnings, and fails when a bundle
  would inline a package that is not listed in `tsdown.config.ts`.

## 0.37.0

- After a VS Code restart the preview panel shows its last content at its last
  scroll position at once, before the document is rendered again; when nothing
  changed meanwhile, it is not rendered again at all (#92).
- The first render comes sooner after the extension starts (about 40 % less time
  to the first render in the activation benchmark): the syntax highlighter now
  loads in the background right after activation instead of with the extension,
  and code blocks are highlighted as soon as it is ready.
- A smaller preview: the webview ships as one minified script and one stylesheet,
  about a third of its former compressed size (42 kB), and its script is ready
  sooner after the panel opens (load benchmark).
- Development: the code base is TypeScript 7 (#2), checked by `tsc -b` in the gate;
  the webview is split into modules under `src/webview/` with a typed message
  protocol, and a size gate fails the build when a bundle outgrows its limit.

## 0.36.0

- Markdown tables are now comfortable to edit in the editor (#86). Enter adds
  a row (above, below, or under the header), completes a typed header with its
  delimiter row, and ends the table in an empty last row; Tab / Shift+Tab jump
  from cell to cell and select the content; Up / Down stay in the column;
  Shift+Enter puts a `<br>` into a cell. The table is aligned in the same undo
  step, and only what changed is rewritten.
- The editor now sees exactly the table the preview renders - it reads the
  preview's own parse: `\|` stays in its cell (Distribute / Consolidate used to
  split it and drop the escape), tables without border pipes, in list items and
  in blockquotes are recognized, nothing in code or HTML blocks is touched, and
  CJK and emoji align by their display width. Distribute / Consolidate align
  every table a selection touches.
- Sort a table by a column from the editor or with the new sort button on a
  header cell in the preview - the source file is sorted, one undo step.
- Insert, delete and move table columns (Alt+M); paste tab- or
  comma-separated data as a Markdown table; a warning for cells beyond the
  header width with a quick fix; a code action to right-align number columns;
  checkbox columns continue in new rows.
- 15 new settings under `markdownWorkbench.tables.*` switch each part on or
  off.

## 0.35.2

- Fixed: undoing or redoing a changed list number renumbered the list again,
  which dropped every step still to be redone; a file whose list numbers changed
  on disk was renumbered while it was loaded and stood there as unsaved; a
  switch between LF and CRLF renumbered it, too. Only a number you type yourself
  moves the numbers below it now.
- Fixed: changing a number at the start of a line renumbered the lines below it
  in every kind of file, e.g. in a script, a log or YAML. It is Markdown only now.
- Fixed: numbered lines inside a fenced code block, an HTML block or front matter
  were renumbered like a list, by a changed number and by Enter, Tab and
  Shift+Tab. Their numbers stay as they are now.
- Fixed: a click on a table checkbox changed another place of the row when an
  earlier `[ ]` or `[x]` there was no checkbox, e.g. a link named `x`, an escaped
  bracket or an HTML attribute.
- Fixed: a click on a task in a block quote (`> - [ ] a`) or behind three list
  markers (`- - - [ ] a`) did nothing. Where a click could not work - code
  (`` - `[ ]` ``), a missing space after the box, a box on the line below the
  marker - the preview shows the text instead of a dead checkbox.
- Fixed: a click in the preview while an edit elsewhere had just added or removed
  lines ticked a neighbouring task. Such a click is dropped now, and a selection
  of several tasks ends once they stand on other lines.
- Fixed: a heading named like a part of the preview was invisible or misshapen,
  e.g. `# TOC`, `# Minimap` or `# Breadcrumb`.
- Fixed: HTML in a document could end its preview - a `<meta http-equiv="refresh">`,
  a submitted form or a click on an image map left an error page, an element named
  like a browser function (`<img name="createElement">`) stopped every update.
- Fixed: very long input failed with an error - the preview of a custom-marker
  list of some ten thousand items, "Apply Candidate" for a placeholder and
  Shift+Tab for a selection of more than a hundred thousand lines. Tab and
  Shift+Tab no longer take seconds on a selection of that size.
- Fixed: bold, italic and code failed with "Overlapping ranges are not allowed!"
  when two cursors were in the same word.

## 0.35.1

- Fixed: a Git diff showed two swap buttons after the first swap; "Swap Diff
  Sides" now shows its button only where VS Code shows none of its own.
- Fixed: after "Swap Diff Sides" one tab of the two sides is left - a Git change
  reopened from Source Control after a swap no longer stays as a second tab.
- Fixed: a save of a clipboard page that ran longer than 3 s could let its save
  actions (e.g. a slow formatter) reach the real file.
- Development: the integration run stops with a clear message when VS Code would
  lie under a Windows path of 260 characters or more, and a failed cleanup no
  longer hides the error of the run.

## 0.35.0

- New: **clipboard diff** (#82). "Compare with Clipboard" opens VS Code's own diff
  editor with your text left (the baseline: the selection, the section the
  clipboard replaces, or the whole file) and the clipboard right (the candidate),
  editable. "Apply Candidate" writes it back in one undo step and asks first if
  the range changed meanwhile; "Swap Diff Sides" swaps any text diff and says so
  when VS Code cannot. The tab names the roles (`notes.md ↔ notes (Candidate).md`)
  in both orientations. On top: a picker of earlier clipboards of the session, a
  switch that aligns the candidate to the file's Markdown style, unwrapping of AI
  answers (outer fence, chat lines), a guard that fills "… rest unchanged …"
  placeholders from the file instead of deleting it, and a Markdown check for
  unchecked tasks, lost definitions, front matter and broken `#anchor` links.
- The clipboard text never reaches the disk: the candidate lives in memory, and
  every change is saved there at once so VS Code keeps no backup of it - checked
  by an integration test in a real VS Code (minimum and current version).
- Development: integration tests in a real VS Code (`build.ps1 -Task Integration`,
  part of the full gate); unit tests may live in subfolders of `tests/`.

## 0.34.0

- Updated the bundled renderer: markdown-it 15 and shiki 4.4.3. markdown-it 15
  no longer links bare addresses like `www.example.com` by default; the preview
  keeps linking them as before.
- Builds now run on Node.js 26 and pnpm (was npm), with tsdown 0.23 and vsce 4.
  CI reports as `build-test (ubuntu-latest)`.
- Requires VS Code 1.100 or later (was 1.85): the bundled renderer needs
  Node.js 20.19, which VS Code ships from 1.100 on.
- The vsix no longer ships repository tooling (agent rules, skills, build
  scripts); only the extension, its media and the Marketplace docs.

## 0.33.0

- Folding and unfolding a section in the preview is now several times faster on a
  large document (#44). The stutter that followed a toggle came from three places:
  the minimap rebuilt its scaled copy of the whole document per toggle (a second
  full layout and paint), the toggle asked the browser for `offsetParent` right
  after hiding the blocks - forcing a synchronous document layout inside the click
  handler - and the resize observer then re-measured every cached position a second
  time. The minimap copy is now updated in place, the fold state is derived without
  reading layout, only the blocks that actually changed are touched, and the
  re-measure runs once. Measured on a 3600-block document, the blocking pass after
  a toggle drops from ~114 ms to ~31 ms (~64 ms to ~18 ms on 1800 blocks, ~127 ms
  to ~28 ms with 200 tables); scrolling is unaffected. A folded-away block also no
  longer corrupts the scroll-sync map in the window right after a toggle.
  The re-measure now reads before it writes and updates the minimap in idle time, so
  a toggle no longer stalls two frames on the minimap's copy of the document: on a
  1800-block document folding is jank-free (no frame over budget), and on a
  3600-block one all that remains over budget is the minimap copy itself. Scrolling
  immediately after a toggle also reports the right source line again - it used to
  report a position computed from the pre-fold layout for a moment, which made the
  source editor jump to the wrong place.
- Clicking a TOC entry, a breadcrumb segment, a sticky-scroll row or an
  in-document `[..](#heading)` link now highlights the heading you clicked, not
  the one just before it (#44), at any heading depth and from any scroll position.
  A VS Code webview performs the browser's native `#id` fragment jump on an in-page
  link and `preventDefault` does not stop it, so that jump - not the extension's
  navigation - lands the final scroll position, using the heading's CSS
  `scroll-margin-top`. Each heading now carries its own `scroll-margin-top`
  (breadcrumb height plus its own chain depth in sticky rows), and the scroll-spy's
  activation line uses that same per-heading value, so the heading a jump lands is
  exactly the one marked active - no longer the previous one when the jump comes
  from the top of the document (where the old single global activation line lagged
  behind). Both values are computed once per render, never on scroll.
- Clicking a preview control (breadcrumb segment, sibling-picker option, TOC
  entry or twistie, sticky-scroll row) no longer nudges the page or shifts the
  active heading (#44). A mouse click used to focus the clicked element, and the
  browser/webview scrolls a newly focused element into view - so every click on a
  link, a checkbox, or a navigation control jumped the page (the target sliding up
  under the fixed top bars), and for a TOC twistie it also shifted the active
  heading. One delegated `mousedown` handler now suppresses the click focus on
  every focusable element (links, checkboxes, controls); keyboard focus still shows
  its ring, links still navigate, checkboxes still toggle, and text selection on
  plain content is untouched.
- Clicking anything focusable in the preview - a content link, a task checkbox or
  table cell, a navigation control - no longer leaves the orange focus ring
  (`--vscode-focusBorder`) around it (#44). One global rule drops the focus outline
  for pointer clicks while keeping it for keyboard `:focus-visible`, so keyboard
  navigation stays fully visible and accessible.
- Dependency refresh: closed all 6 `npm audit` high findings (0 remaining),
  including the one runtime advisory `linkify-it` (quadratic `mailto:` DoS in the
  markdown-it linkifier, 5.0.1 -> 5.0.2 via `markdown-it` 14.2 -> 14.3); the
  other five are dev-toolchain transitives via `@vscode/vsce`
  (`brace-expansion`, `fast-uri`, `form-data`, `js-yaml`, `undici`). `shiki`
  4.2 -> 4.3.1 and `c8` 11 -> 12 (major, coverage gate unchanged); `tsdown`
  stays 0.22.2 (0.22.13 trips an npm arborist peer-resolution bug in the pinned
  toolchain, and it has no advisory, so the bump is deferred).
- Breadcrumb bar and sticky-scroll stack in the preview, building on the
  scroll-spy from 0.32.0 (#33). Two fixed bars pinned to the top of the content
  region, both consumers of the same scroll-spy (no scroll-spy change). The
  **breadcrumb** is a single-line trail of the active heading's chain
  (H1 > H2 > H3); each segment scrolls to its heading (smooth) and opens a picker
  of the sibling headings at that level under the same parent (selection
  navigates, Escape or an outside click closes it). The **sticky-scroll stack**
  sits directly below the breadcrumb and pins the active heading's chain as
  stacked heading rows while scrolling, like the editor's sticky scroll; a click
  on a pinned row scrolls to that heading. Above the first heading the breadcrumb
  is empty and the stack is hidden. Two independent toggles,
  `markdownWorkbench.breadcrumb.enabled` and
  `markdownWorkbench.stickyScroll.enabled` (both default `true`). The bars fill
  the content region only, clearing the minimap and the TOC rail, and the
  headings' `--toc-scroll-margin` is raised to the bars' combined height so
  anchor jumps land below them rather than behind. The controls stay out of the
  tab order (`tabindex="-1"`), consistent with the other preview controls. The
  scroll-spy's activation line is shifted by the same bar height, so the heading
  marked active after a jump is the one that lands below the bars (not the one
  above). The scroll path is kept cheap: the bars rebuild only when the heading
  chain actually changes and then incrementally, heights are measured only on a
  row-count change (no per-frame forced layout), the scroll-margin variable is
  written only when it changes, and the TOC highlight updates as an O(path) delta
  instead of sweeping every entry.
- Scroll-sync path made cheaper for large files (#44): the webview coalesces its
  scroll messages to ~30Hz with a delta gate (plus a trailing post for the rest
  position), and the host skips a `revealRange` / `scrollTo` when the line barely
  moved - so the source editor no longer lags under ~60Hz two-way messaging. The
  scroll-spy's per-heading IntersectionObserver was removed as redundant (the
  scroll rAF already drives the active-heading update every frame).
- Source-line lookup no longer forces a layout per line on every scroll frame
  (#44). `sourceLineAtTop` used to call `getBoundingClientRect` on every
  `[data-line]` element each frame (O(n) forced reflow on a large document); the
  element tops are now cached (they only change on render/reflow) and
  binary-searched, so a scroll frame reads at most one rect. The emulated
  wide-table sticky header also skips its per-frame `.table-wrap` query when no
  table is horizontally scrolling.
- Expand/collapse chevrons in the TOC rail (#48). Entries with children get a
  twistie (a pure CSS `::before`, no extra nodes); a click on it toggles the
  section, a click on the label still navigates. The manual state is sticky - what
  you open stays open, what you close stays closed, even as the scroll-spy moves
  the active section - until a re-render starts a fresh tree.
- Breadcrumb layout fixes (#44 review 8). Every segment is now the same
  fixed-height flex box, so a highlighted or long-label segment no longer renders
  a different height than a plain one; and the hover/active highlight is a pill on
  the segment's inner label span rather than the whole segment box, so the `>`
  separator sits between segments instead of inside a segment's highlight.
- The sticky-scroll stack no longer stutters on large documents (#44 review 6,
  rebuilt). The bar heights are fixed in the stylesheet (breadcrumb 28px, sticky
  row 22px) and mirrored as JS constants, so the stack height is computed
  (`rows x rowHeight`) instead of measured - there is no `getBoundingClientRect`
  in the scroll path - and `--toc-scroll-margin` is a constant published once
  rather than rewritten per depth change (which had invalidated every heading's
  scroll-margin, the document-wide recalc behind the freeze). The stack is capped
  at 5 rows.
- The sticky table header docks flush under the sticky-scroll stack, with no gap
  and no stutter (#44). It sits directly below the stack's last row wherever you
  scroll - following the current chain depth, so a shallow section docks under its
  shorter stack instead of under the document's deepest section. The docking offset
  is an inherited custom property (`--sticky-head-top`); writing it on the document
  root re-resolved inheritance for the whole page on every stack-depth change (a
  measured 10x style-recalc blow-up on a large document), so it is written on the
  table headers themselves - the only elements that consume it - and only when the
  depth actually changes, never per scroll frame. Measured over a full-document
  drag with the headless-Chromium trace in `bench/`, style-recalc is at parity with
  the stack disabled.
- Wide tables (wider than the content, scrolling horizontally in their own
  wrapper) now dock their emulated sticky header correctly and without a freeze
  (#44). Three fixes: the native `th` sticky is switched off inside a scrolling
  wrapper so it no longer stacks on top of the emulated header and docks it a stack
  height too low; the header position is computed from table geometry cached on
  render/resize instead of a `getBoundingClientRect` on every scroll frame (that
  forced a synchronous layout - the freeze on table-heavy documents); and that
  cached geometry is re-measured after the breadcrumb padding is applied, so the
  header docks exactly at the stack bottom instead of a dozen pixels low.
- The sticky-scroll stack no longer stutters when dragging the scrollbar over a
  whole large document (#44). The fixed sticky bar carried a soft `box-shadow`
  whose full-width blur repainted every frame its rows changed during a drag; a
  CDP paint trace over a full-document drag put paint/raster above the
  stack-disabled baseline because of it. The bar already had a 1px border to
  separate it from the content, so the shadow was removed - a crisp border, like
  VS Code's own sticky scroll - which brings paint and raster back to parity with
  the stack disabled.
- Preview panels are restored after a VS Code restart (#47). A
  `WebviewPanelSerializer` for the preview viewType reopens the document (the
  webview persists its URI via `setState`, carried on the `config` message) and
  re-wires the panel through the same path as a fresh open, so a split preview
  group is no longer restored empty. The custom-editor mode already restored
  itself. A vanished document, missing state or a duplicate restore closes the
  empty panel cleanly instead of leaving a dead tab.
- The preview now updates its rendered content incrementally instead of replacing
  it wholesale (#44). Each update morphs the existing DOM (via a vendored morphdom)
  so a content edit patches only what changed - scroll position and text selection
  survive - and an update that produced identical HTML is skipped entirely, keeping
  the built view (and its fold state) on a tab switch. Navigating (TOC, breadcrumb,
  sticky row) to a heading inside a folded section now lands on the collapsed
  section header instead of scrolling to the hidden heading (which walked the view
  upward on every click).

## 0.32.0

- Table-of-contents navigation in the preview, building on the heading anchors
  from 0.31.0 (#32). A scroll-spy (IntersectionObserver plus geometry) tracks
  the heading the reader is currently under and its ancestor chain, and drives a
  sticky TOC rail: the heading hierarchy with the active entry highlighted, the
  active section expanded (others collapsed), the active entry kept in view, and
  a click that scrolls smoothly to the heading via the existing anchor
  mechanism. The rail takes the side opposite the minimap
  (`markdownWorkbench.minimap.side`), so there is no separate side setting. When
  the view is too narrow to hold the rail beside the content, a floating button
  opens the same TOC in an overlay instead (close by clicking outside or with
  Escape). The switch is content-relative (the rail shows only when the viewport
  can hold the content column plus the rail and the opposite-side gutter, live
  via ResizeObserver); `markdownWorkbench.toc.mode` (`auto` default / `rail` /
  `fab`) forces one mode and `markdownWorkbench.toc.enabled` (default `true`)
  turns it off. Headings gained a `scroll-margin-top` so anchor jumps clear the
  top edge. The scroll-spy is a reusable base for the follow-up breadcrumb +
  sticky-scroll stack (#44).

## 0.31.0

- Heading anchors and in-document TOC navigation. Every heading now gets a
  GitHub-compatible slug `id` (lowercase; everything but Unicode
  letters/marks/numbers/connector punctuation, hyphens and spaces stripped;
  spaces to hyphens; duplicates suffixed `-1`/`-2`), so in-document links like a
  generated table of contents resolve in the preview. A bare `#hash` link does
  not self-navigate inside a VS Code webview, so a click on an internal
  `a[href^="#"]` now scrolls to the target heading (and the source editor
  follows via the existing scroll sync); a missing target is a no-op. The
  slugger follows `github-slugger` and is implemented inline, adding no runtime
  dependency. Cross-file (`./other.md#x`) and external `http(s)://` links are
  unchanged (#31).

## 0.30.0

- Preview text is now selectable and copyable. `body` carried a global
  `user-select: none` purely to keep a drag on a task row from ending as a text
  selection instead of a toggle; the side effect was that no preview text at all
  (prose, code, tables) could be selected. `user-select: text` is now the
  default; `none` is confined to the minimap and the checkbox inputs. The task
  toggle is decided at click time instead (#15): a click directly on a checkbox
  always toggles, while a bare click in the row/label or a single-checkbox cell
  toggles only when it produced no text selection and is a single click (so
  dragging out a selection or double-clicking to select a word no longer
  toggles). The batch gestures (Shift = range, Ctrl/Meta = membership) now fire
  from the checkbox only, not the label, so Shift in the label stays normal text
  selection.
- In-preview find: Ctrl+F in a focused preview or workbench editor now opens
  VS Code's native find widget with highlight, next/previous and a match count
  (#24). Enabled via `enableFindWidget` on both `WebviewPanel` construction
  paths (custom editor and side preview); it searches the rendered DOM text, not
  the markdown source, consistent with the copy behavior.
- Three settings make the new selection/toggle behavior tunable; their defaults
  reproduce the behavior above exactly. `markdownWorkbench.preview.textSelection`
  (default `true`) locks selection again when off, restoring the pre-0.30.0
  whole-row toggle. `markdownWorkbench.preview.taskBatchSelect` (`checkbox`
  default / `row`) chooses whether the Shift/Ctrl batch select fires on the
  checkbox (so Shift in the label stays text selection) or anywhere in the row.
  `markdownWorkbench.preview.taskRowTextCursor` (default `false`, only with
  `textSelection` on) shows a text caret over the row label while the checkbox
  keeps the pointer hand. Setting `textSelection: false` + `taskBatchSelect:
row` reproduces the full pre-0.30.0 behavior.

## 0.29.1

- Fix: the tab-action icons introduced in 0.29.0 were missing from the packaged
  vsix, so the commands rendered without glyphs. `.vscodeignore` was an
  allowlist (`media/*.svg` excluded, the two removed `checklist-*.svg`
  re-added), so the six new `workbench-*`/`source-*` SVGs matched the exclude
  with no negation and never entered the package. `.vscodeignore` now excludes
  only the `media/icon.svg` design master, shipping every runtime icon SVG by
  default. A new `tests/package-assets.test.js` guard asserts every asset
  referenced by `package.json` and `src/views.js` is present in the real
  `vsce ls` pack list, so a dropped icon turns the build red.

## 0.29.0

- The five editor tab-action commands (`Open Workbench`,
  `Open Workbench to the Side`, `Open as Workbench`, `Open Source File`,
  `Reopen as source file`) now share one monochrome 16px icon set built on a
  common document housing: a `workbench` glyph (page + check), a
  `workbench-side` glyph (split page), and a `source` glyph (page + `</>`),
  each in a light and dark variant. `Open as Workbench` no longer uses the
  generic `$(preview)` codicon, so it no longer looks identical to VS Code's
  built-in Open Preview sitting right next to it; `Open Source File` /
  `Reopen as source file` no longer use `$(file-code)`. `open` and
  `showPreview` deliberately share the `workbench` motif (their menu text tells
  them apart). The retired `media/checklist-*.svg` assets are removed. Extends
  the monochrome tab glyphs introduced in 0.15.0.

## 0.28.0

- Fix: Enter on a continuation/hanging line that sits below deeper-indented
  children of its item now continues the item (creates the next sibling at the
  parent's level) instead of falling back to a plain newline.
  `enclosingListItem` walks up over the intervening children and binds the line
  to the first item at or shallower than its own indentation; a whitespace-only
  hanging line resolves the same way.
- Fix: Tab nesting a numbered item into a deeper level that already has a
  preceding sibling now continues that sequence (`1.` `2.` `3.`) instead of
  writing a hardcoded `1`, so tabbing several items into one sublist no longer
  leaves duplicate `1.`/`1.` markers. The gap-closing renumber of the level
  left behind and the "skip children of the tabbed item" behavior are
  unchanged.
- Tab/Shift+Tab on a markerless line (a continuation or plain-text line, not a
  list item) now snaps its indentation onto a column stop instead of a fixed
  step: column 0, the indent/content columns of nearby list items, the word
  starts of nearby lines, and the editor's tab-size multiples. Tab moves to the
  next stop right, Shift+Tab to the next left; with nothing detected nearby it
  steps by the tab size. `markdownWorkbench.indent.continuationStopRadius`
  (default 5) bounds the scan window. List-item lines are unaffected - they keep
  their structural nesting/renumbering. A multi-line selection - list items and
  markerless lines together - moves as a block by one common delta (reference =
  topmost line; left shift capped by the flattest line), so the relative
  indentation is preserved and nothing drifts apart even when marker widths
  differ (e.g. `8.`/`9.` next to `10.`/`11.`); markers are not renumbered in a
  multi-line selection (a single item still nests/renumbers structurally). The
  block reads each line once and builds the stop set once per keystroke (not per
  line), so fast Tab/Shift+Tab on a large selection stays smooth.
- New (opt-in, off by default) content-line joins on Ctrl+Delete
  (`markdownWorkbench.editing.forwardJoin.enabled`,
  `markdownWorkbench.joinForwardOrFallback`) and Ctrl+Backspace
  (`markdownWorkbench.editing.backwardJoin.enabled`,
  `markdownWorkbench.joinBackwardOrFallback`): at the end / start of a line's
  visible content (or on an empty/whitespace-only line, which counts as both),
  merge it with the next / previous line that has content, deleting blank and
  whitespace-only lines in between and normalizing the seam to exactly
  `markdownWorkbench.editing.joinSpaces` spaces (default 1, 0 = no space) - never
  a double space, and no space at all when one side is an empty line. Otherwise
  each runs its configurable fallback
  command (`forwardJoin.fallbackCommand` default deleteWordRight,
  `backwardJoin.fallbackCommand` default deleteWordLeft), executed directly.
  Replaces the earlier single `editing.smartForwardDelete` option.
- New (opt-in, off by default) custom list markers, gated by
  `markdownWorkbench.lists.extraMarkersEnabled` plus a non-empty
  `markdownWorkbench.lists.extraMarkers` (with `markdownWorkbench.lists.markerCycle`):
  the editor recognizes configurable non-CommonMark markers as list items -
  symbol bullets (`->`, `→`, `❯`, repeat), lettered markers (`a)`, `A)`, `a.`,
  `A.`, `a:`, `A:`, count up a…z, za; upper-case separate; delimiter preserved)
  and digit markers (`1)`, `1:`, including the `:` delimiter). Enter continues
  them; Tab/Shift+Tab nest AND renumber them with the same machinery as native
  numbers - the level left behind closes its gap and Shift+Tab joins the target
  level's sequence (adopting its family), while a symbol item keeps its bullet
  and only indents. Only the marker token is rewritten, so a multi-space gap is
  preserved. Tab into an empty deeper level uses the markerCycle by depth;
  changing the first item's marker type pulls its same-level siblings to the new
  type (never children/parents). Being non-CommonMark, an enabled letter/digit
  family can also match ordinary prose (`ok) go`, `is: this`) - an accepted
  trade-off of opting in (docs/DECISIONS.md #26).
- New (opt-in, off by default) `markdownWorkbench.lists.renderExtraMarkers`:
  when extra markers are configured, the preview renders those lines as lists
  with the same outline styling as native lists. Deliberately non-portable -
  the source stays plain text everywhere else and with the setting off
  (docs/DECISIONS.md #26). An open workbench preview now reacts live to changes
  of `renderExtraMarkers`/`extraMarkers` (and the other settings): the config
  listener re-renders instead of only updating view options, so a setting change
  no longer needs the preview closed and reopened.
- Numbered lists auto-renumber on a manual marker change: typing a new number
  over a marker makes the following same-level siblings continue from it
  (`1. a / 5. b / 6. c`) - the sequence follows the input and is never reset to
  1 (a list may start at any number). Only editing the marker triggers it (a
  text edit leaves an intentionally non-sequential list alone), and it runs
  behind the same re-entrancy guard as Enter/Tab/Shift+Tab so those do their own
  renumbering without the manual pass firing on top (docs/DECISIONS.md #27).

## 0.27.0

- Hanging continuation lines for lists in the text editor: Shift+Enter inside
  a list item (or one of its continuation lines) splits at the cursor and
  indents the new line with whitespace to the item's content column -
  markerless, no number, text right of the cursor moving down with it (`2. `
  -> 3 spaces, `  - [ ]` -> 9, compound `1. - [ ] ` -> 9). Outside a list,
  or with the cursor still inside the marker/indentation, it falls through to
  the editor default. There was no Shift+Enter handling before; it ran on the
  VS Code default (plain break auto-indented to the marker), which is the bug
  this fixes.
- Enter is now continuation-aware: pressing Enter on a continuation line
  continues its enclosing item with a fresh sibling at the item's level (next
  number / same bullet) and renumbers the following siblings (`   buttons
rechts` under `2. ...` + Enter -> `3. `). Cursor directly on an item line is
  unchanged.
- `renumberSiblingsBelow` and `previousSiblingNumber` step over continuation
  lines instead of breaking on the first markerless line: a markerless,
  non-blank line indented to at least the running item's content column is
  skipped, so a wrapped continuation mid-sequence no longer stops the
  renumbering (`1.`/`2.` with a wrapped line under `2.`, a new item between
  them now counts `3.` through). A blank line or a shallower/foreign line still
  ends the run - the skip is decided on the content-column comparison, not on
  "somehow indented". The compared column is the trigger item's content column
  (a stable floor for the run, since numbers only grow downward), so a
  continuation that hangs under the narrower marker before a one-/two-digit
  transition (`9.` -> `10.`) still counts instead of silently breaking the
  renumbering. This also makes Enter count correctly past the markerless,
  content-column-indented lines that external reflow extensions (e.g.
  marvhen.reflow-markdown, Alt+Q) produce.

## 0.26.0

- Compound task items (`1. - [ ] foo` - a numbered item whose content is a
  one-line bullet task) are first-class: they toggle from the view
  (CHECKBOX_RE now accepts an optional second marker between the first
  marker and the box) and continue on Enter (`1. - [ ] asd` ->
  `2. - [ ] `; the leading marker follows its continuation rule, the rest
  of the compound prefix continues verbatim with a fresh box - a dash-led
  compound never increments the inner number). Empty compound items
  terminate the list like plain ones; 0.25.0 renumbering and Tab/Shift+Tab
  treat compound lines as ordinary numbered items (pinned by tests).
- Editing-oriented task rendering, deviating from the built-in preview
  (docs/DECISIONS.md #25): ordered task items keep their visible
  number/outline marker (the hidden markers used to keep counting -
  visible gaps in mixed lists); `[ ]`/`[x]` without a label renders as a
  clickable task row instead of literal text, so fresh Enter-continuation
  lines don't flicker while typing.

## 0.25.0

- Numbered lists in the text editor: Enter mid-sequence now renumbers the
  following siblings of the same level and delimiter (delimiter `.`/`)`
  and a `[ ]`/`[x]` checkbox continue as before, empty item still
  terminates the list). Tab on a single numbered item starts a new sublist
  (number restarts at `1`, delimiter preserved); Shift+Tab joins the
  target-level sequence (number = next after the preceding sibling there).
  Both directions close the gap in the sequence left behind, Shift+Tab
  also renumbers the target sequence. Dash items under numbered parents
  (and vice versa) are never rewritten.
- The view renders ordered lists with classic outline markers by ol-depth:
  decimal, lower-alpha, lower-roman, repeating from level 4. Presentation
  only - the source always keeps portable CommonMark digit markers, never
  letters (docs/DECISIONS.md #24).

## 0.24.7

- Fixed: the sticky table header vanished on vertical scrolling for tables
  wide enough to scroll element-wise (the 0.24.6 `scrolls` wrapper is the
  th's scrollport, so native `position: sticky` is inert against the window
  scroll). The pin is now emulated for those tables by translating the thead
  with the window scroll (rAF-throttled, clamped to the table's bottom edge,
  reset on render/config/resize). The thead stays in-flow, so it keeps
  scrolling horizontally with the wrapper and columns stay aligned. Tables
  that fit the viewport keep native sticky, unchanged; the minimap clone
  neutralizes the emulated pin.

## 0.24.6

- Fixed: with a configured `markdownWorkbench.preview.maxWidth`, a table wider
  than the reading column overflowed to the right only and h-scrolled the
  whole window while the left centering margin stayed empty. Tables (and
  fenced code blocks) wider than the column now grow symmetrically into both
  margins, capped at the body's content width; a table wider than that cap
  scrolls element-wise inside its own wrapper instead of the window. Body
  text keeps the configured centered measure, `data-line` attributes stay on
  the table itself (scroll sync, cell toggles and minimap unchanged), and the
  sticky table header is preserved for tables that fit the viewport.

## 0.24.5

- `publish.ps1` preflight now verifies that the signed-in az identity holds
  publish permission on the publisher (`vsce verify-pat <publisher>
--azure-credential`) - before download and integrity checks, so an
  identity mismatch fails in seconds instead of after the whole chain at
  upload with "Access Denied". The vsce output stays visible because it
  carries the diagnosis. Found live: the same e-mail existed as both a
  personal Microsoft account (publisher owner) and an Entra identity (what
  az login uses) - two different principals; the new CONTRIBUTING
  subsection "Publisher identity" documents the trap, the verify-pat
  one-liner, and how to find the UPN the publisher's Members dialog
  actually accepts.

## 0.24.4

- Fixed: `publish.ps1` hung at "Check the gallery" in a fresh clone without
  `npm ci` - npx found no local `@vscode/vsce`, offered its interactive
  install prompt, and the captured output streams made that prompt invisible
  while npx waited forever on stdin. The preflight now fails hard with "Run
  'npm ci' first" when `node_modules/@vscode/vsce` is missing (the script
  never installs anything itself), and both vsce calls use
  `npx --no-install` so npx fails hard instead of prompting even if the
  preflight is ever bypassed. CONTRIBUTING lists `npm ci` in the one-time
  publishing setup.

## 0.24.3

- New `publish.ps1`: manual Marketplace publishing of the attested GitHub
  release artifact - never a local build - via Entra ID
  (`vsce publish --azure-credential`; no PAT path, Marketplace PATs retire
  12/2026). The script preflights the toolchain (node >= 22, az logged in,
  gh authenticated, publisher set in package.json), downloads the vsix and
  SHA256SUMS.txt of the `v<version>` release, verifies the checksum and the
  build-provenance attestation (both mandatory, hard abort on any mismatch
  before any publish attempt), and skips cleanly with exit 0 when the
  gallery already has that version. Publishing deliberately stays out of
  build.ps1, which remains credential-free and deterministic for CI.
- CONTRIBUTING: new "Marketplace publishing" section - one-time setup
  (publisher, Azure CLI, az login), then exactly one command per release.
  README notes the Marketplace as the future install path.

## 0.24.2

- Every green build on main now publishes a GitHub Release automatically: a
  `release` job (CI workflow, runs only on push to main, after the test/
  package job) tags `v<version>` from package.json, names the release
  `v<version>`, and attaches the curated CHANGELOG section for that version
  as the release notes, with GitHub's auto-generated PR/contributor list
  appended (fetched via the releases/generate-notes REST endpoint, so the
  full notes file is built deterministically before publishing). Idempotent:
  if the tag already exists (e.g. a docs
  merge with no version bump) the release step is skipped cleanly, never
  overwriting an existing release.
- Release assets: the vsix as a direct download (no zip wrapper) and
  `SHA256SUMS.txt` (sha256sum format). The vsix carries a build-provenance
  attestation (Sigstore public-good via actions/attest-build-provenance),
  verifiable with `gh attestation verify <vsix> --repo ww3d/markdown-workbench`.
- Release notes are cut from CHANGELOG.md by `scripts/release-notes.js`
  (section between `## <version>` and the next `## ` heading); a missing or
  empty section fails the release loudly. Covered by tests/release-notes.test.js.

## 0.24.1

- Fixed: syntax highlighting was dead in the packaged vsix - broken since
  0.23.0. Two stacked root causes, the second masked by the first:
  (1) Rolldown's CJS output appends its cross-chunk runtime helpers to the
  entry's exports object; the entry reassigned module.exports and dropped
  them, so every lazy Shiki chunk failed to load. The entry now extends
  module.exports via Object.assign instead of replacing it.
  (2) Shiki's default Oniguruma WASM engine loads its binary through a
  template-literal import('shiki/wasm') that no bundler can statically
  resolve - the bare specifier survives bundling, resolves in the repo via
  node_modules and dies in the installed vsix (which ships none) with
  ERR_MODULE_NOT_FOUND. Shiki now runs on the JavaScript regex engine
  (shiki/engine/javascript); the tsdown alwaysBundle entry became the regex
  /^shiki/ so the engine subpath is bundled too. In both cases
  initHighlighter swallowed the error and silently fell back to plain code
  blocks; unit tests run against src/ and could not see either.
- New bundle smoke test (scripts/bundle-smoke.js, npm run bundle-smoke):
  copies dist/ to a temp directory outside the repo - no node_modules on
  Node's upward search path, exactly the installed-vsix topology - then
  drives the bundle through the vscode mock, renders a fence for every one
  of the 18 bundled languages and asserts real Shiki output for each
  (class="shiki", inline color styles, no language-* fallback). Wired into
  build.ps1 directly after the bundle step, so CI goes red instead of
  silently degrading on any future bundler/config/entry change that breaks
  the chunks or the engine.
- Minimap slider can be grabbed and dragged like the editor minimap, no jump
  on grab: pointerdown inside the slider rectangle moves the viewport
  relative to the grab point (geometric hit test, so the mouseover-hidden
  slider stays grabbable; works in all three size modes); clicks on the rail
  outside the slider keep the centering jump.

## 0.24.0

- Naming: the user-visible view labels now read "Workbench" instead of
  "Checklist" - command titles (Open Workbench / Open Workbench to the Side /
  Toggle Workbench / Open as Workbench), the "Workbench: <file>" tab/panel
  title (now a single constant, no longer duplicated), and the settings
  descriptions. The "checklist" Marketplace keyword, the checkbox-feature
  docs and the media/checklist-*.svg icon filenames are intentionally kept.
- Source split into modules under src/: render.js (markdown-it, plugins,
  Shiki, fence/frontmatter renderers), views.js (preview/custom-editor
  providers, wireWebview, scroll-sync helpers, surgical toggles, webview
  skeleton), a slim extension.js (activation + command wiring + preview
  orchestration), and editing.js moved unchanged. No behavior change; tsdown
  now bundles from src/extension.js, package.json main stays
  dist/extension.cjs.
- Webview extracted to real assets: the inline HTML template became
  media/webview.js and media/webview.css, loaded via asWebviewUri under a
  nonce'd Content-Security-Policy (localResourceRoots scoped to media/). The
  assets ship in the vsix but are not inlined into the host bundle - they run
  in the webview. getWebviewHtml is now a slim skeleton.
- Tests: 94 (was 88), still green under the 88/82/78 coverage gate. The
  headless DOM mock loads media/webview.js directly instead of extracting the
  script from the HTML; a new smoke test asserts getWebviewHtml carries the
  CSP, the script nonce and both asset URIs; added preview-panel orchestration
  tests for the relocated command wiring.

## 0.23.0

- Build modernized: esbuild replaced by tsdown (Rolldown + Oxc). Shiki's
  dynamic language/theme imports are code-split into lazy chunks - only
  languages actually used in fences load at runtime, instead of one
  monolithic 9.4 MB bundle. Same tool will carry the planned TypeScript
  migration without re-tooling. CI runs on Node 22 (tsdown requirement).
- Renamed to Markdown Workbench (was Markdown Checklist): the extension has
  grown into a full interactive preview plus an editor authoring suite, the
  old name only described the checkbox USP. Package name, display name,
  command and settings prefix (markdownWorkbench._), custom editor view
  type and repository move accordingly. Existing keybindings referencing
  markdownChecklist._ commands need a one-time update.

## 0.22.0

- Fixed: checkboxes inside table header cells were converted to inputs
  although README and the 0.16.0 entry documented header cells as
  untouched - the th branch is removed from the cell plugin; the contract
  now matches the code (found by the new test suite)
- Test suite: 88 tests across rendering, toggles, scroll math, webview
  behavior (headless DOM), activation/wiring and all editing commands;
  c8 coverage gate at 88% lines / 82% branches / 78% functions
  (current: ~91/86/89)
- Build: esbuild bundle to dist/extension.js (main now points there,
  node_modules excluded from the vsix via .vscodeignore), PowerShell
  orchestrator build.ps1 (Test / Coverage / Build / Package / All) with a
  package.json-vs-CHANGELOG version consistency check
- CI: GitHub Actions workflow running the coverage gate and packaging the
  vsix as artifact
- Marketplace metadata: keywords, categories, gallery banner, bugs URL

## 0.21.5

- Root cause of the persistent scrollbar arrows found in the VS Code
  webview host source: VS Code injects scrollbar-color into every webview,
  and a non-auto scrollbar-color makes Chromium ignore all
  ::-webkit-scrollbar rules (which is why 0.21.3 and 0.21.4 were inert).
  scrollbar-color is now reset to auto (unlayered author style beats the
  injected @layer vscode-default), activating the custom scrollbar:
  no arrow buttons, full-height thumb track aligned with the minimap rail.

## 0.21.4

- Fixed for real: the 0.21.3 button-removal rule was inert - Chromium only
  honors scrollbar pseudo-element rules once ::-webkit-scrollbar itself is
  styled (custom mode). The full custom scrollbar block is now in place as
  the functional carrier (14px, transparent track, scrollbarSlider thumb
  tokens, no arrow buttons), making the thumb track span the full height
  and align with the minimap rail in fill mode.

## 0.21.3

- Fixed: remaining offset between minimap and scrollbar in fill mode - the
  native Chromium scrollbar has arrow buttons at both ends on Windows,
  shortening the thumb track against the full-height rail. The buttons are
  now removed so thumb track and rail share the same mapping length (a
  functional rule, distinct from the reverted 0.17.1 cosmetic styling).

## 0.21.2

- Fixed: minimap was offset against the real scrollbar - the rail ended
  26px above the bottom (reserved for the hint bar), so its mapping length
  was shorter than the scrollbar track. The rail now spans the full
  viewport height (like the editor) and the hint bar yields to it instead.

## 0.21.1

- Fixed: minimap could disappear entirely when the configuration values
  resolved to undefined (e.g. settings schema not yet active right after
  an in-place update) - both sides now fall back to defaults: get() with
  explicit defaults in the extension, Object.assign over defaults in the
  webview

## 0.21.0

- Minimap configurable like the editor minimap (markdownChecklist.minimap.*):
  enabled (on/off), size (proportional | fill | fit - fill maps the whole
  document linearly onto the rail so the slider stays aligned with the
  scrollbar and never drifts; fit downscales without stretching;
  proportional keeps the old panning behavior), showSlider (mouseover |
  always; default mouseover like the editor), side (right | left). All
  apply live via the config message; navigation math follows the active
  size mode.

## 0.20.0

- New setting markdownChecklist.preview.maxWidth: switch the content width
  between "github" (980px, default) and "narrow" (72ch). Applies live to
  open views via a config message; the minimap rebuilds since its scale
  depends on the column width.

## 0.19.2

- Reading column widened from 72ch to 980px centered - GitHub's own
  measure (github-markdown-css), matching the look of the built-in preview
  when styled by the Markdown Preview Github Styling extension (VS Code
  core itself sets no max-width; that one is extension-injected via
  markdown.previewStyles)

## 0.19.1

- Reverted the 0.18.2 and 0.19.0 layout changes 1:1 - back to the 0.18.1
  state: centered 72ch reading column, no full-width, no breakout grid

## 0.19.0

- Reading column with breakout (full-bleed grid pattern): prose renders in
  a centered 76ch column (industry range: GitHub ~980px container, Medium
  ~680px, Notion ~700px, Tailwind prose 65ch), while tables and code
  fences break out to the full pane width - readable text and full-width
  tables at the same time. The built-in preview has no max-width at all.

## 0.18.2

- Content renders at full pane width like the built-in preview (the 72ch
  measure is removed; the built-in's markdown.css has no max-width either,
  only horizontal padding)

## 0.18.1

- Fixed: minimap stayed empty on first display - the rail was still
  display:none when its width was measured, baking a scale of 0 into the
  clone; visibility is now decided before measuring

## 0.18.0

- Minimap in the checklist views: an 88px rail on the right shows a scaled
  clone of the rendered content with a viewport slider (minimapSlider theme
  tokens, hover/active states). Pans proportionally like the editor minimap
  when the scaled content exceeds the rail; click or drag navigates
  (centered); hidden automatically when the document fits the viewport.
  Rebuilt only on render/resize, position updates ride the existing
  scroll rAF - including editor-driven sync scrolls.

## 0.17.2

- Reverted the 0.17.1 scrollbar styling 1:1 (no visible benefit over the
  webview default scrollbar theming)

## 0.17.1

- Scrollbar in the checklist views explicitly styled with the editor's
  scrollbarSlider theme tokens (14px, transparent track, hover/active
  states) for visual parity with the source editor

## 0.17.0

- Modern table styling: vertical grid removed (horizontal hairlines only),
  uppercase muted header labels, generous padding, subtle row hover on top
  of the zebra striping
- Sticky table header: column labels stay pinned at the viewport top while
  scrolling through long tables (border-collapse: separate is required so
  the sticky header keeps its border in Chromium); headers hand over
  naturally between multiple tables

## 0.16.2

- Zebra striping for tables: even body rows get a subtle theme-derived
  background (4% foreground mix); header and cell hover highlight win over
  the stripe

## 0.16.1

- Clicking anywhere in a table cell that contains exactly one checkbox
  toggles it (pointer cursor and hover highlight as affordance); cells with
  multiple checkboxes still require a direct click on the checkbox

## 0.16.0

- Checkboxes inside table cells: "[ ]" / "[x]" in td cells render as
  clickable checkboxes and toggle surgically in the source; a row line can
  hold several, addressed by line + occurrence index (code spans are
  excluded consistently on both the render and the toggle side). Header
  cells are left untouched; direct toggle only (no multi-select for cells).

## 0.15.0

- Extension icon (media/icon.png, rendered from icon.svg): slate tile with
  an accent-gradient checked box (knockout check) above muted pending rows
- The tab-row preview buttons and the tab iconPath now use a matching
  monochrome 16px glyph (light/dark) instead of the codicon; Open as
  Checklist keeps $(preview) for distinction

## 0.14.2

- Open as Checklist / Reopen as source file now swap the editor in-place in
  the same tab via the workbench command reopenActiveEditorWith, like the
  built-in reopenAsPreview/reopenAsSource; vscode.openWith opened a second
  tab because tabs are keyed by resource + editor type (kept as fallback
  for invocations on non-active resources)

## 0.14.1

- Tab icon and title parity with the built-in preview: the checklist custom
  editor tab and the preview panels now carry the checklist icon
  (light/dark SVGs in media/) and a "Checklist: <file>" title, like
  preview.ts sets iconPath/title for its static and dynamic previews

## 0.14.0

- Pixel-accurate fractional scroll sync, algorithms taken from the built-in
  preview: getVisibleLine encodes the viewport's progress into the top line,
  the view interpolates positions between mapped elements, multi-line code
  fences scroll proportionally via their end line (markdown-it token map),
  and reveals encode the fraction as a character offset (toRevealRange)

## 0.13.2

- Opening a checklist view (preview to the side, in the active group, or as
  custom editor) now jumps straight to the position the source editor was
  scrolled to, like the built-in preview
- The way back (Open Source File, Reopen as source file) restores the last
  synced position when the target editor was not visibly live-synced

## 0.13.1

- Fixed: Open Source File (and the undo/redo focus hop) opened a new editor
  group when the preview was in the same group as the source tab - the
  background source tab is not in visibleTextEditors, so the fallback now
  targets the panel's own view column where the tab gets focused instead

## 0.13.0

- Ctrl+S / Ctrl+Z / Ctrl+Y (and Ctrl+Shift+Z) work while the preview panel
  has focus: save calls document.save(), undo/redo hop focus to the source
  editor, run the command, and return focus to the panel
- (Custom editor mode already had native save/undo/redo via the
  CustomTextEditorProvider document model)

## 0.12.0

- Preview opens with focus on the panel (analog built-in Open Preview to
  the Side); existing panels are revealed with focus
- Open Source File ($(file-code), navigation@2) on the preview panel:
  focuses an existing source editor or opens one beside the panel
- Reopen as source file ($(file-code), navigation@2) on the checklist
  custom editor: replaces it with the default text editor

## 0.11.0

- Alt+P now toggles the side preview: opens it, closes it when already
  open for the active document (new command Toggle Checklist), and closes
  the panel when pressed while the panel itself has focus

## 0.10.2

- Default keybinding Alt+P -> Open Checklist to the Side (when
  editorLangId == markdown)

## 0.10.1

- Fixed: closing fence was double-indented for indented fences (VS Code
  auto-indents snippet continuation lines; the snippet no longer carries
  the indentation itself)

## 0.10.0

- Fence language IntelliSense: completions after ```/~~~ from the bundled
  shiki languages plus common aliases
- Fence auto-close: Enter at the end of an unclosed opening fence inserts
  the matching closing delimiter with the cursor in between (parity check
  against later fence lines avoids double-closing)

## 0.9.0

- Tab / Shift+Tab nest and un-nest list items (adaptive indent unit =
  marker + gap width, multi-line selections, clean fallbacks)
- Formatting toggles bold/italic/code on Alt+D B/I/C (wrap selection or
  word, unwrap when already wrapped)
- Link insertion: Alt+D K web link snippet, Alt+D L relative link to a
  workspace file via quick pick
- Table tools: insert (size prompt, snippet), evenly distribute,
  consolidate (alignment markers preserved)
- Bulleted/numbered/task list conversion, numeric-aware selection sorting,
  language-identifier quick pick
- Alt+M authoring menu bundling all of the above
- Editing concerns moved to editing.js

## 0.8.0

- List continuation on Enter in markdown text editors: `- ` / `- [ ] ` /
  incremented `4. ` markers, indentation preserved, empty item terminates
  the list, non-list lines fall through to the default newline
- Documentation rewritten (README, CHANGELOG added)

## 0.7.0

- YAML frontmatter rendered as a property card (uppercase muted keys,
  monospace values); nested YAML falls back to a raw card
- Fixed: Alt-held tab-row button disappeared because the alt command had no
  icon; `Open Checklist` now carries `$(checklist)`
- Distinct icons: `$(checklist)` for preview buttons, `$(preview)` for
  "Open as Checklist"
- Titles aligned with the genuine built-in scheme ("Open Preview" pattern):
  Open Checklist / Open Checklist to the Side / Open as Checklist

## 0.6.x

- Fixed preview->editor scroll sync: container elements (long `<ul>`) pinned
  the reported line to the list start; now the first element starting at or
  below the viewport top is reported
- Interim title experiments based on menu screenshots (superseded in 0.7.0)

## 0.5.0

- Syntax highlighting via shiki (dark-plus / light-plus following the active
  theme kind, live re-render on theme switch, plain fallback)
- Menus mirrored from the built-in markdown preview manifest: two tab-row
  buttons (to-the-side with Alt-variant, reopen-as), tab context `1_open`,
  explorer context; preview opens in active group or beside

## 0.4.0

- Renderer replaced with markdown-it: full markdown (tables, links, images,
  blockquotes, nested lists), task-list plugin, `data-line` injection from
  token maps
- Modern theme-aware prose styling (72ch measure, hairlines, rounded code
  blocks); selection/hover highlight limited to the task row
- Strikethrough on checked items removed (kept subtle dimming)

## 0.3.0

- Preview panel mode beside the source (closable independently, one panel
  per document, auto-close with the source document); shared wiring with the
  custom editor

## 0.2.0

- Bidirectional scroll sync with echo suppression
- Removed strikethrough on checked items

## 0.1.0

- Custom text editor: rendered checklist, multi-select parallel toggle,
  surgical single-character mirroring into the source
