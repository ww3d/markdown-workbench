import * as vscode from 'vscode';

import { CHECKBOX_RE, checkboxBoxPos } from '../markdown/syntax.ts';

/**
 * Flip the nth "[ ]"/"[x]" occurrence on a source line (table cells). Counts
 * every occurrence, as the renderer does when it numbers the checkboxes.
 */
function applyCellToggle(
  document: vscode.TextDocument,
  lineNo: number,
  idx: number,
  checked: boolean,
): void {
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

/**
 * Flip the single character inside [ ] / [x] on each given line.
 * One WorkspaceEdit -> all toggles happen in parallel and form a single undo step.
 */
function applyToggle(
  document: vscode.TextDocument,
  lines: readonly number[],
  checked: boolean,
): void {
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

export { CHECKBOX_RE, applyCellToggle, applyToggle };
