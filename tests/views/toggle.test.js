// Source mutation paths: list toggles (uniform multi-select, single undo
// step) and table cell toggles (nth occurrence, as the renderer counts them).
const { test } = require('node:test');
const assert = require('node:assert');
const { install, loadFresh, MockDocument } = require('../helpers/vscode-mock');

const vscode = install();
const { _internal } = loadFresh('src/views/index.js');
const { md } = loadFresh('src/render/index.js');
const { applyToggle, applyCellToggle } = _internal;

function freshDoc(text) {
  vscode._applied.length = 0;
  return new MockDocument(text);
}

test('applyToggle flips a single open box to checked', () => {
  const doc = freshDoc('- [ ] task');
  applyToggle(doc, [0], true);
  assert.strictEqual(vscode._applied.length, 1);
  assert.strictEqual(vscode._applied[0].text, 'x');
  assert.strictEqual(vscode._applied[0].range.start.character, 3);
});

test('applyToggle sets a uniform state across mixed lines in one edit', () => {
  const doc = freshDoc('- [ ] a\n- [x] b\n- [ ] c');
  applyToggle(doc, [0, 1, 2], true);
  assert.strictEqual(
    vscode._applied.length,
    3,
    'one WorkspaceEdit, three ops, single undo step',
  );
  for (const op of vscode._applied) assert.strictEqual(op.text, 'x');
});

test('applyToggle skips lines that are no task items', () => {
  const doc = freshDoc('- [ ] a\nplain text');
  applyToggle(doc, [0, 1], true);
  assert.strictEqual(vscode._applied.length, 1);
});

test('applyToggle handles numbered and nested markers', () => {
  const doc = freshDoc('1. [ ] a\n  - [x] b');
  applyToggle(doc, [0, 1], false);
  assert.strictEqual(vscode._applied.length, 2);
  for (const op of vscode._applied) assert.strictEqual(op.text, ' ');
});

test('applyToggle on a compound line changes exactly the box character', () => {
  const doc = freshDoc('1. - [ ] foo');
  applyToggle(doc, [0], true);
  assert.strictEqual(vscode._applied.length, 1);
  assert.strictEqual(vscode._applied[0].text, 'x');
  assert.strictEqual(vscode._applied[0].range.start.character, 6); // inside "[ ]"
  assert.strictEqual(vscode._applied[0].range.end.character, 7);
});

test('applyToggle handles a nested dash-led compound line', () => {
  const doc = freshDoc('  - 1. [x] b');
  applyToggle(doc, [0], false);
  assert.strictEqual(vscode._applied.length, 1);
  assert.strictEqual(vscode._applied[0].range.start.character, 8);
});

test('applyToggle flips a task item with an empty label', () => {
  const doc = freshDoc('8. [ ]');
  applyToggle(doc, [0], true);
  assert.strictEqual(vscode._applied.length, 1);
  assert.strictEqual(vscode._applied[0].range.start.character, 4);
});

// The text after a click on every task checkbox the preview draws for `text`.
function clickTasks(text) {
  const lines = [...md.render(text, {}).matchAll(/<li[^>]*class="task[^>]*>/g)]
    .map(([tag]) => /data-line="(\d+)"/.exec(tag)[1])
    .map(Number);
  const doc = freshDoc(text);
  applyToggle(doc, lines, true);
  doc._apply(vscode._applied);
  return doc.getText();
}

test('a click on a task works behind quote markers and several list markers', () => {
  assert.strictEqual(
    clickTasks(
      '> - [ ] a\n>   - [ ] b\n\n> > 1. [ ] c\n\n- - - [ ] d\n\n- > - [ ] e',
    ),
    '> - [x] a\n>   - [x] b\n\n> > 1. [x] c\n\n- - - [x] d\n\n- > - [x] e',
  );
});

test('a list item draws no checkbox where a click would find none', () => {
  for (const text of ['- `[ ]` code', '-\n  [ ] next line', '- [ ]<b>x</b>'])
    assert.ok(!md.render(text, {}).includes('type="checkbox"'), text);
});

test('applyCellToggle flips the nth bracket on a row line', () => {
  const line = '| app | [x] | [ ] |';
  const doc = freshDoc(line);
  applyCellToggle(doc, 0, 1, true);
  assert.strictEqual(vscode._applied.length, 1);
  assert.strictEqual(
    vscode._applied[0].range.start.character,
    line.lastIndexOf('[ ]') + 1,
  );
});

// Renders a table whose only row is `row`, clicks each of its checkboxes and
// returns the source columns the clicks change.
function clickedColumns(row, after = '') {
  const text = `| a | b |\n|---|---|\n${row}\n${after}`;
  const boxes = md
    .render(text, {})
    .matchAll(/class="cell-task"[^>]*data-line="(\d+)" data-idx="(\d+)"/g);
  return [...boxes].map(([, line, idx]) => {
    const doc = freshDoc(text);
    applyCellToggle(doc, Number(line), Number(idx), true);
    return vscode._applied[0]?.range.start.character;
  });
}

test('a click on a table checkbox ignores brackets inside code spans', () => {
  const row = '| git `[ ]` [x] | [ ] |';
  assert.deepStrictEqual(clickedColumns(row), [
    row.indexOf('[x]') + 1,
    row.lastIndexOf('[ ]') + 1,
  ]);
});

test('a click on a table checkbox never changes a bracket that is no checkbox', () => {
  for (const cell of [
    '[x](http://e.x)',
    '[ ](http://e.x)',
    '![x](a.png)',
    '[x][r]',
    '\\[ ]',
    '&#91; ]',
    '<b title="[ ]">t</b>',
    '<!-- [ ] -->',
    'https://e.x/[x]',
    '<https://e.x/[x]>',
    '``a ` [ ] b``',
    'a \\| `[ ]`',
  ]) {
    const row = `| ${cell} | [ ] |`;
    assert.deepStrictEqual(
      clickedColumns(row, '\n[r]: http://e.x'),
      [row.lastIndexOf('[ ]') + 1],
      row,
    );
  }
});

test('a click on a table checkbox finds one in emphasis, a link text, escaped backticks and after an address', () => {
  const row = '| *[ ]* [a [ ]](u) \\`[ ]\\` http://e.x [ ] | [x] |';
  assert.deepStrictEqual(
    clickedColumns(row),
    [...row.matchAll(/\[[ x]\]/g)].map((m) => m.index + 1),
  );
});

test('applyCellToggle is a no-op for out-of-range lines and indices', () => {
  const doc = freshDoc('| a | [ ] |');
  applyCellToggle(doc, 5, 0, true);
  applyCellToggle(doc, 0, 9, true);
  assert.strictEqual(vscode._applied.length, 0);
});
