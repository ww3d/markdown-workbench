// Page-level stylesheet contract (#15): the body is selectable.
import { test } from 'node:test';
import assert from 'node:assert';
import { CASCADE, sheet } from '../../helpers/css-rules.ts';
import { install, loadFresh } from '../../helpers/vscode-mock.ts';

/** The skeleton builder with a stand-in webview and extension URI. */
interface Views {
  setExtensionUri(uri: string): void;
  getWebviewHtml(webview: {
    asWebviewUri(uri: unknown): string;
    cspSource: string;
  }): string;
}

const css = sheet('page/page.css');

test('body is selectable (user-select: text)', () => {
  assert.match(css.ruleBody('body'), /user-select:\s*text/);
});

test('the custom scrollbar is in effect: scrollbar-color auto, no arrow buttons', () => {
  // VS Code injects a non-auto scrollbar-color into every webview, which disables
  // all ::-webkit-scrollbar styling; without the reset the arrow buttons return and
  // offset the thumb track against the full-height minimap rail.
  assert.match(css.text, /html\s*\{[^}]*scrollbar-color:\s*auto/);
  assert.match(css.ruleBody('::-webkit-scrollbar-button'), /display:\s*none/);
});

test('a heading named like a part of the view keeps its own look', async () => {
  // "# TOC" gets the id of the table of contents: a rule for "#toc" alone hid it.
  install();
  const views = await loadFresh<Views>('src/views/index.ts');
  views.setExtensionUri('EXT');
  const html = views.getWebviewHtml({ asWebviewUri: String, cspSource: '' });
  const ids = [...html.matchAll(/ id="([\w-]+)"/g)].map((m) => m[1]);
  assert.ok(ids.includes('toc'));
  const { selectors } = sheet(...CASCADE);
  for (const id of ids) {
    const target = new RegExp(`(^|[\\s>])#${id}(:[\\w-]+)?$`);
    for (const selector of selectors.filter((s) => target.test(s)))
      assert.match(selector, /^(body[^\s>]*>|#(toc|minimap)[^\s>]*[\s>])#/);
  }
});

test('opening takes 250 ms, closing 167 ms, less motion none, and no rule names a time of its own', () => {
  assert.match(css.ruleBody(':root'), /--dur:\s*250ms/);
  assert.match(css.ruleBody(':root'), /--dur-fast:\s*167ms/);
  assert.match(
    css.text,
    /prefers-reduced-motion:\s*reduce\)\s*\{\s*:root\s*\{\s*--dur:\s*0s;\s*--dur-fast:\s*0s;/,
  );
  assert.match(
    css.ruleBody('body.vscode-reduce-motion'),
    /--dur:\s*0s;\s*--dur-fast:\s*0s/,
    'and so does the setting of VS Code',
  );
  const times = sheet(...CASCADE)
    .text.replace(/--dur(-fast)?:[^;]*;/g, '')
    .match(/[\d.]+m?s\b/g);
  assert.deepStrictEqual(times, ['0.8s'], 'only the grace of the fold chevron');
});
