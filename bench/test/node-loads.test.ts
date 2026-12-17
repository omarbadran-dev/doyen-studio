import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The tests run through vitest's own compiler, which accepts some TypeScript that Node's built-in
// type stripping rejects. Doyen runs on Node directly, so every file must parse there too.
const PLUGIN = path.resolve(import.meta.dirname, '..', '..', 'plugin');
const files = ['check', 'cli', 'hooks'].flatMap((dir) =>
  readdirSync(path.join(PLUGIN, dir))
    .filter((name) => name.endsWith('.ts'))
    .map((name) => path.join(PLUGIN, dir, name)),
);

describe('every plugin file loads on Node itself', () => {
  // `node --check` does not run the TypeScript parse, so it passes files the loader rejects;
  // Node's own stripping function is the same parser the loader uses.
  it.each(files.map((f) => [path.relative(PLUGIN, f), f]))('%s', (_name, file) => {
    expect(() => stripTypeScriptTypes(readFileSync(file, 'utf8'))).not.toThrow();
  });

  it('the CLI starts', () => {
    const out = spawnSync(process.execPath, [path.join(PLUGIN, 'bin', 'doyen'), 'help'], {
      encoding: 'utf8',
    });
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('doyen — senior web-engineering habits');
  });
});
