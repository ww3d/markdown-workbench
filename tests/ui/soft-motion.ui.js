// What opens and closes in the preview, measured in a real Chromium with the
// transitions held still: 250 ms open, 167 ms closed, nothing with less motion.
// Needs a browser (CHROME_BIN, bench/README.md), so it runs on its own:
// pnpm run test:ui.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { buildPage, runPage } = require('../../bench/harness.js');

const driver = ['page-tools.js', 'soft-motion.driver.js']
  .map((name) => fs.readFileSync(path.join(__dirname, name), 'utf8'))
  .join('\n');

for (const reduced of [false, true]) {
  test(`what opens and closes moves ${reduced ? 'not at all with less motion' : 'softly'}`, async (t) => {
    const text = await runPage(buildPage(driver), {
      name: 'soft-motion-bench',
      args: reduced ? ['--force-prefers-reduced-motion'] : [],
    });
    assert.match(text, /^RESULT \{/, 'the page finished without an error');
    const seen = JSON.parse(text.slice('RESULT '.length));
    assert.strictEqual(seen.reduced, reduced, 'the browser took the switch');
    for (const c of seen.checks)
      await t.test(c.name, () => assert.strictEqual(c.seen, c.want));
  });
}
