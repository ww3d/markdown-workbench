// HTML of the document that would act on the view instead of being shown in it.

/**
 * Take out what acts on the view, before the tree goes on screen.
 * A refresh, a form or an image map navigates the view away, which leaves an
 * error page (VS Code only takes over the click on an <a>). An element with a
 * name takes the place of the document's own member of that name: after
 * <img name="createElement"> no render works any more. A form does the same with
 * the names of its fields, so its content moves into a plain element; a range
 * reads it without asking the form itself.
 */
export function disarmHtml(root: HTMLElement): void {
  for (const el of root.querySelectorAll('meta[http-equiv]')) el.remove();
  for (const el of root.querySelectorAll('area')) el.removeAttribute('href');
  for (const el of root.querySelectorAll('img, embed, iframe, object')) {
    el.removeAttribute('name');
    if (el.tagName === 'OBJECT') el.removeAttribute('id'); // named by its id too
  }
  for (const form of root.querySelectorAll('form')) {
    const plain = document.createElement('div');
    const range = document.createRange();
    range.selectNodeContents(form);
    plain.appendChild(range.extractContents());
    range.selectNode(form);
    range.deleteContents();
    range.insertNode(plain);
  }
}
