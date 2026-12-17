import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Finding } from './report.ts';

/**
 * Checks the built CSS against Baseline (web-features): what every major browser supports.
 * A feature that is not yet in all of them breaks the page for some visitors unless it sits inside
 * @supports with a fallback. Data: plugin/vendor/css-baseline.json, built from web-features.
 */
interface Index {
  source: string;
  keys: Record<string, [string, 0 | 1 | 2, string | null]>;
  names: Record<string, string>;
}

const INDEX_FILE = path.resolve(import.meta.dirname, '..', 'vendor', 'css-baseline.json');
let cached: Index | null = null;
const index = (): Index => (cached ??= JSON.parse(readFileSync(INDEX_FILE, 'utf8')) as Index);

/** Function name → the compat keys that describe it (css.types.color.oklch → "oklch"). */
let functions: Map<string, string[]> | null = null;
function functionKeys(): Map<string, string[]> {
  if (functions) return functions;
  functions = new Map();
  for (const key of Object.keys(index().keys)) {
    if (!key.startsWith('css.types.')) continue;
    const name = key.split('.').at(-1)!;
    functions.set(name, [...(functions.get(name) ?? []), key]);
  }
  return functions;
}

// Keys whose absence changes layout or visibility: display types, positioning, grid and masonry,
// sizing functions, and rules that wrap whole blocks of styles.
const LAYOUT =
  /^css\.(properties\.(display\.|position|anchor|inset-area|grid|masonry|container|field-sizing|reading-flow|zoom)|types\.(if|sibling-index|sibling-count|calc-size|anchor|anchor-size)$|at-rules\.(container|scope|function|position-try))/;

export interface Use {
  key: string;
  file: string;
  /** Inside @supports: the author already wrote a fallback path. */
  guarded: boolean;
}

/** Comments and strings removed, so nothing inside them is mistaken for CSS. */
const clean = (css: string) =>
  css.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');

export function scanCss(css: string, file: string): Use[] {
  const keys = index().keys;
  const uses: Use[] = [];
  const stack: ('supports' | 'block')[] = [];
  const add = (key: string) => {
    if (keys[key]) uses.push({ key, file, guarded: stack.includes('supports') });
  };
  const text = clean(css);
  let buffer = '';
  const declaration = (raw: string) => {
    const colon = raw.indexOf(':');
    if (colon < 1) return;
    const prop = raw.slice(0, colon).trim().toLowerCase();
    if (!/^[a-z][a-z-]*$/.test(prop)) return;
    const value = raw
      .slice(colon + 1)
      .replace(/!important/i, '')
      .trim()
      .toLowerCase();
    add(`css.properties.${prop}`);
    for (const word of value.match(/[a-z][a-z-]*/g) ?? []) add(`css.properties.${prop}.${word}`);
    for (const m of value.matchAll(/([a-z][a-z-]*)\(/g)) {
      for (const key of functionKeys().get(m[1]!) ?? []) add(key);
    }
  };
  for (const ch of text) {
    if (ch === '{') {
      const prelude = buffer.trim();
      buffer = '';
      const at = /^@([a-z-]+)/i.exec(prelude);
      if (at) {
        const name = at[1]!.toLowerCase();
        add(`css.at-rules.${name}`);
        for (const m of prelude.matchAll(/\(\s*([a-z-]+)/gi))
          add(`css.at-rules.${name}.${m[1]!.toLowerCase()}`);
        stack.push(name === 'supports' ? 'supports' : 'block');
      } else {
        // A nested rule may follow declarations without a semicolon after the last one.
        const lastSemi = prelude.lastIndexOf(';');
        const selector = lastSemi >= 0 ? prelude.slice(lastSemi + 1) : prelude;
        for (const m of selector.matchAll(/::?([a-z][a-z-]*)/gi))
          add(`css.selectors.${m[1]!.toLowerCase()}`);
        stack.push('block');
      }
    } else if (ch === ';' || ch === '}') {
      if (stack.length) declaration(buffer);
      buffer = '';
      if (ch === '}') stack.pop();
    } else buffer += ch;
  }
  return uses;
}

function cssFiles(dir: string, out: string[] = [], depth = 0): string[] {
  if (depth > 8 || out.length > 400) return out;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) cssFiles(full, out, depth + 1);
    else if (name.endsWith('.css') && info.size < 4_000_000) out.push(full);
  }
  return out;
}

export function cssFindings(siteDir: string, accepted: string[] = []): Finding[] {
  const { keys, names } = index();
  const byFeature = new Map<string, { uses: Use[]; status: number; date: string | null }>();
  for (const file of cssFiles(siteDir)) {
    for (const use of scanCss(readFileSync(file, 'utf8'), path.relative(siteDir, file))) {
      const [id, status, date] = keys[use.key]!;
      // Pointer cursors are listed as limited only because touch screens have none.
      if (status === 2 || id === 'cursor' || accepted.includes(id)) continue;
      const entry = byFeature.get(id) ?? { uses: [], status, date };
      entry.uses.push(use);
      byFeature.set(id, entry);
    }
  }
  const describe = (id: string, uses: Use[]) => {
    const props = [
      ...new Set(
        uses.map((u) => u.key.replace(/^css\.(properties|at-rules|selectors|types)\./, '')),
      ),
    ].slice(0, 3);
    return `${names[id] ?? id} (${props.join(', ')} in ${uses[0]!.file})`;
  };
  const unguarded = (e: { uses: Use[] }) => e.uses.filter((u) => !u.guarded);
  // Missing support only matters when it changes layout or hides content; a cursor or an accent
  // colour that a phone ignores breaks nothing.
  const limited = [...byFeature].filter(
    ([, e]) => e.status === 0 && unguarded(e).some((u) => LAYOUT.test(u.key)),
  );
  const cosmetic = [...byFeature].filter(
    ([id, e]) => e.status === 0 && unguarded(e).length && !limited.some(([l]) => l === id),
  );
  const newly = [...byFeature].filter(([, e]) => e.status === 1 && e.uses.some((u) => !u.guarded));
  const findings: Finding[] = [];
  if (limited.length) {
    findings.push({
      area: 'CSS',
      weight: 78,
      text: `CSS uses ${limited.length} feature${limited.length > 1 ? 's' : ''} not yet in every major browser, without an @supports fallback — ${limited
        .slice(0, 5)
        .map(([id, e]) =>
          describe(
            id,
            e.uses.filter((u) => !u.guarded),
          ),
        )
        .join('; ')}`,
      fix: 'put it inside @supports with a fallback that still works, use a widely available alternative, or list it as accepted in .doyen/project.json if it only adds polish',
    });
  }
  if (cosmetic.length) {
    findings.push({
      area: 'CSS',
      weight: 15,
      advisory: true,
      text: `CSS uses ${cosmetic.length} feature${cosmetic.length > 1 ? 's' : ''} some browsers ignore; the page still works without ${cosmetic.length > 1 ? 'them' : 'it'} — ${cosmetic
        .slice(0, 5)
        .map(([id, e]) => describe(id, unguarded(e)))
        .join('; ')}`,
      fix: 'nothing to do unless the effect matters on those browsers',
    });
  }
  if (newly.length) {
    findings.push({
      area: 'CSS',
      weight: 25,
      advisory: true,
      text: `CSS relies on ${newly.length} feature${newly.length > 1 ? 's' : ''} only newly available in all browsers (older phones may lack them) — ${newly
        .slice(0, 5)
        .map(([id, e]) => `${describe(id, e.uses)} since ${e.date ?? 'recently'}`)
        .join('; ')}`,
      fix: 'fine for current browsers; give it a fallback if the audience keeps older devices',
    });
  }
  return findings;
}
