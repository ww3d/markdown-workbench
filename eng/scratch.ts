// Where tests, smoke tests and benchmarks write: one folder per run under the layout's `tmp`, inside the
// repository and ignored by git, so a run leaves nothing outside it even when it is killed.

import fs from 'node:fs';
import path from 'node:path';
import { layoutPath } from './layout.ts';

/** The variable that hands the folder of a run to the processes it starts. */
const runDirVariable = 'MARKDOWN_WORKBENCH_RUN_DIR';

/**
 * The folder of this run. The first process that asks creates it, deletes it on its exit and points the temp
 * folder at it, so libraries and child processes that use `os.tmpdir()` stay inside as well.
 */
export function runDir(): string {
  const inherited = process.env[runDirVariable];
  if (inherited) return inherited;
  fs.mkdirSync(layoutPath('tmp'), { recursive: true });
  // The real path: Node and VS Code report files by it.
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(layoutPath('tmp'), 'run-')),
  );
  for (const name of [runDirVariable, 'TMPDIR', 'TMP', 'TEMP'])
    process.env[name] = dir;
  process.on('exit', () => {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch (err) {
      // Windows: a file still held by a dying process. The result of the run stands.
      console.warn(`warning: cannot remove ${dir}: ${String(err)}`);
    }
  });
  return dir;
}

/** A new, empty folder in the folder of this run; `prefix` says whose it is. */
export function scratchDir(prefix: string): string {
  return fs.mkdtempSync(path.join(runDir(), prefix));
}
