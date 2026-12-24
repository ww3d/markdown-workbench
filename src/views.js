// Workbench view machinery shared by both entry modes (WebviewPanel preview
// and CustomTextEditorProvider): the webview HTML skeleton (loading the
// webview script/style as real media assets), render + bidirectional
// scroll-sync wiring, configuration resolution, and the surgical toggle paths
// that mirror every checkbox change into the source file.

const vscode = require('vscode');
const crypto = require('node:crypto');
const { md, activePosts } = require('./render');
const { CHECKBOX_RE, checkboxBoxPos } = require('./markdown/syntax');

// Tab/panel title prefix for every workbench view (single constant: both the
// preview panel and the custom editor read it, so it is defined once).
const TAB_TITLE_PREFIX = 'Workbench: ';

// Extension root, set in activate; used for the tab icon and the webview
// media assets (script/style URIs, localResourceRoots).
let extensionUri = null;
function setExtensionUri(uri) {
  extensionUri = uri;
}

function workbenchIconPath() {
  return {
    light: vscode.Uri.joinPath(extensionUri, 'media', 'workbench-light.svg'),
    dark: vscode.Uri.joinPath(extensionUri, 'media', 'workbench-dark.svg'),
  };
}

// Document uri of the currently active workbench custom editor (for
// markdownWorkbench.reopenAsSource when invoked without a uri argument).
let activeCustomDocUri = null;
function getActiveCustomDocUri() {
  return activeCustomDocUri;
}

// Scroll-position handoff between source editor and workbench views:
// pendingInitialScroll carries the editor's top line into a freshly opened
// view; lastKnownTopLine tracks the current top line per document (updated
// from both sync directions) for the way back to the source.
const pendingInitialScroll = new Map(); // uri string -> line
const lastKnownTopLine = new Map(); // uri string -> line
// Last value actually pushed in each sync direction, per document, so a
// sub-threshold change does not trigger another revealRange / scrollTo. The
// webview already coalesces its 'scrolled' posts to ~30Hz; these drop the
// residual redundant host work (a big source file lagged at ~60Hz otherwise).
const lastRevealedLine = new Map(); // uri string -> line last revealed in the editor
const lastPostedScrollTo = new Map(); // uri string -> line last posted to the webview
const SYNC_LINE_DELTA = 0.25; // fractional-line change below which a sync is skipped

// Render env passed to markdown-it: the custom-marker preview options. Read per
// render so a settings change takes effect on the next re-render (the
// markdownWorkbench config-change listener re-renders via post(), so these apply
// live without reopening the view).
function configuredRenderEnv() {
  const cfg = vscode.workspace.getConfiguration('markdownWorkbench');
  return {
    markdownWorkbench: {
      renderExtraMarkers: cfg.get('lists.renderExtraMarkers', false),
      extraMarkers: cfg.get('lists.extraMarkers', []),
    },
  };
}

// Resolve the configured view options (content width + minimap behavior).
function configuredViewConfig() {
  const cfg = vscode.workspace.getConfiguration('markdownWorkbench');
  return {
    maxWidth: cfg.get('preview.maxWidth') === 'narrow' ? '72ch' : '980px',
    // Explicit fallbacks: right after an in-place extension update the
    // contributed settings schema may not be active yet and get() would
    // return undefined - which must never disable the minimap.
    minimap: {
      enabled: cfg.get('minimap.enabled', true),
      size: cfg.get('minimap.size', 'proportional'),
      showSlider: cfg.get('minimap.showSlider', 'mouseover'),
      side: cfg.get('minimap.side', 'right'),
    },
    // Preview readability knobs (#25 follow-up). Same defensive defaults as
    // the minimap: the contributed schema may be inactive right after an
    // in-place update, and the defaults must reproduce the #25 behavior.
    textSelection: cfg.get('preview.textSelection', true),
    taskBatchSelect: cfg.get('preview.taskBatchSelect', 'checkbox'),
    taskRowTextCursor: cfg.get('preview.taskRowTextCursor', false),
    // Table-of-contents navigation (#32). Same defensive defaults - undefined
    // (schema not yet active after an in-place update) must never disable the
    // TOC or force a mode; the webview merges over its own defaults too. The
    // rail side is derived in the webview from minimap.side (opposite side),
    // so it is deliberately not part of this config.
    toc: {
      enabled: cfg.get('toc.enabled', true),
      mode: cfg.get('toc.mode', 'auto'),
    },
    // Top-bar navigation (#33): the breadcrumb and the sticky-scroll stack, both
    // consumers of the same scroll-spy. Independent toggles, same defensive
    // defaults as the minimap/TOC - undefined (schema not yet active after an
    // in-place update) must never disable a bar; the webview merges over its own
    // defaults too.
    breadcrumb: {
      enabled: cfg.get('breadcrumb.enabled', true),
    },
    stickyScroll: {
      enabled: cfg.get('stickyScroll.enabled', true),
    },
  };
}

// Fractional top line of an editor, like the built-in preview: line number
// plus how far the viewport top has progressed into that (wrapped) line.
function getVisibleLine(editor) {
  if (!editor.visibleRanges.length) return undefined;
  const firstVisiblePosition = editor.visibleRanges[0].start;
  const lineNumber = firstVisiblePosition.line;
  const line = editor.document.lineAt(lineNumber);
  const progress = firstVisiblePosition.character / (line.text.length + 2);
  return lineNumber + progress;
}

// Reveal a fractional line: the fraction is encoded as a character offset
// into the line, which AtTop positions proportionally (built-in technique).
function scrollEditorToLine(line, editor) {
  line = Math.max(0, line);
  const sourceLine = Math.floor(line);
  if (sourceLine >= editor.document.lineCount) {
    const last = editor.document.lineCount - 1;
    editor.revealRange(
      new vscode.Range(last, 0, last, 0),
      vscode.TextEditorRevealType.AtTop,
    );
    return;
  }
  const fraction = line - sourceLine;
  const text = editor.document.lineAt(sourceLine).text;
  const start = Math.floor(fraction * text.length);
  editor.revealRange(
    new vscode.Range(sourceLine, start, sourceLine + 1, 0),
    vscode.TextEditorRevealType.AtTop,
  );
}

function captureScrollPosition(uri) {
  const target = uri.toString();
  const editor = vscode.window.visibleTextEditors.find(
    (e) => e.document.uri.toString() === target,
  );
  if (editor) {
    const line = getVisibleLine(editor);
    if (line !== undefined) pendingInitialScroll.set(target, line);
  }
}

function revealLastKnownLine(editor) {
  const line = lastKnownTopLine.get(editor.document.uri.toString());
  if (line != null) scrollEditorToLine(line, editor);
}

class WorkbenchEditorProvider {
  resolveCustomTextEditor(document, webviewPanel) {
    // Like the built-in "Open as Preview": the tab gets the view's icon and
    // title instead of the plain file icon (preview.ts sets iconPath/title
    // for both its static and dynamic previews).
    webviewPanel.iconPath = workbenchIconPath();
    webviewPanel.title =
      TAB_TITLE_PREFIX + (document.uri.path.split('/').pop() || 'Untitled');
    activeCustomDocUri = document.uri;
    webviewPanel.onDidChangeViewState((e) => {
      if (e.webviewPanel.active) activeCustomDocUri = document.uri;
    });
    wireWebview(document, webviewPanel, /* closeWithDocument: */ false);
  }
}

// Shared wiring for both the custom editor and the side preview:
// render, document change updates, bidirectional scroll sync, toggles.
function wireWebview(document, webviewPanel, closeWithDocument) {
  webviewPanel.webview.options = {
    enableScripts: true,
    // The webview script/style ship as media assets; scope the webview to
    // that folder so asWebviewUri can load them.
    localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')],
  };
  webviewPanel.webview.html = getWebviewHtml(webviewPanel.webview);

  const post = () => {
    webviewPanel.webview.postMessage({
      type: 'render',
      version: document.version,
      html: md.render(document.getText(), configuredRenderEnv()),
    });
  };
  // A toggle names a source line, and a table checkbox its place on it, as the
  // view knows them. While a render is under way the view is behind the document;
  // a toggle that may hit another place by now is dropped.
  let linesMovedAt = 0; // document version that last added or removed a line
  const editedAt = new Map(); // line -> version that last edited it, since then
  const noteChanges = (changes) => {
    if (changes.some(movesLines)) {
      linesMovedAt = document.version;
      editedAt.clear();
      return;
    }
    for (const c of changes)
      if (!flipsBox(c)) editedAt.set(c.range.start.line, document.version);
  };

  const subs = [];
  activePosts.add(post);
  subs.push({ dispose: () => activePosts.delete(post) });

  // Re-highlight when the user switches between dark/light themes.
  subs.push(vscode.window.onDidChangeActiveColorTheme(() => post()));

  subs.push(
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === document.uri.toString()) {
        noteChanges(e.contentChanges || []);
        post();
      }
    }),
  );

  const postConfig = () => {
    // documentUri rides the config message so the webview can persist it via
    // setState; the preview panel serializer reads it back to restore the panel
    // after a VS Code restart (the custom editor restores without it).
    webviewPanel.webview.postMessage(
      Object.assign(
        { type: 'config', documentUri: document.uri.toString() },
        configuredViewConfig(),
      ),
    );
  };
  subs.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('markdownWorkbench')) {
        postConfig();
        post(); // render-relevant settings (renderExtraMarkers/extraMarkers) apply live
      }
    }),
  );

  // In preview mode, close the panel when the source document is closed.
  if (closeWithDocument) {
    subs.push(
      vscode.workspace.onDidCloseTextDocument((doc) => {
        if (doc.uri.toString() === document.uri.toString()) {
          webviewPanel.dispose();
        }
      }),
    );
  }

  // --- Scroll sync (bidirectional, with echo suppression) ---
  let suppressEditorEvents = 0;

  subs.push(
    vscode.window.onDidChangeTextEditorVisibleRanges((e) => {
      if (e.textEditor.document.uri.toString() !== document.uri.toString())
        return;
      const line = getVisibleLine(e.textEditor);
      if (line === undefined) return;
      const key = document.uri.toString();
      lastKnownTopLine.set(key, line);
      if (Date.now() < suppressEditorEvents) return;
      const prev = lastPostedScrollTo.get(key);
      if (prev !== undefined && Math.abs(line - prev) < SYNC_LINE_DELTA) return; // sub-threshold: skip
      lastPostedScrollTo.set(key, line);
      webviewPanel.webview.postMessage({ type: 'scrollTo', line });
    }),
  );

  webviewPanel.onDidDispose(() => {
    for (const s of subs) s.dispose();
  });

  webviewPanel.webview.onDidReceiveMessage((msg) => {
    if (msg.type === 'toggle') {
      if (msg.version < linesMovedAt) return;
      applyToggle(document, msg.lines, msg.checked);
    } else if (msg.type === 'toggleCell') {
      if (msg.version < linesMovedAt) return;
      if (msg.version < editedAt.get(msg.line)) return;
      applyCellToggle(document, msg.line, msg.idx, msg.checked);
    } else if (msg.type === 'scrolled') {
      // Webview was scrolled by the user -> reveal the same line in any
      // visible text editor of this document. Suppress the resulting
      // visible-range events so they don't bounce back. The reveal itself is
      // delta-gated so a sub-line change does not call revealRange again
      // (suppression + lastKnownTopLine still update every message).
      const key = document.uri.toString();
      lastKnownTopLine.set(key, msg.line);
      suppressEditorEvents = Date.now() + 200;
      const prev = lastRevealedLine.get(key);
      if (prev !== undefined && Math.abs(msg.line - prev) < SYNC_LINE_DELTA)
        return;
      lastRevealedLine.set(key, msg.line);
      for (const editor of vscode.window.visibleTextEditors) {
        if (editor.document.uri.toString() === key) {
          scrollEditorToLine(msg.line, editor);
        }
      }
    } else if (msg.type === 'ready') {
      postConfig(); // before render so the layout is right for the initial scroll
      post();
      // Jump to the position the source editor was scrolled to when the
      // view was opened (the built-in preview does the same). Messages are
      // processed in order, so the render has built the DOM by then.
      const key = document.uri.toString();
      const initialLine = pendingInitialScroll.get(key);
      pendingInitialScroll.delete(key);
      if (initialLine != null && initialLine > 0) {
        webviewPanel.webview.postMessage({
          type: 'scrollTo',
          line: initialLine,
        });
      }
    }
  });
}

// Whether a content change adds or removes a line break.
function movesLines({ range, text }) {
  return range.start.line !== range.end.line || /[\r\n]/.test(text);
}

// Whether a content change is the size of a toggle: one character for a box
// content. It leaves every checkbox of the line where it is.
function flipsBox({ range, text }) {
  const length = range.end.character - range.start.character;
  return length === 1 && /^[ xX]$/.test(text);
}

// Flip the nth "[ ]"/"[x]" occurrence on a source line (table cells). Counts
// every occurrence, as the renderer does when it numbers the checkboxes.
function applyCellToggle(document, lineNo, idx, checked) {
  if (lineNo < 0 || lineNo >= document.lineCount) return;
  const text = document.lineAt(lineNo).text;
  const re = /\[( |x|X)\]/g;
  let i = 0;
  for (const m of text.matchAll(re)) {
    if (i++ === idx) {
      const edit = new vscode.WorkspaceEdit();
      edit.replace(
        document.uri,
        new vscode.Range(lineNo, m.index + 1, lineNo, m.index + 2),
        checked ? 'x' : ' ',
      );
      vscode.workspace.applyEdit(edit);
      return;
    }
  }
}

// Flip the single character inside [ ] / [x] on each given line.
// One WorkspaceEdit -> all toggles happen in parallel and form a single undo step.
function applyToggle(document, lines, checked) {
  const edit = new vscode.WorkspaceEdit();
  for (const lineNo of lines) {
    if (lineNo < 0 || lineNo >= document.lineCount) continue;
    const text = document.lineAt(lineNo).text;
    const m = CHECKBOX_RE.exec(text);
    if (!m) continue;
    const bracketContentPos = checkboxBoxPos(m);
    edit.replace(
      document.uri,
      new vscode.Range(
        lineNo,
        bracketContentPos,
        lineNo,
        bracketContentPos + 1,
      ),
      checked ? 'x' : ' ',
    );
  }
  vscode.workspace.applyEdit(edit);
}

// --- Webview HTML skeleton ---------------------------------------------------

// The webview runs untrusted-looking but author-owned content. The script is
// gated by a per-load nonce; styles/images come from the webview origin only.
function makeNonce() {
  return crypto
    .randomBytes(16)
    .toString('base64')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 24);
}

// Slim skeleton that loads the real media/webview.css and media/webview.js via
// webview.asWebviewUri. Both files ship in the vsix and run in the webview, so
// they are not part of the extension-host bundle.
function getWebviewHtml(webview) {
  const nonce = makeNonce();
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'media', 'webview.js'),
  );
  // Vendored morphdom (like codicon.ttf): the preview morphs the rendered DOM on
  // each update instead of replacing innerHTML, so a content edit preserves scroll
  // and selection. Loaded before webview.js so its global is ready at first render.
  const morphdomUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'media', 'morphdom.js'),
  );
  const styleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'media', 'webview.css'),
  );
  const csp = [
    "default-src 'none'",
    // http: is kept alongside https:/data: so remote images in user markdown
    // keep loading as they did before (the inline view had no CSP at all).
    `img-src ${webview.cspSource} https: http: data:`,
    // 'unsafe-inline' is required for styles: Shiki emits per-token colors as
    // inline style="color:..." attributes in the rendered HTML (injected via
    // innerHTML), and the rendered markdown may carry inline styles too. The
    // script stays nonce-gated; only styles are relaxed.
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    // The vendored codicon.ttf (the native VS Code twistie glyph) is loaded via
    // asWebviewUri, so only the webview origin needs to be allowed for fonts.
    `font-src ${webview.cspSource}`,
    `script-src 'nonce-${nonce}'`,
  ].join('; ');
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<link rel="stylesheet" href="${styleUri}">
</head>
<body>
<nav id="breadcrumb" aria-label="Breadcrumb" tabindex="-1"></nav>
<div id="sticky-scroll" aria-hidden="true"></div>
<div id="breadcrumb-dropdown" role="menu" tabindex="-1"></div>
<div id="content"></div>
<div id="minimap"><div id="minimap-content"></div><div id="minimap-slider"></div></div>
<nav id="toc" aria-label="Table of contents"><div id="toc-title">On this page</div><ol id="toc-list"></ol></nav>
<button id="toc-fab" type="button" aria-label="Table of contents" aria-expanded="false" aria-controls="toc" title="Table of contents" tabindex="-1"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M2 3.5h3v1H2v-1zM7 3.5h7v1H7v-1zM2 7.5h3v1H2v-1zM7 7.5h7v1H7v-1zM2 11.5h3v1H2v-1zM7 11.5h7v1H7v-1z"/></svg></button>
<div id="toc-backdrop"></div>
<div class="hint">Click = toggle &middot; Ctrl+Click = select &middot; Shift+Click = select range &middot; toggle inside selection = toggle all &middot; Esc = clear selection</div>
<script nonce="${nonce}" src="${morphdomUri}"></script>
<script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}

module.exports = {
  CHECKBOX_RE,
  TAB_TITLE_PREFIX,
  setExtensionUri,
  getActiveCustomDocUri,
  workbenchIconPath,
  configuredViewConfig,
  captureScrollPosition,
  revealLastKnownLine,
  scrollEditorToLine,
  WorkbenchEditorProvider,
  wireWebview,
  applyToggle,
  applyCellToggle,
  getWebviewHtml,
  // Exported for tests only.
  _internal: {
    CHECKBOX_RE,
    configuredViewConfig,
    getVisibleLine,
    scrollEditorToLine,
    applyToggle,
    applyCellToggle,
    getWebviewHtml,
  },
};
