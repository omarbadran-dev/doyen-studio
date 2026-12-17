import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cssFindings, scanCss } from '../../plugin/check/css.ts';

const site = (css: string) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'doyen-css-'));
  mkdirSync(path.join(dir, 'assets'));
  writeFileSync(path.join(dir, 'assets', 'app.css'), css);
  return dir;
};

describe('reading CSS', () => {
  it('finds properties, values, functions, at-rules and selectors, minified or not', () => {
    const keys = scanCss(
      '@container card (min-width:30em){.a:has(img){display:grid;width:calc-size(auto,size);color:oklch(70% .1 200)}}',
      'x.css',
    ).map((u) => u.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'css.at-rules.container',
        'css.selectors.has',
        'css.properties.display.grid',
        'css.types.calc-size',
        'css.types.color.oklch',
      ]),
    );
  });

  it('marks what sits inside @supports and ignores comments and strings', () => {
    const uses = scanCss(
      '/* width: calc-size(auto, size) */ .a{content:"calc-size("} @supports (width: calc-size(auto, size)) { .b { width: calc-size(auto, size) } }',
      'x.css',
    ).filter((u) => u.key === 'css.types.calc-size');
    expect(uses.length).toBeGreaterThan(0);
    expect(uses.every((u) => u.guarded)).toBe(true);
  });
});

describe('the CSS Baseline check', () => {
  it('stops on a layout feature not in every browser, unless it has a fallback', () => {
    const bare = cssFindings(site('.card{height:calc-size(auto,size)}'));
    expect(bare.find((f) => !f.advisory)?.text).toContain('calc-size');
    const guarded = cssFindings(
      site(
        '.card{height:auto}@supports (height:calc-size(auto,size)){.card{height:calc-size(auto,size)}}',
      ),
    );
    expect(guarded.filter((f) => !f.advisory)).toEqual([]);
  });

  it('only notes features a browser can ignore without breaking the page', () => {
    const found = cssFindings(site('input{accent-color:#3e342b}a{cursor:pointer}'));
    expect(found.every((f) => f.advisory)).toBe(true);
    expect(found.map((f) => f.text).join(' ')).not.toContain('Cursor');
  });

  it('notes newly available features and stays quiet on widely available ones', () => {
    const found = cssFindings(
      site('.tip{anchor-name:--a}.box{display:grid;color:oklch(70% .1 200)}'),
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.advisory).toBe(true);
    expect(found[0]?.text).toMatch(/newly available[\s\S]*Anchor positioning/i);
  });

  it('accepts what the project lists as progressive enhancement', () => {
    expect(cssFindings(site('.card{height:calc-size(auto,size)}'), ['calc-size'])).toEqual([]);
  });
});
