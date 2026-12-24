// Marker type propagation (document change listener): custom-marker type
// follow, native number resequencing, and the re-entrancy guard.

import { test } from 'node:test';
import assert from 'node:assert';
import {
  defined,
  install,
  loadFresh,
  MockDocument,
  MockEditor,
  Range,
  Selection,
} from '../helpers/vscode-mock.ts';
import type { MockContext } from '../helpers/vscode-mock.ts';
import { nth } from '../helpers/nth.ts';

const vscode = install();
// The editing entry point as this suite uses it; with the mock context in place of a vscode.ExtensionContext.
interface Editing {
  registerEditingCommands(context: MockContext, shikiLangs: string[]): void;
  _internal: { setPropagatingForTest(v: boolean): void };
}
const editing = await loadFresh<Editing>('src/editing/index.ts');
const ctx: MockContext = { subscriptions: [] };
editing.registerEditingCommands(ctx, ['powershell', 'javascript']);
// Any markdown-it instance leads to the block parser class all of them share.
const { md } = await loadFresh<typeof import('../../src/render/parser.ts')>(
  'src/render/parser.ts',
);
const run = (id: string) =>
  defined(defined(vscode._commands, 'commands')[id], `command ${id}`)();

function editorOn(text: string, line: number, character: number) {
  const doc = new MockDocument(text);
  const sel = new Selection(line, character, line, character);
  const editor = new MockEditor(doc, sel);
  vscode.window.activeTextEditor = editor;
  return editor;
}

function change(line: number, character: number) {
  return {
    contentChanges: [
      { range: { start: { line, character }, end: { line, character } } },
    ],
  };
}

// Deliver a change event to the registered document listener.
function report(doc: MockDocument, event: object) {
  defined(
    vscode._docChangeListener,
    'document change listener',
  )({
    document: doc,
    ...event,
  });
}

// The user's edit at a position of `doc`, which is dirty by then.
function typed(doc: MockDocument, line: number, character: number) {
  doc.isDirty = true;
  report(doc, change(line, character));
}

// The replacement texts of the workspace edits applied so far.
const appliedTexts = () =>
  vscode._applied.map((o) => (o.kind === 'delete' ? undefined : o.text));

test('marker type propagation listener follows a first-item change', () => {
  vscode._config['lists.extraMarkers'] = ['1)', 'a)'];
  vscode._config['lists.extraMarkersEnabled'] = true;
  vscode._applied.length = 0;
  const doc = new MockDocument('1) x\nb) y\nc) z');
  typed(doc, 0, 0);
  delete vscode._config['lists.extraMarkers'];
  delete vscode._config['lists.extraMarkersEnabled'];
  assert.deepStrictEqual(appliedTexts(), ['2)', '3)']);
});

test('marker type propagation listener stays quiet when no markers are enabled', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('a) x\nb) y'); // custom markers, not recognized when off
  typed(doc, 0, 0);
  assert.strictEqual(vscode._applied.length, 0);
});

test('manual native number change renumbers the following siblings (no reset)', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('1. a\n5. b\n3. c\n4. d'); // user typed 2.->5.
  typed(doc, 1, 0);
  // 5. stays; the following continue from it -> 6, 7 (line0 1. untouched).
  assert.deepStrictEqual(appliedTexts(), ['6.', '7.']);
});

test('editing a line body does not reflow an intentionally non-sequential list', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('1. a\n5. b\n6. c');
  // change in the text (character past the marker), marker untouched
  typed(doc, 0, 3);
  assert.strictEqual(vscode._applied.length, 0);
});

test('the re-entrancy guard suppresses the listener during our own edits', () => {
  vscode._applied.length = 0;
  editing._internal.setPropagatingForTest(true);
  const doc = new MockDocument('1. a\n5. b\n6. c');
  typed(doc, 1, 0);
  editing._internal.setPropagatingForTest(false);
  assert.strictEqual(vscode._applied.length, 0);
});

test('the first typed change renumbers once VS Code reports the document as dirty', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('3. a\n5. b');
  report(doc, change(0, 0));
  assert.strictEqual(vscode._applied.length, 0, 'still clean: undecided');
  doc.isDirty = true;
  report(doc, { contentChanges: [] });
  assert.deepStrictEqual(appliedTexts(), ['4.']);
});

test('undo and redo of a marker change edit nothing, so no redo step is lost', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('1. a\n5. b\n9. c');
  doc.isDirty = true;
  for (const reason of [1, 2]) report(doc, { reason, ...change(0, 0) });
  assert.strictEqual(vscode._applied.length, 0);
});

test('a file that changed on disk is taken over as it is', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('3. a\n5. b\n9. c');
  report(doc, change(0, 0));
  // The user's Enter on the reloaded text: an own edit makes it dirty.
  editing._internal.setPropagatingForTest(true);
  report(doc, change(1, 0));
  editing._internal.setPropagatingForTest(false);
  doc.isDirty = true;
  report(doc, { contentChanges: [] });
  assert.strictEqual(vscode._applied.length, 0);
});

test('a switch of the line endings, reported as the whole text, renumbers nothing', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('3. a\n5. b\n9. c');
  doc.isDirty = true;
  const range = new Range(0, 0, 2, 4);
  report(doc, { contentChanges: [{ range, text: doc.getText() }] });
  assert.strictEqual(vscode._applied.length, 0);
});

test('numbered lines of a file that is no Markdown stay as they are', () => {
  vscode._applied.length = 0;
  for (const languageId of ['plaintext', 'python', 'yaml', 'csharp']) {
    const doc = new MockDocument('3. a\n5. b\n9. c');
    doc.languageId = languageId;
    typed(doc, 0, 0);
  }
  assert.strictEqual(vscode._applied.length, 0);
});

test('numbered lines in code, HTML and front matter are never renumbered', async () => {
  for (const [open, close] of [
    ['```', '```'],
    ['<pre>', '</pre>'],
    ['---', '---'],
  ] as const) {
    const text = [open, '3. a', '9. b', close];
    vscode._applied.length = 0;
    typed(new MockDocument(text.join('\n')), 1, 0);
    assert.strictEqual(vscode._applied.length, 0, `typed number in ${open}`);
    const editor = editorOn(text.join('\n'), 1, 4);
    await run('markdownWorkbench.onEnterKey');
    assert.deepStrictEqual(
      editor.document.lines,
      [open, '3. a', '4. ', '9. b', close],
      `Enter in ${open}`,
    );
    for (const [key, before, after] of [
      ['onTabKey', '7. b', '   7. b'],
      ['onShiftTabKey', '   7. b', '7. b'],
    ] as const) {
      const code: string[] = [open, '1. a', before, '9. c', close];
      const { document } = editorOn(code.join('\n'), 2, 6);
      await run(`markdownWorkbench.${key}`);
      code[2] = after;
      assert.deepStrictEqual(document.lines, code, `${key} in ${open}`);
    }
  }
});

test('many changed lists in one event parse the document once', () => {
  const doc = new MockDocument('3. a\n9. b\n\ntext\n\n'.repeat(50));
  doc.isDirty = true;
  const blockParser = Object.getPrototypeOf(md.block);
  const parse = blockParser.parse;
  let parses = 0;
  blockParser.parse = function (...args: unknown[]) {
    parses++;
    return Reflect.apply(parse, this, args);
  };
  try {
    vscode._applied.length = 0;
    report(doc, {
      contentChanges: Array.from({ length: 50 }, (_, i) =>
        nth(change(i * 5, 0).contentChanges, 0),
      ),
    });
  } finally {
    blockParser.parse = parse;
  }
  assert.strictEqual(vscode._applied.length, 50);
  assert.strictEqual(parses, 1);
});

test('custom markers in a code block keep their type', () => {
  vscode._config['lists.extraMarkers'] = ['1)', 'a)'];
  vscode._config['lists.extraMarkersEnabled'] = true;
  vscode._applied.length = 0;
  typed(new MockDocument('```\n1) x\nb) y\n```'), 1, 0);
  delete vscode._config['lists.extraMarkers'];
  delete vscode._config['lists.extraMarkersEnabled'];
  assert.strictEqual(vscode._applied.length, 0);
});
