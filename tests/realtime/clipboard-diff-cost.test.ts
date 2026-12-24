// What the clipboard diff may cost on hostile input: these bounds are measured, so they run alone.
import { test } from 'node:test';
import assert from 'node:assert';
import { alignStyle } from '../../src/clipboard-diff/style.ts';
import { placeholderRule } from '../../src/clipboard-diff/unwrap.ts';

/** CPU milliseconds (user and system) this process spends in `fn`; load elsewhere does not count. */
function cpuMs(fn: () => void): number {
  const start = process.cpuUsage();
  fn();
  const used = process.cpuUsage(start);
  return (used.user + used.system) / 1000;
}

/** Median of three runs, so one run that met a garbage collection or a busy core does not decide. */
function medianCpuMs(fn: () => void): number {
  const runs = Array.from({ length: 3 }, () => cpuMs(fn)).sort((a, b) => a - b);
  return runs[1] ?? 0;
}

test('code spans and inline HTML are masked in linear time', () => {
  const t = Date.now();
  alignStyle(`${'`'.repeat(20000)} _a_ ${'<'.repeat(20000)}\n`, {
    bullet: null,
    emphasis: '*',
    strong: null,
    table: null,
  });
  assert.ok(Date.now() - t < 1000, `took ${Date.now() - t} ms`);
});

test('placeholder checks stay fast on a very long line (no backtracking)', () => {
  const lines = [
    ' '.repeat(100000),
    `${' '.repeat(100000)}x`,
    `<!--${' '.repeat(100000)}`,
  ];
  const t = Date.now();
  for (const l of lines) assert.strictEqual(placeholderRule(l), null);
  assert.ok(Date.now() - t < 50, `took ${Date.now() - t} ms`);
});

test('the fallback stays linear: a large candidate with many bad blocks finishes fast', () => {
  const parts = [];
  for (let p = 0; p < 40; p++) {
    parts.push(`- pair ${p} first`, `* pair ${p} second`);
    for (let f = 0; f < 20; f++) parts.push(`Filler ${p}-${f} _x_ prose.`);
  }
  const text = `${parts.join('\n')}\n`;
  const profile = { bullet: '-', emphasis: '*', strong: null, table: null };
  // CPU time of this process, not the wall clock: other work on the machine does not count.
  // The one timed run is also the checked one; a cold run only counts against the bound.
  let r = { changed: 0, text };
  const cpu = cpuMs(() => {
    r = alignStyle(text, profile);
  });
  assert.ok(cpu < 3000, `took ${cpu.toFixed(0)} ms of CPU`);
  assert.ok(r.changed > 0 && !r.text.includes('_x_'));
});

test('the fallback stays linear on a long list of alternating bullets', () => {
  const build = (n: number) =>
    `${Array.from({ length: n }, (_, i) => `${i % 2 ? '*' : '-'} item ${i}`).join('\n')}\n`;
  const time = (n: number) => {
    const text = build(n);
    return medianCpuMs(() =>
      alignStyle(text, {
        bullet: '-',
        emphasis: null,
        strong: null,
        table: null,
      }),
    );
  };
  time(500); // warm-up
  const small = time(1000);
  const large = time(4000);
  // Four times the lines: about four times the work when linear, sixteen when quadratic.
  assert.ok(
    large < small * 8,
    `1000 lines ${small.toFixed(0)} ms, 4000 lines ${large.toFixed(0)} ms of CPU`,
  );
});
