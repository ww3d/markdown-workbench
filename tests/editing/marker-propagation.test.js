// Marker type propagation (document change listener): custom-marker type
// follow, native number resequencing, and the re-entrancy guard.

const { test } = require('node:test');
const assert = require('node:assert');
const {
  install,
  loadFresh,
  MockDocument,
  MockEditor,
  Range,
  Selection,
} = require('../helpers/vscode-mock');

const vscode = install();
const editing = loadFresh('src/editing/index.js');
const ctx = { subscriptions: [] };
editing.registerEditingCommands(ctx, ['powershell', 'javascript']);
const run = (id) => vscode._commands[id]();

function editorOn(text, line, character, endLine, endCharacter) {
  const doc = new MockDocument(text);
  const sel =
    endLine === undefined
      ? new Selection(line, character, line, character)
      : new Selection(line, character, endLine, endCharacter);
  const editor = new MockEditor(doc, sel);
  vscode.window.activeTextEditor = editor;
  vscode._executed.length = 0;
  return editor;
}

function change(line, character) {
  return {
    contentChanges: [
      { range: { start: { line, character }, end: { line, character } } },
    ],
  };
}

// The user's edit at a position of `doc`, which is dirty by then.
function typed(doc, line, character) {
  doc.isDirty = true;
  vscode._docChangeListener({ document: doc, ...change(line, character) });
}

test('marker type propagation listener follows a first-item change', () => {
  vscode._config['lists.extraMarkers'] = ['1)', 'a)'];
  vscode._config['lists.extraMarkersEnabled'] = true;
  vscode._applied.length = 0;
  const doc = new MockDocument('1) x\nb) y\nc) z');
  typed(doc, 0, 0);
  delete vscode._config['lists.extraMarkers'];
  delete vscode._config['lists.extraMarkersEnabled'];
  assert.deepStrictEqual(
    vscode._applied.map((o) => o.text),
    ['2)', '3)'],
  );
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
  assert.deepStrictEqual(
    vscode._applied.map((o) => o.text),
    ['6.', '7.'],
  );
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
  vscode._docChangeListener({ document: doc, ...change(0, 0) });
  assert.strictEqual(vscode._applied.length, 0, 'still clean: undecided');
  doc.isDirty = true;
  vscode._docChangeListener({ document: doc, contentChanges: [] });
  assert.deepStrictEqual(
    vscode._applied.map((o) => o.text),
    ['4.'],
  );
});

test('undo and redo of a marker change edit nothing, so no redo step is lost', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('1. a\n5. b\n9. c');
  doc.isDirty = true;
  for (const reason of [1, 2])
    vscode._docChangeListener({ document: doc, reason, ...change(0, 0) });
  assert.strictEqual(vscode._applied.length, 0);
});

test('a file that changed on disk is taken over as it is', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('3. a\n5. b\n9. c');
  vscode._docChangeListener({ document: doc, ...change(0, 0) });
  // The user's Enter on the reloaded text: an own edit makes it dirty.
  editing._internal.setPropagatingForTest(true);
  vscode._docChangeListener({ document: doc, ...change(1, 0) });
  editing._internal.setPropagatingForTest(false);
  doc.isDirty = true;
  vscode._docChangeListener({ document: doc, contentChanges: [] });
  assert.strictEqual(vscode._applied.length, 0);
});

test('a switch of the line endings, reported as the whole text, renumbers nothing', () => {
  vscode._applied.length = 0;
  const doc = new MockDocument('3. a\n5. b\n9. c');
  doc.isDirty = true;
  const range = new Range(0, 0, 2, 4);
  vscode._docChangeListener({
    document: doc,
    contentChanges: [{ range, text: doc.getText() }],
  });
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
  ]) {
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
    ]) {
      const code = [open, '1. a', before, '9. c', close];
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
  const { md } = require('../../src/render');
  const parse = md.block.parse;
  let parses = 0;
  md.block.parse = function (...args) {
    parses++;
    return parse.apply(this, args);
  };
  try {
    vscode._applied.length = 0;
    vscode._docChangeListener({
      document: doc,
      contentChanges: Array.from(
        { length: 50 },
        (_, i) => change(i * 5, 0).contentChanges[0],
      ),
    });
  } finally {
    md.block.parse = parse;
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
