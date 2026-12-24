// Runs in the page (soft-motion.ui.ts): opens and closes everything that opens and
// closes, and looks at it at given times (page-tools.js).
/* global report */
const {
  checks,
  check,
  send,
  mode,
  frames,
  css,
  opacity,
  offset,
  height,
  box,
  hit,
  moves,
  lasts,
  hold,
  finish,
} = window.tools;
const { scrollWindowTo } = window.__mw; // bench/webview-internals.ts
const byId = (id) => document.getElementById(id);
const breadcrumb = byId('breadcrumb');
const dropdown = byId('breadcrumb-dropdown');
const stickyScroll = byId('sticky-scroll');
const tocPanel = byId('toc');
const tocList = byId('toc-list');
const tocFab = byId('toc-fab');
const tocBackdrop = byId('toc-backdrop');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const popups = [
  {
    name: 'picker',
    els: [dropdown],
    open: () => breadcrumb.querySelector('.breadcrumb-seg:last-child').click(),
    close: () =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
    // The edges it is placed by; the other two follow from its text.
    edges: ([left, top]) => [left, top],
  },
  {
    name: 'overlay',
    els: [tocPanel, tocBackdrop],
    open: () => tocFab.click(),
    close: () => tocBackdrop.click(),
    edges: ([left, , right, bottom]) => [left, right, bottom],
  },
];

function opensAndCloses({ name, els, open, close, edges }) {
  const [el] = els;
  open();
  check(
    `${name}: opens in 250 ms`,
    els.map((e) => lasts(e)),
    els.map(() => [250]),
  );
  hold(0, ...els);
  check(
    `${name}: starts invisible, 6 px off`,
    [opacity(el), offset(el)],
    [0, 6],
  );
  check(`${name}: takes a click from the first frame on`, hit(el), true);
  hold(60, ...els);
  const half = opacity(el);
  check(`${name}: is on its way after 60 ms`, half > 0 && half < 1, true);
  finish(...els);
  const place = box(el);
  const text = el.textContent;
  check(
    `${name}: ends visible`,
    [opacity(el), css(el, 'translate')],
    [1, 'none'],
  );
  check(
    `${name}: stands on whole pixels`,
    edges(place),
    edges(place).map(Math.round),
  );

  close();
  check(
    `${name}: closes in 167 ms`,
    els.map((e) => lasts(e)),
    els.map(() => [167]),
  );
  hold(0, ...els);
  check(
    `${name}: closing starts where it is`,
    [opacity(el), box(el)],
    [1, place],
  );
  check(`${name}: keeps its text while it fades out`, el.textContent, text);
  check(`${name}: takes no click while it closes`, hit(el), false);
  hold(60, ...els);
  check(
    `${name}: moves on its way out`,
    offset(el) > 0 && offset(el) < 6,
    true,
  );
  finish(...els);
  check(`${name}: is gone afterwards`, css(el, 'display'), 'none');
}

function turnsRound({ name, els, open, close }) {
  const [el] = els;
  open();
  hold(60, ...els);
  const up = opacity(el);
  close();
  hold(0, ...els);
  check(`${name}: closing half-way does not jump`, opacity(el), up);
  hold(20, ...els);
  const down = opacity(el);
  open();
  hold(0, ...els);
  check(`${name}: opening again does not jump`, opacity(el), down);
  finish(...els);
  check(`${name}: and ends open`, [opacity(el), hit(el)], [1, true]);
  close();
  finish(...els);
}

function opensAndClosesAtOnce({ name, els, open, close }) {
  const [el] = els;
  open();
  check(
    `${name}: open at once`,
    [lasts(...els), opacity(el), hit(el)],
    [[], 1, true],
  );
  close();
  check(
    `${name}: closed at once`,
    [lasts(...els), css(el, 'display')],
    [[], 'none'],
  );
}

/** The place of the overlay, and the view getting wide and narrow with it open. */
function overlayAndRail() {
  tocFab.click();
  finish(tocPanel, tocBackdrop);
  const [left, top] = box(tocFab);
  const panel = box(tocPanel);
  check(
    'overlay: in line with its button, 8 px above',
    [panel[0], panel[3]],
    [left, top - 8],
  );
  const state = () => [lasts(tocPanel), css(tocPanel, 'display')];
  mode('rail');
  check('overlay to rail: at once', state(), [[], 'flex']);
  mode('fab');
  check('rail to closed overlay: does not flash up', state(), [[], 'none']);
  mode('fab', 'left');
  tocFab.click();
  finish(tocPanel, tocBackdrop);
  const [x, , right] = box(tocPanel);
  check('overlay on the right: the same', [x % 1, right], [0, box(tocFab)[2]]);
  mode('rail');
  finish(tocBackdrop);
}

const branch = (id) => {
  const link = tocList.querySelector(`.toc-link[data-id="${id}"]`);
  return {
    toggle: () => link.querySelector('.toc-gutter').click(),
    arrow: link.querySelector('.toc-twistie'),
    list: link.parentElement.querySelector('.toc-sublist-wrap'),
  };
};

/** A branch of the table of contents, by hand (off the active path). */
function branchByHand() {
  const { toggle, arrow, list } = branch('s3');
  const times = () => [lasts(list), lasts(arrow)];
  check('branch: starts closed', height(list), 0);
  toggle();
  check(
    'branch: opens in 250 ms, its arrow too',
    times(),
    reduced ? [[], []] : [[250], [250]],
  );
  finish(list, arrow);
  const full = height(list);
  check('branch: ends open', full > 0, true);
  toggle();
  check(
    'branch: closes in 167 ms, its arrow too',
    times(),
    reduced ? [[], []] : [[167], [167]],
  );
  hold(40, list);
  const down = height(list);
  check('branch: is on its way after 40 ms', down > 0 && down < full, !reduced);
  toggle();
  hold(0, list);
  check(
    'branch: opening again does not jump',
    height(list),
    reduced ? full : down,
  );
  finish(list, arrow);
}

/** Scrolling on to section 2, folded: its branch and all arrows at once. */
async function byScrolling() {
  const { list } = branch('s2');
  const row = () => stickyScroll.querySelector('.sticky-row');
  document.querySelector('#s2 .mw-fold-toggle').click();
  check(
    'by scrolling: starts closed, in section 1',
    [height(list), row().dataset.id],
    [0, 's1'],
  );
  window.scrollTo(0, document.getElementById('s2').offsetTop - 30);
  await frames(3);
  const arrows = document.querySelectorAll('.toc-twistie, .sticky-twistie');
  check(
    'by scrolling: open, in section 2',
    [height(list) > 0, row().dataset.id],
    [true, 's2'],
  );
  check('by scrolling: nothing moves', lasts(list, ...arrows), []);
  row().querySelector('.sticky-gutter').click();
  check(
    'sticky row: a click turns its arrow in 250 ms',
    lasts(row().querySelector('.sticky-twistie')),
    reduced ? [] : [250],
  );
}

/** Folding a section: its arrow turns, its text goes at once. */
function section() {
  const heading = document.getElementById('s3');
  const arrow = heading.querySelector('.mw-fold-toggle');
  const text = heading.nextElementSibling;
  const turn = () =>
    moves(arrow)
      .filter((a) => a.transitionProperty === 'transform')
      .map((a) => a.effect.getTiming().duration);
  arrow.click();
  check(
    'section: folds at once',
    [lasts(text), css(text, 'display')],
    [[], 'none'],
  );
  check('section: its arrow turns in 167 ms', turn(), reduced ? [] : [167]);
  finish(arrow);
  arrow.click();
  check(
    'section: unfolds at once',
    [lasts(text), css(text, 'display')],
    [[], 'block'],
  );
  check(
    'section: its arrow turns back in 250 ms',
    turn(),
    reduced ? [] : [250],
  );
}

/** A click in the table of contents glides there; with less motion it is there. */
async function jump() {
  window.scrollTo(0, 0);
  await frames(1);
  scrollWindowTo(600, true);
  check(
    'jump: is there at once only with less motion',
    scrollY === 600,
    reduced,
  );
}

(async () => {
  const words = `<p>${'word '.repeat(400)}</p>`;
  const chapter = (n) =>
    `<h1 id="s${n}" data-line="${n * 10}">Section ${n}</h1><p>text</p>
     <h2 id="s${n}a" data-line="${n * 10 + 2}">Part a</h2>${words}
     <h2 id="s${n}b" data-line="${n * 10 + 5}">Part b</h2>${words}`;
  mode('fab');
  send({ type: 'render', html: [1, 2, 3, 4].map(chapter).join('') });
  await frames(2);
  window.scrollTo(0, 40);
  await frames(2);

  for (const popup of popups) {
    if (reduced) opensAndClosesAtOnce(popup);
    else {
      opensAndCloses(popup);
      turnsRound(popup);
    }
  }
  overlayAndRail();
  branchByHand();
  await byScrolling();
  section();
  await jump();
  report(JSON.stringify({ reduced, checks }));
})();
