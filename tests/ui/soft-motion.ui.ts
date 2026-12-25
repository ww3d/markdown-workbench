// What opens and closes in the preview, measured in a real Chromium with the
// transitions held still: 250 ms open, 167 ms closed, nothing with less motion.
// Needs a browser (CHROME_BIN, bench/README.md), so it runs on its own:
// pnpm run test:ui.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { buildPage, runPage } from '../../bench/harness.ts';

/** What the driver reports: every check with the value seen and the one wanted, as JSON text. */
interface Report {
  readonly reduced: boolean;
  readonly checks: readonly {
    readonly name: string;
    readonly seen: string;
    readonly want: string;
  }[];
}

const driver = ['page-tools.js', 'soft-motion.driver.js']
  .map((name) => fs.readFileSync(path.join(import.meta.dirname, name), 'utf8'))
  .join('\n');

for (const reduced of [false, true]) {
  test(`what opens and closes moves ${reduced ? 'not at all with less motion' : 'softly'}`, async (t) => {
    const { text } = await runPage(await buildPage(driver), {
      name: 'soft-motion',
      quiet: true,
      // Both said outright: the browser would take them from the machine's own settings.
      args: [
        reduced
          ? '--force-prefers-reduced-motion'
          : '--force-prefers-no-reduced-motion',
        '--enable-smooth-scrolling',
      ],
    });
    assert.match(text, /^RESULT \{/, 'the page finished without an error');
    const seen: Report = JSON.parse(text.slice('RESULT '.length));
    assert.strictEqual(seen.reduced, reduced, 'the browser took the switch');
    assert.ok(seen.checks.length > 0);
    for (const c of seen.checks)
      await t.test(c.name, () => assert.strictEqual(c.seen, c.want));
  });
}
