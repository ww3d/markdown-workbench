// --- Formatting: bold, italic, code; web and file link insertion ---------------
import * as vscode from 'vscode';
import path from 'node:path';

/**
 * Escape the characters `SnippetString` treats specially (`\`, `$`, `}`), so
 * arbitrary text can be embedded literally in a snippet.
 */
function escapeSnippet(s: string): string {
  return s.replace(/[\\$}]/g, '\\$&');
}

// The selections, and for each bare cursor the word it is in - once, however
// many cursors are in it: VS Code refuses an edit whose ranges overlap.
function rangesToWrap(editor: vscode.TextEditor): vscode.Range[] {
  const ranges: vscode.Range[] = editor.selections.filter(
    (sel) => !sel.isEmpty,
  );
  for (const { active } of editor.selections.filter((sel) => sel.isEmpty)) {
    const word = editor.document.getWordRangeAtPosition(active);
    if (word && !ranges.some((r) => overlaps(r, word))) ranges.push(word);
  }
  return ranges;
}

function overlaps(a: vscode.Range, b: vscode.Range): boolean {
  const before = (p: vscode.Position, q: vscode.Position) =>
    p.line < q.line || (p.line === q.line && p.character < q.character);
  return before(a.start, b.end) && before(b.start, a.end);
}

/**
 * Toggle `marker` around each selection (or the word under an empty cursor):
 * wraps unwrapped text, unwraps already-wrapped text either way round.
 */
async function toggleWrap(marker: string): Promise<void> {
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

/**
 * Insert a `[text](url)` snippet, the selection (or "text") as the label
 * placeholder and the url placeholder ready to type.
 */
async function insertWebLink(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const text = editor.document.getText(editor.selection);
  const snippet = `[\${1:${escapeSnippet(text || 'text')}}](\${2:https://})`;
  await editor.insertSnippet(
    new vscode.SnippetString(snippet),
    editor.selection,
  );
}

/**
 * Prompt for a workspace file and insert a link to it, relative to the current
 * document when it is a file-scheme document.
 */
async function insertFileLink(): Promise<void> {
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

  let target: string;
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

export { escapeSnippet, toggleWrap, insertWebLink, insertFileLink };
