const vscode = require('vscode');

const { CHECKBOX_RE, checkboxBoxPos } = require('../markdown/syntax');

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

module.exports = { CHECKBOX_RE, applyCellToggle, applyToggle };
