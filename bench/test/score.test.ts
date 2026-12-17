import { describe, expect, it } from 'vitest';
import { quality } from '../src/score.ts';

const pass = (n: number, of: number) => ({
  steps: Array.from({ length: of }, (_, i) => ({ name: `s${i}`, pass: i < n })),
});
const cleanA11y = { critical: 0, serious: 0, moderate: 0, minor: 0, rules: [] };
const goodPhone = {
  viewportWidth: 360,
  horizontalOverflow: false,
  interactive: 4,
  smallTargets: 0,
};

describe('quality', () => {
  it('is zero when the project does not build', () => {
    expect(quality({ buildOk: false, journey: pass(3, 3), a11y: cleanA11y })).toBe(0);
  });

  it('is 100 when every check is perfect', () => {
    expect(
      quality({ buildOk: true, journey: pass(3, 3), a11y: cleanA11y, mobile: goodPhone }),
    ).toBe(100);
  });

  it('gives an empty but tidy page nothing', () => {
    const lighthouse = { performance: 100, accessibility: 100, bestPractices: 100, seo: 100 };
    expect(
      quality({
        buildOk: true,
        journey: pass(0, 4),
        a11y: cleanA11y,
        mobile: goodPhone,
        lighthouse,
      }),
    ).toBe(0);
  });

  it('re-weights when a task skips checks', () => {
    expect(quality({ buildOk: true, journey: pass(1, 2) })).toBe(50);
  });

  it('zeroes the phone part when the page scrolls sideways', () => {
    const overflowing = { ...goodPhone, horizontalOverflow: true };
    const withOverflow = quality({ buildOk: true, journey: pass(2, 2), mobile: overflowing });
    expect(withOverflow).toBe(Math.round((50 / 65) * 100));
  });

  it('counts a critical accessibility issue as two serious ones', () => {
    const one = quality({
      buildOk: true,
      journey: pass(1, 1),
      a11y: { ...cleanA11y, critical: 1 },
    });
    const two = quality({ buildOk: true, journey: pass(1, 1), a11y: { ...cleanA11y, serious: 2 } });
    expect(one).toBe(two);
  });
});
