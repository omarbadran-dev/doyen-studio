import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from 'playwright';
import type { A11yResult } from '../types.ts';

export async function runA11y(page: Page, url: string): Promise<A11yResult> {
  await page.goto(url, { waitUntil: 'load' });
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const count = (impact: string) =>
    violations.filter((v) => v.impact === impact).reduce((n, v) => n + v.nodes.length, 0);
  return {
    critical: count('critical'),
    serious: count('serious'),
    moderate: count('moderate'),
    minor: count('minor'),
    rules: violations.map((v) => v.id),
  };
}
