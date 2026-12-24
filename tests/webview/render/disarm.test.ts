// HTML in the document that acts on the view is taken out before the render.
import { test } from 'node:test';
import assert from 'node:assert';
import { startWebview } from '../../helpers/webview-dom.ts';

function htmlElement(tagName: string, attrs: Record<string, string>) {
  const el = {
    tagName,
    attrs: { ...attrs },
    removed: false,
    removeAttribute: (name: string) => delete el.attrs[name],
    remove: () => {
      el.removed = true;
    },
  };
  return el;
}

test('HTML that acts on the view is taken out before the render', async () => {
  const r = await startWebview();
  const refresh = htmlElement('META', { 'http-equiv': 'refresh' });
  const area = htmlElement('AREA', { href: 'http://e.x' });
  const named = ['IMG', 'EMBED', 'IFRAME', 'OBJECT'].map((tag) =>
    htmlElement(tag, { name: 'createElement', id: 'body' }),
  );
  // A field named "removeAttribute" hides the form's method: touching any
  // member of the form fails.
  const form = new Proxy(
    {},
    {
      get(_, member) {
        throw new Error(`the form was asked for ${String(member)}`);
      },
    },
  );
  const found: Record<string, readonly unknown[]> = {
    'meta[http-equiv]': [refresh],
    area: [area],
    'img, embed, iframe, object': named,
    form: [form],
  };
  const create = r.document.createElement;
  const created: unknown[] = [];
  r.document.createElement = (tag) => {
    const el = create(tag);
    el.querySelectorAll = (s) => found[s] ?? [];
    created.push(el);
    return el;
  };
  const steps: unknown[] = [];
  Object.assign(r.document, {
    createRange: () => ({
      selectNodeContents: (el: unknown) => steps.push(['inside', el === form]),
      extractContents: () => 'fields',
      selectNode: (el: unknown) => steps.push(['whole', el === form]),
      deleteContents: () => steps.push(['delete']),
      insertNode: (el: unknown) => steps.push(['insert', el === created[1]]),
    }),
  });
  const morph = Reflect.get(globalThis, 'morphdom');
  let stepsBeforeRender = -1;
  Reflect.set(globalThis, 'morphdom', () => {
    stepsBeforeRender = steps.length;
  });
  try {
    r.send({ type: 'render', html: '<form>' });
  } finally {
    Reflect.set(globalThis, 'morphdom', morph);
  }
  assert.strictEqual(stepsBeforeRender, 4, 'taken out, then shown');
  assert.ok(refresh.removed);
  assert.ok(!('href' in area.attrs));
  assert.ok(named.every((el) => !('name' in el.attrs)));
  assert.deepStrictEqual(
    named.filter((el) => !('id' in el.attrs)).map((el) => el.tagName),
    ['OBJECT'],
  );
  assert.deepStrictEqual(steps, [
    ['inside', true],
    ['whole', true],
    ['delete'],
    ['insert', true],
  ]);
});
