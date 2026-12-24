// Whether a click names a place in the document that has moved since the view was
// rendered. A toggle names a source line, and a table checkbox its place on it, as the
// view knows them. While a render is under way the view is behind the document; a
// toggle that may hit another place by now is dropped.

import type * as vscode from 'vscode';

/** What one view's toggles are checked against. */
export interface OutdatedLines {
  /** Record the content changes that led to the document's current version. */
  note(changes: readonly vscode.TextDocumentContentChangeEvent[]): void;
  /** Whether lines were added or removed after `version`. */
  lines(version: number | undefined): boolean;
  /** Whether that is so, or `line` itself was edited after `version`. */
  row(version: number | undefined, line: number): boolean;
}

/** Track the edits of `document` for the toggles of one view. */
export function trackOutdatedLines(
  document: vscode.TextDocument,
): OutdatedLines {
  let linesMovedAt = 0; // document version that last added or removed a line
  const editedAt = new Map<number, number>(); // line -> version that last edited it, since then
  const lines = (version: number | undefined) =>
    version !== undefined && version < linesMovedAt;
  return {
    note(changes) {
      if (changes.some(movesLines)) {
        linesMovedAt = document.version;
        editedAt.clear();
        return;
      }
      for (const c of changes)
        if (!flipsBox(c)) editedAt.set(c.range.start.line, document.version);
    },
    lines,
    row: (version, line) =>
      lines(version) ||
      (version !== undefined && version < (editedAt.get(line) ?? 0)),
  };
}

// Whether a content change adds or removes a line break.
function movesLines({
  range,
  text,
}: vscode.TextDocumentContentChangeEvent): boolean {
  return range.start.line !== range.end.line || /[\r\n]/.test(text);
}

// Whether a content change is the size of a toggle: one character for a box
// content. It leaves every checkbox of the line where it is.
function flipsBox({
  range,
  text,
}: vscode.TextDocumentContentChangeEvent): boolean {
  const length = range.end.character - range.start.character;
  return length === 1 && /^[ xX]$/.test(text);
}
