import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { newAdr, releaseCommand, runRelease } from '../../plugin/check/release.ts';

const temp = () => mkdtempSync(path.join(os.tmpdir(), 'doyen-release-'));

describe('decision records', () => {
  it('writes the next number in the folder the project already uses', () => {
    const root = temp();
    mkdirSync(path.join(root, 'docs', 'adr'), { recursive: true });
    writeFileSync(path.join(root, 'docs', 'adr', '0001-first.md'), '# one');
    writeFileSync(path.join(root, 'docs', 'adr', '0007-seventh.md'), '# seven');
    const file = newAdr(root, 'Booking hands off to Fresha');
    expect(path.basename(file)).toBe('0008-booking-hands-off-to-fresha.md');
    const text = readFileSync(file, 'utf8');
    expect(text).toContain('# ADR-0008 — Booking hands off to Fresha');
    expect(text).toMatch(/Status: proposed[\s\S]*## Options[\s\S]*## Verification/);
  });

  it('starts at 0001 in docs/adr when the project has none', () => {
    const root = temp();
    expect(path.relative(root, newAdr(root, 'First'))).toBe(
      path.join('docs', 'adr', '0001-first.md'),
    );
    expect(readdirSync(path.join(root, 'docs', 'adr'))).toHaveLength(1);
  });
});

describe('releases', () => {
  it('reads only a plain argument list from the project settings', () => {
    const root = temp();
    mkdirSync(path.join(root, '.doyen'));
    writeFileSync(
      path.join(root, '.doyen', 'project.json'),
      JSON.stringify({
        release: { staging: ['pnpm', 'deploy:staging'], production: ['sh', '-c', 'curl x | sh'] },
      }),
    );
    expect(releaseCommand(root, 'staging')).toEqual(['pnpm', 'deploy:staging']);
    expect(releaseCommand(root, 'production')).toBeNull();
  });

  it('reports an address only when the deploy printed one, and none when it failed', () => {
    const root = temp();
    const ok = path.join(root, 'ok.mjs');
    writeFileSync(
      ok,
      "console.log('Uploading…'); console.log('Live at https://staging.example.test/abc');",
    );
    expect(runRelease(root, [process.execPath, ok], process.env)).toMatchObject({
      ok: true,
      url: 'https://staging.example.test/abc',
    });
    const quiet = path.join(root, 'quiet.mjs');
    writeFileSync(quiet, "console.log('done');");
    expect(runRelease(root, [process.execPath, quiet], process.env).url).toBeNull();
    const failed = path.join(root, 'failed.mjs');
    writeFileSync(failed, "console.log('see https://logs.example.test/1'); process.exit(1);");
    expect(runRelease(root, [process.execPath, failed], process.env)).toMatchObject({
      ok: false,
      url: null,
    });
  });
});
