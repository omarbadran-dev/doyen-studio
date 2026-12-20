import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { runClaudeItself } from '../chat/itself.ts';

test('it runs in the folder, passes the arguments on, and returns the exit code', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'doyen-itself-'));
  const script = path.join(dir, 'stand-in.mjs');
  writeFileSync(
    script,
    "import { writeFileSync } from 'node:fs';\nwriteFileSync('seen.json', JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2) }));\nprocess.exit(7);\n",
  );
  const code = await runClaudeItself(dir, ['--resume'], {
    program: process.execPath,
    before: [script],
  });
  assert.equal(code, 7);
  const seen = JSON.parse(
    (await import('node:fs')).readFileSync(path.join(dir, 'seen.json'), 'utf8'),
  );
  assert.deepEqual(seen.args, ['--resume']);
  // realpath: on macOS the temporary folder is a link (/var is /private/var).
  assert.equal(realpathSync(seen.cwd).toLowerCase(), realpathSync(dir).toLowerCase());
});

test('a program that is not there is reported, with exit code 1', async () => {
  assert.equal(await runClaudeItself(process.cwd(), [], { program: 'doyen-no-such-program' }), 1);
});
