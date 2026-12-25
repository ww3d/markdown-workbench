// Runs in the page, before soft-motion.driver.js: sends the preview what the host
// sends, holds transitions still and reads what is on the screen.
/* global raf */
(() => {
  const checks = [];
  const check = (name, seen, want) =>
    checks.push({
      name,
      seen: JSON.stringify(seen),
      want: JSON.stringify(want),
    });

  const send = (data) =>
    window.dispatchEvent(new MessageEvent('message', { data }));
  const mode = (toc, side = 'right') =>
    send({
      type: 'config',
      maxWidth: '980px',
      minimap: { enabled: true, side, size: 'fit', scale: 1 },
      toc: { enabled: true, mode: toc },
      breadcrumb: { enabled: true },
      stickyScroll: { enabled: true },
    });
  const frames = async (n) => {
    for (let i = 0; i < n; i++) await raf();
  };

  const css = (el, name) => getComputedStyle(el).getPropertyValue(name);
  const opacity = (el) => Number(Number(css(el, 'opacity')).toFixed(2));
  const offset = (el) =>
    Math.abs(parseFloat(css(el, 'translate').split(' ')[1] ?? 0));
  const height = (el) => Math.round(el.getBoundingClientRect().height);
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.right, r.bottom];
  };
  const hit = (el) => {
    const [left, top, right, bottom] = box(el);
    return el.contains(
      document.elementFromPoint((left + right) / 2, (top + bottom) / 2),
    );
  };

  const moves = (...els) => els.flatMap((el) => el.getAnimations());
  /** The different durations of what moves; [] when nothing does. */
  const lasts = (...els) => [
    ...new Set(moves(...els).map((a) => a.effect.getTiming().duration)),
  ];
  const hold = (time, ...els) => {
    for (const a of moves(...els)) {
      a.pause();
      a.currentTime = time;
    }
  };
  const finish = (...els) => {
    for (const a of moves(...els)) a.finish();
  };

  window.tools = {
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
  };
})();
