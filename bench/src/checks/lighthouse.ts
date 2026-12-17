import lighthouse from 'lighthouse';
import type { LighthouseResult } from '../types.ts';

/** Runs Lighthouse (mobile profile) against a Chrome that is already listening on `port`. */
export async function runLighthouse(url: string, port: number): Promise<LighthouseResult> {
  const run = await lighthouse(url, {
    port,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
  });
  const categories = run?.lhr.categories;
  if (!categories) throw new Error('Lighthouse returned no result');
  const score = (id: string) => Math.round((categories[id]?.score ?? 0) * 100);
  return {
    performance: score('performance'),
    accessibility: score('accessibility'),
    bestPractices: score('best-practices'),
    seo: score('seo'),
  };
}
