import path from 'node:path';
import type { Browser } from 'playwright';
import type { MobileResult } from '../types.ts';

const MIN_TARGET = 44;

/** Measures the phone layout at 360 px and saves phone + desktop screenshots for human review. */
export async function runMobile(
  browser: Browser,
  url: string,
  artifactsDir: string,
): Promise<MobileResult> {
  const viewportWidth = 360;
  const phone = await browser.newPage({ viewport: { width: viewportWidth, height: 740 } });
  await phone.goto(url, { waitUntil: 'load' });
  const measured = await phone.evaluate((min) => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>(
        'a[href], button, select, textarea, [role="button"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])',
      ),
    ).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
    const small = nodes.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width < min || r.height < min;
    });
    return {
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      interactive: nodes.length,
      smallTargets: small.length,
    };
  }, MIN_TARGET);
  await phone.screenshot({ path: path.join(artifactsDir, 'phone-360.png'), fullPage: true });
  await phone.close();

  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await desktop.goto(url, { waitUntil: 'load' });
  await desktop.screenshot({ path: path.join(artifactsDir, 'desktop-1280.png'), fullPage: true });
  await desktop.close();

  return { viewportWidth, ...measured };
}
