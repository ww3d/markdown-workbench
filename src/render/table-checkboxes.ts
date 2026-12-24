// Checkboxes inside table cells: "[ ]" / "[x]" in a td becomes a clickable
// checkbox. A table row is a single source line that can hold several
// checkboxes, so each one carries the row line plus its occurrence index on
// that line for the surgical toggle. The index counts every "[ ]" / "[x]" of
// the source line, also those that are no checkbox (code, a link's text, an
// escaped or HTML one), so the toggle finds the place by counting alone.
import type { MarkdownIt, StateInline, Token } from 'markdown-it';

/** A checkbox inside a table cell: "[ ]" or "[x]" (global, so reset lastIndex before reuse). */
const CELL_BOX_RE: RegExp = /\[( |x|X)\]/g;

// Offsets of the boxes in an inline token's source, per its children array: the
// tokens carry no positions. Last in the inline chain, so it only sees a "["
// that no other rule (link, escape, code, HTML) took; it never consumes one.
const boxOffsets = new WeakMap<readonly Token[], number[]>();
function recordBoxOffset(state: StateInline, silent: boolean): boolean {
  if (silent || state.src[state.pos] !== '[') return false;
  if (!/^\[[ xX]\]$/.test(state.src.slice(state.pos, state.pos + 3)))
    return false;
  const offsets = boxOffsets.get(state.tokens);
  if (offsets) offsets.push(state.pos);
  else boxOffsets.set(state.tokens, [state.pos]);
  return false;
}

/** markdown-it core rule: turn "[ ]" / "[x]" in body cells into checkboxes with row line and index. */
function tableCheckboxPlugin(md: MarkdownIt): void {
  md.inline.ruler.push('box-offsets', recordBoxOffset);
  md.core.ruler.after('inline', 'table-checkboxes', (state) => {
    let rowLine: number | null = null;
    let rowIdx = 0; // occurrences on the source line before the current cell
    let inCell = false;
    for (const token of state.tokens) {
      if (token.type === 'tr_open') {
        rowLine = token.map ? token.map[0] : null;
        rowIdx = 0;
      } else if (token.type === 'td_open') {
        inCell = true;
      } // th excluded: header cells stay literal (documented contract)
      else if (token.type === 'td_close' || token.type === 'th_close') {
        inCell = false;
      } else if (
        token.type === 'inline' &&
        inCell &&
        rowLine !== null &&
        token.children
      ) {
        const out: Token[] = [];
        const written = [...token.content.matchAll(CELL_BOX_RE)];
        const offsets = (boxOffsets.get(token.children) ?? []).values();
        let k = -1; // index in `written` of the box converted last
        const nextIndex = () => {
          const at = offsets.next().value;
          do k++;
          while (k < written.length && written[k]?.index !== at);
          return rowIdx + k;
        };
        for (const [i, child] of token.children.entries()) {
          // The text of a bare address is the address, "[x]" in it included.
          const before = token.children[i - 1];
          const address =
            before?.type === 'link_open' && before.info === 'auto';
          if (
            address ||
            child.type !== 'text' ||
            !CELL_BOX_RE.test(child.content)
          ) {
            out.push(child);
            continue;
          }
          CELL_BOX_RE.lastIndex = 0;
          let last = 0;
          for (const m of child.content.matchAll(CELL_BOX_RE)) {
            if (m.index > last) {
              const t = new state.Token('text', '', 0);
              t.content = child.content.slice(last, m.index);
              out.push(t);
            }
            const checked = m[1]?.toLowerCase() === 'x';
            const box = new state.Token('html_inline', '', 0);
            box.content =
              '<input type="checkbox" class="cell-task"' +
              (checked ? ' checked' : '') +
              ' data-line="' +
              rowLine +
              '" data-idx="' +
              nextIndex() +
              '" tabindex="-1">';
            out.push(box);
            last = m.index + m[0].length;
          }
          if (last < child.content.length) {
            const t = new state.Token('text', '', 0);
            t.content = child.content.slice(last);
            out.push(t);
          }
        }
        token.children = out;
        rowIdx += written.length;
      }
    }
    return true;
  });
}

export { CELL_BOX_RE, tableCheckboxPlugin };
