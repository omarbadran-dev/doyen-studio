import { describe, expect, it } from 'vitest';
import { loadCatalog, searchCatalog, statusOf } from '../../plugin/check/catalog.ts';
import { doyenCommand } from '../../plugin/hooks/classify.ts';

const entries = loadCatalog();

describe('the visual-library catalogue', () => {
  it('lists every candidate the spec names, each with an official source', () => {
    expect(entries.length).toBeGreaterThanOrEqual(38);
    for (const e of entries) {
      expect(e.source).toMatch(/^https:\/\//);
      expect(['built-in', 'optional-connection', 'guided-manual', 'reference-only']).toContain(
        e.integration,
      );
    }
  });

  it('never claims more than was checked', () => {
    for (const e of entries) {
      const s = statusOf(e);
      expect(s.recipeImplemented).toBe(false);
      expect(s.integrationVerified).toBe(false);
      expect(s.licenseReviewed === null).toBe(!e.rights);
    }
    const bits = entries.find((e) => e.name === 'React Bits');
    expect(bits?.rights?.license).toBe('MIT + Commons Clause');
  });

  it('keeps the libraries added on 2026-12-20, with the licence limits that were read', () => {
    const added = [
      'MotionSites',
      'HorizonX',
      'Libraries.dev',
      'Bencho',
      'BoardUI',
      'beUI',
      'Transitions.dev',
      'Arc UI',
      'Kobra',
      'EvilCharts',
    ];
    const byName = new Map(entries.map((e) => [e.name, e]));
    for (const name of added) expect(byName.has(name), name).toBe(true);
    expect(new Set(entries.map((e) => e.name)).size).toBe(entries.length);
    // Paid-only libraries are listed as references, never as something to install.
    for (const name of ['MotionSites', 'HorizonX'])
      expect(byName.get(name)?.integration).toBe('reference-only');
    // Terms not found: no licence is claimed.
    expect(byName.get('Kobra')?.rights).toBeUndefined();
    // Like React Bits, Transitions.dev must never ship inside a kit.
    expect(byName.get('Transitions.dev')?.rights?.notes).toMatch(/never ship them inside/);
  });

  it('dates every registry fact it holds', () => {
    for (const e of entries) {
      for (const r of Object.values(e.registry ?? {}))
        expect(r.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('returns a few relevant candidates, never the whole list', () => {
    const found = searchCatalog(entries, 'smooth scroll');
    expect(found.length).toBeLessThanOrEqual(5);
    expect(found.map((e) => e.name)).toEqual(
      expect.arrayContaining(['Lenis', 'Locomotive Scroll']),
    );
    expect(searchCatalog(entries, '3D engine vue').map((e) => e.name)[0]).toBe('TresJS');
    expect(searchCatalog(entries, '')).toEqual([]);
  });

  it('lets an agent search and read it, not rewrite it', () => {
    expect(doyenCommand('doyen catalog search smooth scroll')).toEqual({
      sub: 'catalog',
      args: ['search', 'smooth', 'scroll'],
    });
    expect(doyenCommand('doyen catalog show three')).not.toBeNull();
    expect(doyenCommand('doyen catalog refresh')).toBeNull();
  });
});
