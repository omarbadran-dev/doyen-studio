import { existsSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Browser, findBrowser } from '../../plugin/check/cdp.ts';
import { controlFindings, controlStates } from '../../plugin/check/controls.ts';
import { serve } from '../../plugin/check/serve.ts';

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  button, a, input { display: block; min-height: 48px; margin: 12px; padding: 0 16px; font-size: 16px; }
  .live { background: #0b6b3a; color: #fff; border: 0; }
  .live:hover { background: #095c32; } .live:active { background: #063d21; transform: scale(0.98); }
  .dead { background: #eee; border: 1px solid #999; outline: none; }
  .dead:hover, .dead:active, .dead:focus { background: #eee; }
</style></head><body><main><h1>Controls</h1>
<button class="live" type="button">Book now</button>
<button class="live" type="button">Book again</button>
<button class="dead" type="button">Silent</button>
<input type="email" aria-label="Email" placeholder="you@example.com">
<button class="live" type="button" disabled>Not yet</button>
</main></body></html>`;

describe.skipIf(!findBrowser())('control states', () => {
  it('captures each distinct control in every state and notices one that never changes', async () => {
    const site = mkdtempSync(path.join(os.tmpdir(), 'doyen-controls-'));
    const out = mkdtempSync(path.join(os.tmpdir(), 'doyen-controls-out-'));
    writeFileSync(path.join(site, 'index.html'), PAGE);
    const served = await serve(site);
    const browser = new Browser(findBrowser()!);
    try {
      const controls = await controlStates(browser, `${served.origin}/`, 390, '/', out);
      const names = controls.map((c) => c.name);
      // Two buttons of the same kind are one control to review.
      expect(names).toContain('Book now');
      expect(names).not.toContain('Book again');
      expect(names).toEqual(expect.arrayContaining(['Silent', 'Email', 'Not yet']));

      const live = controls.find((c) => c.name === 'Book now')!;
      expect(live.states.map((s) => s.state)).toEqual(['default', 'hover', 'focus', 'pressed']);
      for (const s of live.states) {
        expect(existsSync(s.file)).toBe(true);
        expect(statSync(s.file).size).toBeGreaterThan(200);
      }
      expect(live.unchanged).toEqual([]);

      const dead = controls.find((c) => c.name === 'Silent')!;
      expect(dead.unchanged).toEqual(['hover', 'focus', 'pressed']);
      // A disabled control is shown as it is, not forced into states it cannot have.
      expect(controls.find((c) => c.name === 'Not yet')!.states.map((s) => s.state)).toEqual([
        'disabled',
      ]);

      const findings = controlFindings('/', controls);
      expect(findings).toHaveLength(1);
      expect(findings[0]).toMatchObject({ advisory: true });
      expect(findings[0]!.text).toContain('"Silent"');
      expect(findings[0]!.text).not.toContain('Book now');
    } finally {
      await browser.close();
      await served.close();
    }
  }, 60_000);
});

// A shell script stands in for the browser, and Windows cannot start one as a program.
describe.skipIf(process.platform === 'win32')('a browser that cannot start', () => {
  it("says why, at once, in the browser's own words", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'doyen-fake-browser-'));
    const fake = path.join(dir, 'chromium');
    writeFileSync(
      fake,
      '#!/bin/sh\necho "[1:1:FATAL:zygote_host_impl_linux.cc(128)] No usable sandbox! Update your kernel." >&2\nexit 1\n',
      { mode: 0o755 },
    );
    const browser = new Browser(fake);
    const started = Date.now();
    await expect(browser.newPage()).rejects.toThrow(
      /could not run: No usable sandbox.*DOYEN_CHROME/,
    );
    // And again, once it is known to be dead.
    await expect(browser.newPage()).rejects.toThrow(/No usable sandbox/);
    expect(Date.now() - started).toBeLessThan(5000);
    await browser.close();
  });
});
