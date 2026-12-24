// Markdown editing helpers for the text editor (not the workbench view):
// Enter list continuation, Tab/Shift+Tab nesting, formatting shortcuts,
// link/table insertion, table reflow, selection sorting. Modeled on the
// generic authoring features of Learn Markdown / Markdown All in One.

const vscode = require('vscode');
const path = require('node:path');
const { splitRow, isSeparatorRow, reflowTable } = require('./markdown/syntax');
const { parseBlocks, verbatimLineMask } = require('./clipboard-diff/blocks');

// Matches any list item: "- text", "* text", "3. text", optional "[ ] " checkbox.
const LIST_ITEM_RE = /^(\s*)([-*+]|\d+[.)])(\s+)(\[(?: |x|X)\]\s+)?(.*)$/;

// --- Enter: continue list ------------------------------------------------------

// Matches a code fence delimiter line: ``` or ~~~ (3+), optional language info.
const FENCE_RE = /^(\s*)(`{3,}|~{3,})\s*([\w-]*)\s*$/;

// Matches the content of a compound task item, i.e. a second list marker
// plus box ("- [ ] foo" as the content of "1. - [ ] foo"). Group 1 =
// marker + gap, group 3 = gap after the box (empty at line end), group 4 =
// label. CHECKBOX_RE in markdown/syntax.js matches the same lines, and more.
const COMPOUND_TASK_RE = /^((?:[-*+]|\d+[.)])\s+)\[( |x|X)\](\s+|$)(.*)$/;

// Re-entrancy guard shared by the structural editing commands and the document
// change listener: while we apply our own edits, the listener must not also fire
// its manual-renumber/type-propagation pass on them.
let propagating = false;

// Run an editor edit with the change listener suppressed, so our own structural
// renumbering is never re-processed as a manual marker change.
async function suppressedEdit(editor, cb) {
  propagating = true;
  try {
    return await editor.edit(cb);
  } finally {
    propagating = false;
  }
}

// Ordered markers are digits + "." / ")" (CommonMark) or, for the opt-in custom
// markers, ":" too. The letter look of native outline levels comes from the
// preview stylesheet, never from the source (docs/DECISIONS.md #24).
function numericMarker(bullet) {
  const m = /^(\d+)([.):])$/.exec(bullet);
  return m ? { n: parseInt(m[1], 10), delim: m[2] } : null;
}

// --- Custom (non-CommonMark) list markers, opt-in via lists.extraMarkers ------
//
// LIST_ITEM_RE (native markers) is never touched. Instead a matcher is built
// from the configured markers and cached, rebuilt when the setting changes.
// Each configured token enables a family: a symbol bullet that repeats
// ("->", "→", "❯"), a letter sequence that counts (a) b) ... z) za); upper-case
// kept separate), or a digit sequence with a delimiter (1: ; 1) is already
// CommonMark). Letter sequences are bounded to two characters to limit false
// positives on ordinary prose. These markers are a deliberate non-CommonMark
// deviation for working notes (docs/DECISIONS.md).
function regexEscape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const SYMBOL_MARKERS = ['->', '→', '❯'];

function buildCustomMatcher(markers) {
  if (!markers?.length) return null;
  const symbols = [],
    lowerDelims = new Set(),
    upperDelims = new Set(),
    digitDelims = new Set();
  for (const tok of markers) {
    if (SYMBOL_MARKERS.includes(tok)) symbols.push(tok);
    else if (/^[a-z][).:]$/.test(tok)) lowerDelims.add(tok[1]);
    else if (/^[A-Z][).:]$/.test(tok)) upperDelims.add(tok[1]);
    else if (/^1[).:]$/.test(tok)) digitDelims.add(tok[1]);
  }
  const alts = [];
  if (symbols.length) alts.push(symbols.map(regexEscape).join('|'));
  const cls = (set) => `[${[...set].join('')}]`;
  if (lowerDelims.size) alts.push(`[a-z]{1,2}${cls(lowerDelims)}`);
  if (upperDelims.size) alts.push(`[A-Z]{1,2}${cls(upperDelims)}`);
  if (digitDelims.size) alts.push(`\\d+${cls(digitDelims)}`);
  if (!alts.length) return null;
  return new RegExp(`^(\\s*)((?:${alts.join('|')}))(\\s+)(.*)$`);
}

let _matcherCache = { key: null, matcher: null };
function configuredExtraMarkers() {
  return vscode.workspace
    .getConfiguration('markdownWorkbench')
    .get('lists.extraMarkers', []);
}
function extraMarkersEnabled() {
  return (
    vscode.workspace
      .getConfiguration('markdownWorkbench')
      .get('lists.extraMarkersEnabled', false) &&
    configuredExtraMarkers().length > 0
  );
}
function customMatcher() {
  const markers = configuredExtraMarkers();
  const key = markers.join('\x00');
  if (_matcherCache.key !== key)
    _matcherCache = { key, matcher: buildCustomMatcher(markers) };
  return _matcherCache.matcher;
}

// Match a line as a list item, native first then (when enabled) custom markers.
// Returns a LIST_ITEM_RE-shaped array: [full, indent, bullet, gap, checkbox,
// rest]. Custom markers carry no checkbox (group 4 is undefined).
function execListItem(text) {
  const native = LIST_ITEM_RE.exec(text);
  if (native) return native;
  if (!extraMarkersEnabled()) return null;
  const matcher = customMatcher();
  if (matcher) {
    const m = matcher.exec(text);
    if (m) return [m[0], m[1], m[2], m[3], undefined, m[4]];
  }
  return null;
}

function isCustomBullet(bullet) {
  return !numericMarker(bullet) && !/^[-*+]$/.test(bullet);
}

// The next letter sequence: a->b ... y->z, then z->za, za->zb ... (a deliberate
// prepend-z overflow, not base-26 carry), upper-case kept separate.
function nextLetterSeq(seq) {
  const upper = seq === seq.toUpperCase();
  const a = upper ? 'A' : 'a',
    z = upper ? 'Z' : 'z';
  const chars = seq.split('');
  const last = chars.length - 1;
  if (chars[last] !== z) {
    chars[last] = String.fromCharCode(chars[last].charCodeAt(0) + 1);
    return chars.join('');
  }
  chars[last] = a;
  return z + chars.join('');
}

// The next marker in a marker's own sequence: numeric and letter markers count
// up (delimiter preserved), symbol bullets repeat unchanged.
function advanceMarker(bullet) {
  const num = numericMarker(bullet);
  if (num) return String(num.n + 1) + num.delim;
  const letter = /^([a-z]+|[A-Z]+)([).:])$/.exec(bullet);
  if (letter) return nextLetterSeq(letter[1]) + letter[2];
  return bullet; // symbols and dashes repeat
}

// The family key of a countable marker - kind (numeric / lower / upper letters)
// plus delimiter; null for symbols and dashes, which never count. A run of
// siblings is renumbered only while the family is unchanged.
function markerFamily(bullet) {
  const num = numericMarker(bullet);
  if (num) return `n${num.delim}`;
  const m = /^([a-z]+|[A-Z]+)([).:])$/.exec(bullet);
  if (m) return (m[1] === m[1].toUpperCase() ? 'U' : 'l') + m[2];
  return null;
}
function sameFamily(a, b) {
  const fa = markerFamily(a);
  return fa !== null && fa === markerFamily(b);
}

// The first marker of a marker's family (1 / a / A with the same delimiter);
// the bullet itself for symbols/dashes.
function firstOfFamily(bullet) {
  const num = numericMarker(bullet);
  if (num) return `1${num.delim}`;
  const m = /^([a-z]+|[A-Z]+)([).:])$/.exec(bullet);
  if (m) return (m[1] === m[1].toUpperCase() ? 'A' : 'a') + m[2];
  return bullet;
}

// The marker the first sibling of a run (starting at `line`) should carry to
// continue the sequence above it: the preceding sibling's marker advanced when
// it shares the family, otherwise the family's first marker.
function seedBullet(document, line, indentLen, refBullet) {
  const prev = previousSiblingBullet(document, line, indentLen);
  return prev && sameFamily(prev, refBullet)
    ? advanceMarker(prev)
    : firstOfFamily(refBullet);
}

// Width of the leading whitespace of a line (spaces or tabs counted as one
// each), i.e. the indentation column of its first non-blank character.
function leadingWhitespace(text) {
  return /^[ \t]*/.exec(text)[0].length;
}

// Content column ("Inhaltsspalte") of a list item: the column where its text
// begins - indent + bullet + gap + checkbox (+ compound prefix). This is the
// same prefix width onEnterKey computes to place the next marker, reused here
// so continuation lines can be recognized by their indentation.
function contentColumn(m) {
  const checkbox = m[4] || '';
  const comp = checkbox ? null : COMPOUND_TASK_RE.exec(m[5]);
  const compLen = comp ? comp[1].length + 3 + comp[3].length : 0;
  return m[1].length + m[2].length + m[3].length + checkbox.length + compLen;
}

// The list item a given line belongs to, with its content column. The line is
// its own item when it matches LIST_ITEM_RE; otherwise the owning item is found
// by walking up from the start line's own indentation: the first item whose
// content column is at or shallower than that indentation owns it. Deeper items
// in between (children of the owner, e.g. a `3.1`/`3.2` sublist hanging under a
// continuation line of `3.`) are stepped over instead of ending the search -
// otherwise a continuation line below such children loses its owner. A blank
// line, or a markerless line shallower than the start indentation (a foreign
// line), ends the search with null. A whitespace-indented blank start line is a
// hanging continuation and is resolved by its indentation; a flush-left or
// empty start line has nothing to hang from (no item has content column 0).
function enclosingListItem(document, line) {
  const here = execListItem(document.lineAt(line).text);
  if (here) return { line, m: here, contentCol: contentColumn(here) };

  const startIndent = leadingWhitespace(document.lineAt(line).text);
  for (let l = line - 1; l >= 0; l--) {
    const text = document.lineAt(l).text;
    if (text.trim() === '') return null;
    const m = execListItem(text);
    if (m) {
      const contentCol = contentColumn(m);
      if (contentCol <= startIndent) return { line: l, m, contentCol };
      continue; // a deeper item is a child between the line and its owner
    }
    if (leadingWhitespace(text) < startIndent) return null; // foreign line
  }
  return null;
}

// Per line, whether it is a fence, HTML or front matter (1) - text to keep as it
// is even where it looks like a list. Not indented code: with custom markers a
// nested list looks the same. Parses the whole document, so it is asked only
// once a marker is about to change, and once per document version.
const verbatimCache = new WeakMap(); // document -> { version, mask }
function verbatimLines(document) {
  const cached = verbatimCache.get(document);
  if (cached?.version === document.version) return cached.mask;
  const blocks = parseBlocks(document.getText());
  const mask = verbatimLineMask(
    blocks.filter((t) => t.type !== 'code_block'),
    document.lineCount,
  );
  verbatimCache.set(document, { version: document.version, mask });
  return mask;
}

// Renumber the contiguous run of numbered siblings at exactly `indentLen`,
// walking down from startLine: matching items get sequential numbers from
// `from`. Deeper-indented list items are skipped (children of a sibling);
// a shallower item, a different delimiter or a dash item ends the run -
// per-level list types are never rewritten. A markerless line ends the run
// too, unless it is a continuation of the run: with `contentCol` given (the
// trigger item's content column), a non-blank line indented to at least that
// column is skipped, not treated as a boundary. `contentCol` is a stable
// lower bound for the whole run - numbers only grow downward, so every later
// sibling's text hangs at least that deep, and a continuation that hung under
// the narrower marker before a one-/two-digit transition still counts.
// Re-sequence the run of same-family siblings at exactly `indentLen`, starting
// from `startBullet` and advancing per item (numbers and letters count up, the
// delimiter preserved). A symbol/dash startBullet is not countable and nothing
// happens; a different family/delimiter ends the run, exactly as a delimiter
// change did before. Deeper-indented items are skipped (children of a sibling);
// a shallower item, a blank line or a foreign markerless line ends the run.
// With `contentCol` given, a non-blank line indented to at least that column is
// a continuation and is stepped over instead of ending the run. Only the marker
// token is rewritten - the following gap and text keep their alignment.
function resequenceSiblingsBelow(
  document,
  builder,
  startLine,
  indentLen,
  startBullet,
  contentCol,
) {
  if (markerFamily(startBullet) === null) return;
  let cur = startBullet;
  for (let l = startLine; l < document.lineCount; l++) {
    const text = document.lineAt(l).text;
    const m = execListItem(text);
    if (!m) {
      if (
        contentCol !== undefined &&
        text.trim() !== '' &&
        leadingWhitespace(text) >= contentCol
      )
        continue;
      break;
    }
    if (m[1].length > indentLen) continue;
    if (m[1].length < indentLen) break;
    if (!sameFamily(m[2], cur)) break;
    if (m[2] !== cur) {
      if (verbatimLines(document)[l]) break;
      builder.replace(
        new vscode.Range(l, indentLen, l, indentLen + m[2].length),
        cur,
      );
    }
    cur = advanceMarker(cur);
  }
}

// The bullet of the nearest sibling above `line` at exactly `indentLen`, or
// null when the sequence starts there. Returns the marker token (any family),
// used to continue a sequence when
// indenting an item into a populated deeper level.
function previousSiblingBullet(document, line, indentLen) {
  let minMarkerless = Infinity;
  for (let l = line - 1; l >= 0; l--) {
    const text = document.lineAt(l).text;
    const m = execListItem(text);
    if (!m) {
      if (text.trim() === '') break;
      minMarkerless = Math.min(minMarkerless, leadingWhitespace(text));
      continue;
    }
    if (m[1].length > indentLen) continue;
    if (m[1].length < indentLen) break;
    if (minMarkerless < contentColumn(m)) break;
    return m[2];
  }
  return null;
}

// Number of distinct ancestor indentation levels above `line` shallower than
// `newIndent` (within the current block). The depth index into markerCycle for
// an item moved to `newIndent`.
function nestingDepth(document, line, newIndent) {
  const levels = new Set();
  for (let l = line - 1; l >= 0; l--) {
    const text = document.lineAt(l).text;
    if (text.trim() === '') break;
    const m = execListItem(text);
    if (m && m[1].length < newIndent) levels.add(m[1].length);
  }
  return levels.size;
}

// The ordered per-depth marker scheme. markerCycle[depth % length] gives the
// first marker of the level a freshly indented item lands on.
function markerCycle() {
  const cycle = vscode.workspace
    .getConfiguration('markdownWorkbench')
    .get('lists.markerCycle', ['1.', 'a)', '1)', 'a.']);
  return cycle.length ? cycle : ['1.'];
}

// True when `line` is the first item of its level - no preceding sibling at the
// same indentation.
function isFirstOfLevel(document, line, indentLen) {
  return previousSiblingBullet(document, line, indentLen) === null;
}

// Type propagation (local, per docs/DECISIONS.md): when the first item of a
// level changes marker type, its same-level siblings follow in type and
// sequence (`a) b) c)` with the first set to `1)` -> `1) 2) 3)`). Reads the
// first item's current marker and advances it per following sibling. Deeper
// children are skipped and never rewritten; a shallower or blank line ends the
// run. Mechanics mirror resequenceSiblingsBelow but carry the whole marker, not
// just the number.
function propagateMarkerType(document, builder, line) {
  const m = execListItem(document.lineAt(line).text);
  if (!m) return;
  const indentLen = m[1].length;
  let cur = m[2];
  for (let l = line + 1; l < document.lineCount; l++) {
    const text = document.lineAt(l).text;
    const sm = execListItem(text);
    if (!sm) {
      if (text.trim() === '' || leadingWhitespace(text) < indentLen) break;
      continue; // continuation line of a sibling
    }
    if (sm[1].length > indentLen) continue; // child level, never rewritten
    if (sm[1].length < indentLen) break; // back to a shallower level
    cur = advanceMarker(cur);
    if (sm[2] !== cur) {
      if (verbatimLines(document)[l]) break;
      builder.replace(
        new vscode.Range(l, indentLen, l, indentLen + sm[2].length),
        cur,
      );
    }
  }
}

// True if the fence-delimiter line at lineNo opens a block that is never
// closed: an even number of delimiter lines below means all later fences
// pair among themselves, leaving this one open.
function fenceIsUnclosed(document, lineNo) {
  let later = 0;
  for (let l = lineNo + 1; l < document.lineCount; l++) {
    if (FENCE_RE.test(document.lineAt(l).text)) later++;
  }
  return later % 2 === 0;
}

async function onEnterKey() {
  const fallback = () =>
    vscode.commands.executeCommand('default:type', { text: '\n' });
  const editor = vscode.window.activeTextEditor;
  if (editor?.selections.length !== 1 || !editor.selection.isEmpty)
    return fallback();

  const pos = editor.selection.active;
  const lineText = editor.document.lineAt(pos.line).text;

  // Opening code fence + Enter at line end -> insert the closing fence and
  // place the cursor on the empty line in between. The snippet contains no
  // indentation: VS Code auto-indents snippet continuation lines to the
  // current line's indentation, so including fence[1] would double it.
  const fence = FENCE_RE.exec(lineText);
  if (
    fence &&
    pos.character === lineText.length &&
    fenceIsUnclosed(editor.document, pos.line)
  ) {
    await editor.insertSnippet(
      new vscode.SnippetString(`\n$0\n${fence[2]}`),
      pos,
    );
    return;
  }

  const m = execListItem(lineText);
  if (!m) {
    // Not a list line itself, but a continuation line of one (a wrapped or
    // Shift+Enter-hung line): Enter still continues the enclosing item with a
    // fresh sibling at its level, renumbering what follows.
    const encl = enclosingListItem(editor.document, pos.line);
    if (!encl) return fallback();
    return continueSibling(editor, pos, encl.m, encl.contentCol);
  }

  const indent = m[1],
    checkbox = m[4] || '';
  // Compound task item: the content is itself a one-line task list
  // ("1. - [ ] foo"). Only the leading marker follows its continuation
  // rule below; the rest of the compound prefix continues verbatim with a
  // fresh box (an inner number is content of the new line, never
  // incremented).
  const comp = checkbox ? null : COMPOUND_TASK_RE.exec(m[5]);
  const prefixLen = contentColumn(m);
  if (pos.character < prefixLen) return fallback(); // cursor inside indentation/marker

  if (m[5] === '' || (comp && comp[4] === '')) {
    // Empty item + Enter -> terminate the list by removing the marker.
    await suppressedEdit(editor, (b) =>
      b.delete(new vscode.Range(pos.line, indent.length, pos.line, prefixLen)),
    );
    return;
  }

  return continueSibling(editor, pos, m, prefixLen);
}

// Insert a fresh sibling below pos for the list item described by `m`, whose
// text hangs at `contentCol`. Numbered markers advance and the following
// siblings renumber; bullets and the compound prefix repeat with a fresh box.
// Text right of the cursor moves onto the new line, after the marker.
async function continueSibling(editor, pos, m, contentCol) {
  const indent = m[1],
    gap = m[3],
    checkbox = m[4] || '';
  const comp = checkbox ? null : COMPOUND_TASK_RE.exec(m[5]);
  // Numeric and letter markers count up, symbol/dash markers repeat.
  const nextBullet = advanceMarker(m[2]);

  await suppressedEdit(editor, (b) => {
    b.insert(
      pos,
      '\n' +
        indent +
        nextBullet +
        gap +
        (comp ? `${comp[1]}[ ] ` : checkbox ? '[ ] ' : ''),
    );
    // Mid-sequence Enter: the following siblings continue after the new item
    // (numbers and letters; symbols repeat and are not renumbered).
    resequenceSiblingsBelow(
      editor.document,
      b,
      pos.line + 1,
      indent.length,
      advanceMarker(nextBullet),
      contentCol,
    );
  });
}

// Shift+Enter: hanging continuation of a list item. Inside an item or one of
// its continuation lines, split at the cursor and indent the new line with
// whitespace to the item's content column - no marker, no number. Text right
// of the cursor moves down with it. Outside any list, the editor default.
async function onShiftEnterKey() {
  const fallback = () =>
    vscode.commands.executeCommand('default:type', { text: '\n' });
  const editor = vscode.window.activeTextEditor;
  if (editor?.selections.length !== 1 || !editor.selection.isEmpty)
    return fallback();

  const pos = editor.selection.active;
  const item = enclosingListItem(editor.document, pos.line);
  if (!item) return fallback();
  // Cursor still inside the marker/indentation (before the content column):
  // there is nothing to hang yet, so defer to the default newline - same
  // guard onEnterKey applies with prefixLen.
  if (pos.character < item.contentCol) return fallback();

  await suppressedEdit(editor, (b) =>
    b.insert(pos, `\n${' '.repeat(item.contentCol)}`),
  );
}

// --- Tab / Shift+Tab: nest and un-nest list items -------------------------------

// Lines covered by the current selection (or just the cursor line).
function coveredLines(editor) {
  const lines = new Set();
  for (const sel of editor.selections) {
    for (let l = sel.start.line; l <= sel.end.line; l++) lines.add(l);
  }
  return [...lines];
}

// Adaptive indent unit per CommonMark: child content aligns under the parent
// content, i.e. indent by marker + gap width ("- " -> 2, "10. " -> 4).
function indentUnitFor(match) {
  return ' '.repeat(match[2].length + match[3].length);
}

// --- Column stops for markerless continuation lines -----------------------------
//
// Tab/Shift+Tab on a line that is NOT a list item (execListItem null) does not
// shift by a fixed amount; it snaps the line's indentation onto a column stop.
// List-item lines are untouched by this path - their structural nesting and
// renumbering stay exactly as before.

function continuationStopRadius() {
  const n = vscode.workspace
    .getConfiguration('markdownWorkbench')
    .get('indent.continuationStopRadius', 5);
  return Number.isFinite(n) && n >= 0 ? n : 5;
}

// Visual column width of a leading-whitespace string, tabs expanding to the
// next multiple of tabSize.
function indentColumns(ws, tabSize) {
  let col = 0;
  for (const ch of ws)
    col = ch === '\t' ? (Math.floor(col / tabSize) + 1) * tabSize : col + 1;
  return col;
}

// Columns at which a word begins on a line (each whitespace -> non-whitespace
// transition), tab-expanded, in the same column space as the indentation.
function wordStartColumns(text, tabSize) {
  const cols = [];
  let col = 0,
    prevWs = true;
  for (const ch of text) {
    const ws = ch === ' ' || ch === '\t';
    if (!ws && prevWs) cols.push(col);
    prevWs = ws;
    col = ch === '\t' ? (Math.floor(col / tabSize) + 1) * tabSize : col + 1;
  }
  return cols;
}

// The sorted column stops for a markerless line: column 0, the indent and
// content columns of nearby list items, every word start of nearby lines (all
// within `radius` lines above and below), plus the multiples of tabSize so a
// forward step is always available.
function collectColumnStops(
  document,
  line,
  tabSize,
  radius,
  currentCol,
  exclude,
) {
  const skip = exclude || new Set([line]);
  const stops = new Set([0]);
  let maxDetected = 0;
  const lo = Math.max(0, line - radius),
    hi = Math.min(document.lineCount - 1, line + radius);
  for (let l = lo; l <= hi; l++) {
    if (skip.has(l)) continue;
    const text = document.lineAt(l).text;
    const m = execListItem(text);
    if (m) {
      const indent = indentColumns(m[1], tabSize);
      const content = indent + (contentColumn(m) - m[1].length);
      stops.add(indent);
      stops.add(content);
      maxDetected = Math.max(maxDetected, content);
    }
    for (const c of wordStartColumns(text, tabSize)) {
      stops.add(c);
      maxDetected = Math.max(maxDetected, c);
    }
  }
  const bound = Math.max(maxDetected, currentCol) + tabSize;
  for (let c = tabSize; c <= bound; c += tabSize) stops.add(c);
  return [...stops].sort((a, b) => a - b);
}

// Render `col` columns of indentation per the editor's insertSpaces/tabSize.
function makeIndent(col, tabSize, insertSpaces) {
  if (insertSpaces) return ' '.repeat(col);
  return '\t'.repeat(Math.floor(col / tabSize)) + ' '.repeat(col % tabSize);
}

// Visual indent column of a line's leading whitespace.
function lineIndentColumn(document, line, tabSize) {
  const text = document.lineAt(line).text;
  return indentColumns(text.slice(0, leadingWhitespace(text)), tabSize);
}

// The stop in `stops` a column `cur` snaps to in direction `dir` (+1 next stop
// right, -1 next stop left); `cur` itself when there is none.
function pickStop(stops, cur, dir) {
  if (dir > 0) {
    const t = stops.find((s) => s > cur);
    return t === undefined ? cur : t;
  }
  const lower = stops.filter((s) => s < cur);
  return lower.length ? lower[lower.length - 1] : cur;
}

// The column a line snaps to in direction `dir`, and its current column.
// `exclude` are lines not to read as stops (a moved block's own lines should not
// anchor each other).
function columnStopTarget(document, line, dir, tabSize, radius, exclude) {
  const cur = lineIndentColumn(document, line, tabSize);
  return {
    cur,
    target: pickStop(
      collectColumnStops(document, line, tabSize, radius, cur, exclude),
      cur,
      dir,
    ),
  };
}

// Re-indent one markerless line onto its own next column stop.
function applyColumnStop(
  document,
  b,
  line,
  dir,
  tabSize,
  insertSpaces,
  radius,
) {
  const { cur, target } = columnStopTarget(
    document,
    line,
    dir,
    tabSize,
    radius,
  );
  if (target === cur) return;
  b.replace(
    new vscode.Range(
      line,
      0,
      line,
      leadingWhitespace(document.lineAt(line).text),
    ),
    makeIndent(target, tabSize, insertSpaces),
  );
}

// Re-indent several markerless lines as a block by one common delta, preserving
// their relative indentation. The topmost line is the reference: it snaps to its
// next stop, and that delta applies to all. A left shift (Shift+Tab) is capped
// by the flattest line so nothing slides below column 0 and the shape holds. The
// block's own lines are excluded from each other's stop computation.
//
// Performance: each block line's indentation is read once into `entries`, and
// the stop set is built exactly once (for the reference line) - not implicitly
// per line on every keystroke (docs/DECISIONS.md #27).
function applyColumnStopBlock(
  document,
  b,
  lines,
  dir,
  tabSize,
  insertSpaces,
  radius,
) {
  const entries = [...lines]
    .sort((a, c) => a - c)
    .map((line) => {
      const text = document.lineAt(line).text;
      const wsLen = leadingWhitespace(text);
      return { line, wsLen, col: indentColumns(text.slice(0, wsLen), tabSize) };
    });
  const top = entries[0];
  const stops = collectColumnStops(
    document,
    top.line,
    tabSize,
    radius,
    top.col,
    new Set(entries.map((e) => e.line)),
  );
  let delta = pickStop(stops, top.col, dir) - top.col;
  if (delta < 0) {
    const flattest = entries.reduce((min, e) => Math.min(min, e.col), Infinity);
    delta = -Math.min(-delta, flattest);
  }
  if (delta === 0) return;
  for (const e of entries) {
    b.replace(
      new vscode.Range(e.line, 0, e.line, e.wsLen),
      makeIndent(e.col + delta, tabSize, insertSpaces),
    );
  }
}

// Split covered lines into list items (structural nesting) and markerless lines
// (column-stop indentation). Returns { items, markerless }.
function splitTabTargets(editor) {
  const items = [],
    markerless = [];
  for (const l of coveredLines(editor)) {
    const m = execListItem(editor.document.lineAt(l).text);
    (m ? items : markerless).push({ line: l, m });
  }
  return { items, markerless };
}

function editorTabWidth(editor) {
  return Number(editor.options?.tabSize) || 4;
}
function editorInsertSpaces(editor) {
  return !(editor.options && editor.options.insertSpaces === false);
}

async function onTabKey() {
  const editor = vscode.window.activeTextEditor;
  const fallback = () => vscode.commands.executeCommand('tab');
  if (!editor) return fallback();

  const { items, markerless } = splitTabTargets(editor);
  const lines = [...items, ...markerless].map((t) => t.line);
  if (!lines.length) return fallback();

  const tabSize = editorTabWidth(editor),
    insertSpaces = editorInsertSpaces(editor);
  const radius = continuationStopRadius();
  const custom = extraMarkersEnabled();
  await suppressedEdit(editor, (b) => {
    // A multi-line selection (markers and/or markerless lines) moves as one
    // block by a common delta - form-stable, markers never renumbered.
    if (lines.length > 1) {
      applyColumnStopBlock(
        editor.document,
        b,
        lines,
        +1,
        tabSize,
        insertSpaces,
        radius,
      );
      return;
    }
    if (markerless.length) {
      applyColumnStop(
        editor.document,
        b,
        markerless[0].line,
        +1,
        tabSize,
        insertSpaces,
        radius,
      );
      return;
    }
    // Exactly one list item: structural nesting + renumber (unchanged).
    const t = items[0],
      doc = editor.document,
      unit = indentUnitFor(t.m),
      oldBullet = t.m[2];
    const num = numericMarker(oldBullet);
    const countable =
      num ||
      (custom && isCustomBullet(oldBullet) && markerFamily(oldBullet) !== null);
    const symbol = custom && SYMBOL_MARKERS.includes(oldBullet);
    if ((countable || symbol) && !verbatimLines(doc)[t.line]) {
      // The item moves one level deeper. A symbol keeps its bullet (symbols
      // repeat, no sequence); otherwise it joins the sequence already present
      // at the deeper level (adopting that level's family), and when that level
      // is empty restarts via the markerCycle by depth (custom) or at the
      // family's first marker (native). The level it leaves closes its gap.
      const newIndent = t.m[1].length + unit.length;
      let newBullet;
      if (symbol) {
        newBullet = oldBullet;
      } else {
        const prev = previousSiblingBullet(doc, t.line, newIndent);
        if (prev && markerFamily(prev)) newBullet = advanceMarker(prev);
        else if (custom)
          newBullet =
            markerCycle()[
              nestingDepth(doc, t.line, newIndent) % markerCycle().length
            ];
        else newBullet = firstOfFamily(oldBullet);
      }
      b.replace(
        new vscode.Range(t.line, 0, t.line, t.m[1].length + t.m[2].length),
        unit + t.m[1] + newBullet,
      );
      resequenceSiblingsBelow(
        doc,
        b,
        t.line + 1,
        t.m[1].length,
        seedBullet(doc, t.line, t.m[1].length, oldBullet),
      );
    } else {
      b.insert(new vscode.Position(t.line, 0), unit);
    }
  });
}

async function onShiftTabKey() {
  const editor = vscode.window.activeTextEditor;
  const fallback = () => vscode.commands.executeCommand('outdent');
  if (!editor) return fallback();

  const { items, markerless } = splitTabTargets(editor);
  const lines = [...items, ...markerless].map((t) => t.line);
  if (!lines.length) return fallback();
  // A single top-level item with nothing else: nothing to outdent -> default.
  if (lines.length === 1 && items.length === 1 && items[0].m[1].length === 0)
    return fallback();

  const tabSize = editorTabWidth(editor),
    insertSpaces = editorInsertSpaces(editor);
  const radius = continuationStopRadius();
  const custom = extraMarkersEnabled();
  await suppressedEdit(editor, (b) => {
    // A multi-line selection moves as one block by a common delta - form-stable,
    // markers never renumbered, left shift capped so nothing crosses column 0.
    if (lines.length > 1) {
      applyColumnStopBlock(
        editor.document,
        b,
        lines,
        -1,
        tabSize,
        insertSpaces,
        radius,
      );
      return;
    }
    if (markerless.length) {
      applyColumnStop(
        editor.document,
        b,
        markerless[0].line,
        -1,
        tabSize,
        insertSpaces,
        radius,
      );
      return;
    }
    // Exactly one list item at indent > 0: structural outdent + renumber.
    const t = items[0],
      doc = editor.document,
      indent = t.m[1],
      oldBullet = t.m[2];
    const remove = indent.startsWith('\t')
      ? 1
      : Math.min(indent.length, indentUnitFor(t.m).length);
    b.delete(new vscode.Range(t.line, 0, t.line, remove));
    const num = numericMarker(oldBullet);
    const countable =
      num ||
      (custom && isCustomBullet(oldBullet) && markerFamily(oldBullet) !== null);
    const symbol = custom && SYMBOL_MARKERS.includes(oldBullet);
    // A countable item joins the target (shallower) level, adopting its family -
    // next after the preceding sibling there, or the family's first marker when
    // empty - so a `1)` moved up under an `a)` list becomes `b)`. The level it
    // leaves closes its gap, the target level continues after it. Symbols only
    // reindent.
    if (countable && !symbol && !verbatimLines(doc)[t.line]) {
      const newIndent = indent.length - remove;
      const prev = previousSiblingBullet(doc, t.line, newIndent);
      const newBullet =
        prev && markerFamily(prev)
          ? advanceMarker(prev)
          : firstOfFamily(oldBullet);
      if (newBullet !== oldBullet) {
        b.replace(
          new vscode.Range(
            t.line,
            indent.length,
            t.line,
            indent.length + oldBullet.length,
          ),
          newBullet,
        );
      }
      resequenceSiblingsBelow(
        doc,
        b,
        t.line + 1,
        indent.length,
        seedBullet(doc, t.line, indent.length, oldBullet),
      );
      resequenceSiblingsBelow(
        doc,
        b,
        t.line + 1,
        newIndent,
        advanceMarker(newBullet),
      );
    }
  });
}

// --- Ctrl+Delete / Ctrl+Backspace: join content lines across whitespace --------
//
// Two mirror-image commands, each gated on its own setting via the keybinding
// when-clause and falling back to a configurable command otherwise. They merge
// the current line with the next/previous line that has real content, deleting
// any blank or whitespace-only lines in between, and normalize the seam to
// exactly joinSpaces spaces (shared setting; 0 = no space).

function joinSpacesCount() {
  const n = vscode.workspace
    .getConfiguration('markdownWorkbench')
    .get('editing.joinSpaces', 1);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 1;
}

// Pure: the edit that merges line `rightLine` onto the end of line `leftLine`.
// Replaces everything from the left line's last visible character through the
// right line's first non-whitespace character (line break, any whitespace-only
// lines in between, both sides' seam whitespace) with the join spaces. The
// spaces are inserted only when BOTH sides have visible content; if either side
// is empty/whitespace-only (e.g. the cursor was on an empty line) no leading or
// trailing space is added - the texts meet directly. Returns the range, the
// replacement text and the resulting seam column on the left line (cursor).
function joinSeam(document, leftLine, rightLine, joinSpaces) {
  const leftText = document.lineAt(leftLine).text;
  const rightText = document.lineAt(rightLine).text;
  const leftEnd = leftText.replace(/[ \t]+$/, '').length;
  const rightWs = leadingWhitespace(rightText);
  const spaces =
    leftText.trim() !== '' && rightText.trim() !== '' ? joinSpaces : 0;
  return {
    range: new vscode.Range(leftLine, leftEnd, rightLine, rightWs),
    text: ' '.repeat(spaces),
    seam: leftEnd + spaces,
  };
}

// The first line at or beyond `from` in direction `step` (+1 down, -1 up) whose
// text has non-whitespace content; -1 if none before the document edge.
function nextContentLine(document, from, step) {
  for (let l = from; l >= 0 && l < document.lineCount; l += step) {
    if (document.lineAt(l).text.trim() !== '') return l;
  }
  return -1;
}

async function joinForwardOrFallback() {
  const editor = vscode.window.activeTextEditor;
  const fallback = () =>
    vscode.commands.executeCommand(
      vscode.workspace
        .getConfiguration('markdownWorkbench')
        .get('editing.forwardJoin.fallbackCommand', 'deleteWordRight'),
    );
  if (editor?.selections.length !== 1 || !editor.selection.isEmpty)
    return fallback();

  const pos = editor.selection.active;
  const doc = editor.document;
  const lineText = doc.lineAt(pos.line).text;
  // Trigger: cursor at the end of the visible content (only whitespace to its
  // right). An empty/whitespace-only line counts - the cursor is at its end.
  if (/\S/.test(lineText.slice(pos.character))) return fallback();
  const target = nextContentLine(doc, pos.line + 1, +1);
  if (target === -1) return fallback();

  const seam = joinSeam(doc, pos.line, target, joinSpacesCount());
  await suppressedEdit(editor, (b) => b.replace(seam.range, seam.text));
  editor.selection = new vscode.Selection(
    pos.line,
    seam.seam,
    pos.line,
    seam.seam,
  );
}

async function joinBackwardOrFallback() {
  const editor = vscode.window.activeTextEditor;
  const fallback = () =>
    vscode.commands.executeCommand(
      vscode.workspace
        .getConfiguration('markdownWorkbench')
        .get('editing.backwardJoin.fallbackCommand', 'deleteWordLeft'),
    );
  if (editor?.selections.length !== 1 || !editor.selection.isEmpty)
    return fallback();

  const pos = editor.selection.active;
  const doc = editor.document;
  const lineText = doc.lineAt(pos.line).text;
  // Trigger: cursor at the start of the visible content (at or before the first
  // non-whitespace character). An empty/whitespace-only line counts - the
  // cursor is at its start.
  if (pos.character > leadingWhitespace(lineText)) return fallback();
  const target = nextContentLine(doc, pos.line - 1, -1);
  if (target === -1) return fallback();

  const seam = joinSeam(doc, target, pos.line, joinSpacesCount());
  await suppressedEdit(editor, (b) => b.replace(seam.range, seam.text));
  editor.selection = new vscode.Selection(target, seam.seam, target, seam.seam);
}

// --- Formatting: bold, italic, code ---------------------------------------------

function escapeSnippet(s) {
  return s.replace(/[\\$}]/g, '\\$&');
}

// The selections, and for each bare cursor the word it is in - once, however
// many cursors are in it: VS Code refuses an edit whose ranges overlap.
function rangesToWrap(editor) {
  const ranges = editor.selections.filter((sel) => !sel.isEmpty);
  for (const { active } of editor.selections.filter((sel) => sel.isEmpty)) {
    const word = editor.document.getWordRangeAtPosition(active);
    if (word && !ranges.some((r) => overlaps(r, word))) ranges.push(word);
  }
  return ranges;
}

function overlaps(a, b) {
  const before = (p, q) =>
    p.line < q.line || (p.line === q.line && p.character < q.character);
  return before(a.start, b.end) && before(b.start, a.end);
}

async function toggleWrap(marker) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const doc = editor.document;

  // Empty single cursor on no word: drop markers and put the cursor inside.
  if (
    editor.selections.length === 1 &&
    editor.selection.isEmpty &&
    !doc.getWordRangeAtPosition(editor.selection.active)
  ) {
    await editor.insertSnippet(
      new vscode.SnippetString(
        `${escapeSnippet(marker)}$0${escapeSnippet(marker)}`,
      ),
    );
    return;
  }

  await editor.edit((b) => {
    for (const range of rangesToWrap(editor)) {
      const text = doc.getText(range);
      if (
        text.length >= marker.length * 2 &&
        text.startsWith(marker) &&
        text.endsWith(marker)
      ) {
        b.replace(
          range,
          text.slice(marker.length, text.length - marker.length),
        );
        continue;
      }
      // Selection sits inside existing markers -> unwrap them.
      const ext = new vscode.Range(
        range.start.translate(
          0,
          -Math.min(marker.length, range.start.character),
        ),
        range.end.translate(0, marker.length),
      );
      const extText = doc.getText(ext);
      if (extText === marker + text + marker) {
        b.replace(ext, text);
        continue;
      }
      b.replace(range, marker + text + marker);
    }
  });
}

// --- Links -----------------------------------------------------------------------

async function insertWebLink() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const text = editor.document.getText(editor.selection);
  const snippet = `[\${1:${escapeSnippet(text || 'text')}}](\${2:https://})`;
  await editor.insertSnippet(
    new vscode.SnippetString(snippet),
    editor.selection,
  );
}

async function insertFileLink() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const files = await vscode.workspace.findFiles(
    '**/*',
    '{**/node_modules/**,**/.git/**}',
    2000,
  );
  if (!files.length) {
    vscode.window.showInformationMessage('No workspace files found.');
    return;
  }
  const items = files
    .map((uri) => ({ label: vscode.workspace.asRelativePath(uri), uri }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const pick = await vscode.window.showQuickPick(items, {
    placeHolder: 'Link to file in workspace',
  });
  if (!pick) return;

  let target;
  if (editor.document.uri.scheme === 'file') {
    target = path
      .relative(path.dirname(editor.document.uri.fsPath), pick.uri.fsPath)
      .split(path.sep)
      .join('/');
  } else {
    target = pick.label.split(path.sep).join('/');
  }
  const selText = editor.document.getText(editor.selection);
  const label = selText || path.basename(pick.uri.fsPath);
  await editor.edit((b) =>
    b.replace(editor.selection, `[${label}](${target})`),
  );
}

// --- Lists (insert / convert selection) -------------------------------------------

async function insertList(kind) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const prefix = (i) =>
    kind === 'numbered' ? `${i + 1}. ` : kind === 'task' ? '- [ ] ' : '- ';

  if (editor.selection.isEmpty) {
    await editor.edit((b) => b.insert(editor.selection.active, prefix(0)));
    return;
  }
  const lines = coveredLines(editor);
  await editor.edit((b) => {
    let i = 0;
    for (const l of lines) {
      if (editor.document.lineAt(l).text.trim() === '') continue;
      b.insert(new vscode.Position(l, 0), prefix(i++));
    }
  });
}

// --- Tables ------------------------------------------------------------------------

async function insertTable() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const input = await vscode.window.showInputBox({
    prompt: 'Table size: columns x rows (data rows)',
    value: '3x2',
    validateInput: (v) =>
      /^\s*\d+\s*[xX*]\s*\d+\s*$/.test(v) ? null : 'Format: 3x2',
  });
  if (!input) return;
  const [, c, r] = /^\s*(\d+)\s*[xX*]\s*(\d+)\s*$/.exec(input);
  const cols = Math.min(20, parseInt(c, 10)),
    rows = Math.min(50, parseInt(r, 10));

  let tab = 1,
    out = '';
  const row = (cell) =>
    `| ${Array.from({ length: cols }, cell).join(' | ')} |\n`;
  out += row(() => `\${${tab++}:Header}`);
  out += row(() => '---');
  for (let i = 0; i < rows; i++) out += row(() => `$${tab++}`);
  await editor.insertSnippet(new vscode.SnippetString(out));
}

function tableRangeAt(editor) {
  const doc = editor.document;
  let start, end;
  if (!editor.selection.isEmpty) {
    start = editor.selection.start.line;
    end = editor.selection.end.line;
  } else {
    start = end = editor.selection.active.line;
    while (start > 0 && /^\s*\|/.test(doc.lineAt(start - 1).text)) start--;
    while (end < doc.lineCount - 1 && /^\s*\|/.test(doc.lineAt(end + 1).text))
      end++;
  }
  const lines = [];
  for (let l = start; l <= end; l++) {
    const text = doc.lineAt(l).text;
    if (!/^\s*\|/.test(text)) return null;
    lines.push(text);
  }
  return { start, end, lines };
}

async function reflowTableCommand(mode) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const t = tableRangeAt(editor);
  if (!t) {
    vscode.window.showInformationMessage(
      'Place the cursor inside a markdown table (lines starting with |).',
    );
    return;
  }
  const out = reflowTable(t.lines, mode).join('\n');
  const range = new vscode.Range(
    t.start,
    0,
    t.end,
    editor.document.lineAt(t.end).text.length,
  );
  await editor.edit((b) => b.replace(range, out));
}

// --- Sorting -------------------------------------------------------------------------

async function sortSelection(descending) {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.selection.isEmpty) {
    vscode.window.showInformationMessage('Select the lines to sort first.');
    return;
  }
  const start = editor.selection.start.line;
  const end = editor.selection.end.line;
  const lines = [];
  for (let l = start; l <= end; l++) lines.push(editor.document.lineAt(l).text);
  lines.sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );
  if (descending) lines.reverse();
  const range = new vscode.Range(
    start,
    0,
    end,
    editor.document.lineAt(end).text.length,
  );
  await editor.edit((b) => b.replace(range, lines.join('\n')));
}

// --- Language identifier ----------------------------------------------------------------

async function insertLanguageIdentifier(shikiLangs) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const pick = await vscode.window.showQuickPick(shikiLangs.slice().sort(), {
    placeHolder: 'Language identifier for the code fence',
  });
  if (!pick) return;
  await editor.edit((b) => b.replace(editor.selection, pick));
}

// --- Authoring menu (Alt+M) ----------------------------------------------------------------

async function authoringMenu() {
  const items = [
    { label: '$(bold) Bold', cmd: 'markdownWorkbench.formatBold' },
    { label: '$(italic) Italic', cmd: 'markdownWorkbench.formatItalic' },
    { label: '$(symbol-string) Code', cmd: 'markdownWorkbench.formatCode' },
    { label: '$(link) Link to web', cmd: 'markdownWorkbench.insertWebLink' },
    {
      label: '$(file) Link to file in workspace',
      cmd: 'markdownWorkbench.insertFileLink',
    },
    {
      label: '$(list-unordered) Bulleted list',
      cmd: 'markdownWorkbench.insertBulletedList',
    },
    {
      label: '$(list-ordered) Numbered list',
      cmd: 'markdownWorkbench.insertNumberedList',
    },
    {
      label: '$(checklist) Task list',
      cmd: 'markdownWorkbench.insertTaskList',
    },
    { label: '$(table) Insert table', cmd: 'markdownWorkbench.insertTable' },
    {
      label: '$(arrow-both) Distribute table',
      cmd: 'markdownWorkbench.distributeTable',
    },
    {
      label: '$(fold) Consolidate table',
      cmd: 'markdownWorkbench.consolidateTable',
    },
    {
      label: '$(sort-precedence) Sort selection ascending',
      cmd: 'markdownWorkbench.sortAscending',
    },
    {
      label: '$(sort-precedence) Sort selection descending',
      cmd: 'markdownWorkbench.sortDescending',
    },
    {
      label: '$(code) Insert language identifier',
      cmd: 'markdownWorkbench.insertLanguageIdentifier',
    },
  ];
  const pick = await vscode.window.showQuickPick(items, {
    placeHolder: 'Markdown authoring',
  });
  if (pick) vscode.commands.executeCommand(pick.cmd);
}

// --- Fence language completion -------------------------------------------------------------

// Suggests language identifiers while typing after ``` (or ~~~).
function registerFenceLanguageCompletion(context, shikiLangs) {
  // Bundled language ids plus the aliases shiki resolves for them.
  const langs = [
    ...new Set([
      ...shikiLangs,
      'bash',
      'sh',
      'shell',
      'zsh',
      'ps',
      'ps1',
      'batch',
      'js',
      'ts',
      'yml',
    ]),
  ].sort();

  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(
      'markdown',
      {
        provideCompletionItems(document, position) {
          const before = document
            .lineAt(position.line)
            .text.slice(0, position.character);
          const m = /^(\s*)(`{3,}|~{3,})([\w-]*)$/.exec(before);
          if (!m) return undefined;
          const replaceRange = new vscode.Range(
            position.line,
            position.character - m[3].length,
            position.line,
            position.character,
          );
          return langs.map((lang) => {
            const item = new vscode.CompletionItem(
              lang,
              vscode.CompletionItemKind.Value,
            );
            item.range = replaceRange;
            return item;
          });
        },
      },
      '`',
      '~',
    ),
  );
}

// --- Marker type propagation (document change listener) -----------------------------------------

// Only a change the user makes may pull other lines along. Undo and redo bring
// back an earlier text as it was; an edit on top would drop the redo steps. A
// file that changed on disk is taken over as it is: VS Code reports a reload and
// the first typed change alike, while the document is still clean, but only the
// typed one is followed by an event that says the document is dirty now.
let undecided = null; // last change reported while its document was clean

// The user's own change that `e` reports or settles, or null.
function typedChange(e) {
  const waiting = undecided;
  if (!e.contentChanges?.length) {
    if (waiting?.document !== e.document || !e.document.isDirty) return null;
    undecided = null;
    return waiting;
  }
  undecided = null;
  // The editing features belong to Markdown, like the key bindings: numbered
  // lines of a log, a script or a YAML file are not a list to keep in order.
  if (e.document.languageId !== 'markdown') return null;
  if (propagating || e.reason) return null; // our own edit, or undo/redo
  if (e.contentChanges.some((c) => replacesAll(c, e.document))) return null;
  if (e.document.isDirty) return e;
  undecided = e;
  return null;
}

// Whether `change` put in the whole text of `document`. VS Code reports a switch
// between LF and CRLF that way, and no single number was changed then.
function replacesAll({ range, text }, document) {
  if (!range || range.start.line || range.start.character) return false;
  return text?.length === document.getText().length;
}

// When custom markers are active and an edit changes the marker of the first
// item of a level, pull its same-level siblings to the new type. Only the first
// item of a level triggers it (changing a later item is the user overriding
// that one); the rewrite touches siblings, never children or parents.
function registerMarkerTypePropagation(context) {
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument((event) => {
      const e = typedChange(event);
      if (!e) return;
      const document = e.document;
      const custom = extraMarkersEnabled();
      // Per changed line, the earliest changed column - to tell a marker edit from
      // a content edit.
      const touched = new Map();
      for (const c of e.contentChanges) {
        if (!c.range) continue;
        const l = c.range.start.line;
        const ch = Number(c.range.start.character) || 0;
        touched.set(
          l,
          Math.min(touched.has(l) ? touched.get(l) : Infinity, ch),
        );
      }
      const edit = new vscode.WorkspaceEdit();
      let queued = 0;
      const builder = {
        replace: (range, text) => {
          queued++;
          edit.replace(document.uri, range, text);
        },
      };
      for (const [line, minChar] of touched) {
        if (line >= document.lineCount) continue;
        const m = execListItem(document.lineAt(line).text);
        if (!m) continue;
        if (custom && isFirstOfLevel(document, line, m[1].length)) {
          // Custom markers active: changing the first item of a level pulls its
          // same-level siblings to the new type and sequence.
          propagateMarkerType(document, builder, line);
        } else if (
          numericMarker(m[2]) &&
          minChar <= m[1].length + m[2].length
        ) {
          // A native number changed by hand: the following siblings continue from
          // it (Variant A - the sequence follows the input, no reset to 1). Only
          // when the edit actually touched the marker, so editing the text of a
          // line in a list that intentionally starts at e.g. 5 does not reflow it.
          resequenceSiblingsBelow(
            document,
            builder,
            line + 1,
            m[1].length,
            advanceMarker(m[2]),
          );
        }
      }
      if (queued) {
        // Suppress the echoed change event from our own edit.
        propagating = true;
        Promise.resolve(vscode.workspace.applyEdit(edit)).finally(() => {
          propagating = false;
        });
      }
    }),
  );
}

// --- Registration ------------------------------------------------------------------------------

function registerEditingCommands(context, shikiLangs) {
  registerFenceLanguageCompletion(context, shikiLangs);
  registerMarkerTypePropagation(context);
  const reg = (id, fn) =>
    context.subscriptions.push(vscode.commands.registerCommand(id, fn));
  reg('markdownWorkbench.onEnterKey', onEnterKey);
  reg('markdownWorkbench.onShiftEnterKey', onShiftEnterKey);
  reg('markdownWorkbench.onTabKey', onTabKey);
  reg('markdownWorkbench.onShiftTabKey', onShiftTabKey);
  reg('markdownWorkbench.joinForwardOrFallback', joinForwardOrFallback);
  reg('markdownWorkbench.joinBackwardOrFallback', joinBackwardOrFallback);
  reg('markdownWorkbench.formatBold', () => toggleWrap('**'));
  reg('markdownWorkbench.formatItalic', () => toggleWrap('*'));
  reg('markdownWorkbench.formatCode', () => toggleWrap('`'));
  reg('markdownWorkbench.insertWebLink', insertWebLink);
  reg('markdownWorkbench.insertFileLink', insertFileLink);
  reg('markdownWorkbench.insertBulletedList', () => insertList('bulleted'));
  reg('markdownWorkbench.insertNumberedList', () => insertList('numbered'));
  reg('markdownWorkbench.insertTaskList', () => insertList('task'));
  reg('markdownWorkbench.insertTable', insertTable);
  reg('markdownWorkbench.distributeTable', () =>
    reflowTableCommand('distribute'),
  );
  reg('markdownWorkbench.consolidateTable', () =>
    reflowTableCommand('consolidate'),
  );
  reg('markdownWorkbench.sortAscending', () => sortSelection(false));
  reg('markdownWorkbench.sortDescending', () => sortSelection(true));
  reg('markdownWorkbench.insertLanguageIdentifier', () =>
    insertLanguageIdentifier(shikiLangs),
  );
  reg('markdownWorkbench.authoringMenu', authoringMenu);
}

module.exports = {
  registerEditingCommands,
  reflowTable,
  splitRow,
  LIST_ITEM_RE,
  // Exported for tests only.
  _internal: {
    FENCE_RE,
    COMPOUND_TASK_RE,
    fenceIsUnclosed,
    isSeparatorRow,
    indentUnitFor,
    escapeSnippet,
    numericMarker,
    contentColumn,
    enclosingListItem,
    onEnterKey,
    onShiftEnterKey,
    onTabKey,
    onShiftTabKey,
    joinForwardOrFallback,
    joinBackwardOrFallback,
    joinSeam,
    sortSelection,
    toggleWrap,
    execListItem,
    advanceMarker,
    nextLetterSeq,
    propagateMarkerType,
    setPropagatingForTest: (v) => {
      propagating = v;
    },
  },
};
