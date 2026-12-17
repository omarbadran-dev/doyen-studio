import type { A11yResult, JourneyResult, LighthouseResult, MobileResult } from './types.ts';

/**
 * How much each check counts toward the 0–100 quality score.
 * Checks a task does not run are left out and the rest are re-weighted.
 * Cost, tokens and time are deliberately NOT in here: they are reported next to
 * quality so a cheap-but-wrong run can never look good.
 *
 * TODO(omar): these four numbers decide what "better" means for the whole
 * harness — tune them to what you actually sell to clients.
 */
export const WEIGHTS = {
  journey: 50,
  a11y: 20,
  mobile: 15,
  lighthouse: 15,
} as const;

export interface ScoreInput {
  buildOk: boolean;
  journey?: JourneyResult;
  a11y?: A11yResult;
  mobile?: MobileResult;
  lighthouse?: LighthouseResult;
}

/** Each part is a 0–1 fraction. */
export function parts(input: ScoreInput): Partial<Record<keyof typeof WEIGHTS, number>> {
  const out: Partial<Record<keyof typeof WEIGHTS, number>> = {};
  if (input.journey) {
    const steps = input.journey.steps;
    out.journey = steps.length ? steps.filter((s) => s.pass).length / steps.length : 0;
  }
  if (input.a11y) {
    // A critical issue costs twice a serious one; five serious issues zero the part.
    const penalty = input.a11y.critical * 2 + input.a11y.serious;
    out.a11y = Math.max(0, 1 - penalty / 5);
  }
  if (input.mobile) {
    const m = input.mobile;
    const targets = m.interactive ? 1 - m.smallTargets / m.interactive : 1;
    // A page that scrolls sideways on a phone is broken, whatever its buttons look like.
    out.mobile = m.horizontalOverflow ? 0 : targets;
  }
  if (input.lighthouse) {
    const l = input.lighthouse;
    out.lighthouse = (l.performance + l.accessibility + l.bestPractices + l.seo) / 400;
  }
  return out;
}

export function quality(input: ScoreInput): number {
  // Code that does not build is worth nothing, however good it looks in a diff.
  if (!input.buildOk) return 0;
  const p = parts(input);
  // Polish only counts as far as the page does its job: an empty page is fast and
  // has no accessibility violations, and must still score zero.
  const gate = p.journey ?? 1;
  let total = 0;
  let weight = 0;
  for (const key of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]) {
    const value = p[key];
    if (value === undefined) continue;
    total += (key === 'journey' ? value : value * gate) * WEIGHTS[key];
    weight += WEIGHTS[key];
  }
  return weight === 0 ? 0 : Math.round((total / weight) * 100);
}
