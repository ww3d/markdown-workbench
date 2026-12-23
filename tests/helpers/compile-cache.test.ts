// The preload turns Node's compile cache on for every test process and puts it under the
// layout's obj folder; without it every test file re-parses the sources it imports.
import { test } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import pkg from '../../package.json' with { type: 'json' };
import { layoutPath, repoRoot } from '../../eng/layout.ts';

test('the test preload enables the compile cache under the layout', {
  skip: process.env.NODE_DISABLE_COMPILE_CACHE !== undefined,
}, () => {
  // Asked in a process of its own without coverage: Node keeps the cache off while it collects
  // coverage, so under the coverage gate this process has none. Empty instead of left out,
  // because Node hands the variable down to every child that does not set it. The unit run's own
  // variable goes, or the cache would be on without the preload.
  const { NODE_COMPILE_CACHE: _unitRun, ...inherited } = process.env;
  const env = { ...inherited, NODE_V8_COVERAGE: '' };
  const preload = new URL('./setup.ts', import.meta.url).href;
  const r = spawnSync(
    process.execPath,
    [
      `--import=${preload}`,
      '--print',
      "require('node:module').getCompileCacheDir()",
    ],
    { encoding: 'utf8', env },
  );
  assert.strictEqual(r.status, 0, r.stderr);
  const dir = r.stdout.trim();
  assert.ok(
    dir.startsWith(layoutPath('compileCache')),
    `${dir} is not under ${layoutPath('compileCache')}`,
  );
});

test('the unit run starts its test processes with the compile cache of the layout', () => {
  // The runner does not run the preload itself; only an environment it inherits reaches the
  // processes it starts before their first module.
  const envFile = /--env-file=(\S+)/.exec(pkg.scripts.test)?.[1];
  assert.ok(envFile, 'pnpm test reads an env file');
  const text = fs.readFileSync(path.join(repoRoot, envFile), 'utf8');
  const value = /^NODE_COMPILE_CACHE=(.+)$/m.exec(text)?.[1];
  assert.ok(value, `${envFile} sets NODE_COMPILE_CACHE`);
  // The file names the default root; a moved root is passed by the orchestrator as the variable itself,
  // which wins over the file (tests/eng/build.test.ts pins that).
  assert.strictEqual(
    path.resolve(repoRoot, value),
    layoutPath('compileCache', {}),
  );
});
