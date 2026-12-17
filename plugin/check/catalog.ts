import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { npmLookup } from './deps.ts';

/**
 * The visual-library catalogue (spec §23–24). Every entry is a candidate, not an endorsement:
 * four separate statuses say how far each one has actually been checked, and none implies another.
 */
export interface Entry {
  name: string;
  kind: string;
  use: string;
  frameworks: string[];
  source: string;
  packages: string[];
  integration: 'built-in' | 'optional-connection' | 'guided-manual' | 'reference-only';
  modes: ('normal' | 'epic')[];
  rights?: { license: string; observed: string; source: string; notes: string };
  notes?: string;
  /** Filled in by `doyen catalog refresh` from the registry, with the date it was read. */
  registry?: Record<string, { version: string; license: string | null; checked: string }>;
}

export interface Status {
  catalogued: true;
  licenseReviewed: string | null;
  recipeImplemented: boolean;
  integrationVerified: boolean;
}

export const CATALOG_FILE = path.resolve(import.meta.dirname, '..', 'catalog', 'entries.json');

export const loadCatalog = (file = CATALOG_FILE): Entry[] =>
  JSON.parse(readFileSync(file, 'utf8')) as Entry[];

/** No recipes or verified integrations exist yet; the statuses say so rather than imply them. */
export function statusOf(entry: Entry): Status {
  return {
    catalogued: true,
    licenseReviewed: entry.rights
      ? `${entry.rights.license}, observed ${entry.rights.observed}`
      : null,
    recipeImplemented: false,
    integrationVerified: false,
  };
}

/** Ranked by how many query words appear in the entry; at most `limit`, so a prompt stays small. */
export function searchCatalog(entries: Entry[], query: string, limit = 5): Entry[] {
  const words = query
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 1);
  if (!words.length) return [];
  return entries
    .map((entry) => {
      const text = [
        entry.name,
        entry.kind,
        entry.use,
        entry.frameworks.join(' '),
        entry.modes.join(' '),
        entry.notes ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return { entry, score: words.filter((w) => text.includes(w)).length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name))
    .slice(0, limit)
    .map((x) => x.entry);
}

export function renderEntry(entry: Entry): string {
  const s = statusOf(entry);
  const registry = Object.entries(entry.registry ?? {})
    .map(
      ([pkg, r]) =>
        `${pkg}@${r.version} (${r.license ?? 'no licence declared'}, read ${r.checked})`,
    )
    .join('; ');
  return [
    `${entry.name} — ${entry.kind}: ${entry.use}`,
    `  frameworks: ${entry.frameworks.join(', ')} · modes: ${entry.modes.join(', ')} · support: ${entry.integration}`,
    `  source: ${entry.source}${entry.packages.length ? ` · packages: ${entry.packages.join(', ')}` : ''}`,
    ...(registry ? [`  registry: ${registry}`] : []),
    `  licence reviewed: ${s.licenseReviewed ?? 'no'} · recipe: ${s.recipeImplemented ? 'yes' : 'no'} · integration verified: ${s.integrationVerified ? 'yes' : 'no'}`,
    ...(entry.rights ? [`  rights: ${entry.rights.notes}`] : []),
    ...(entry.notes ? [`  notes: ${entry.notes}`] : []),
  ].join('\n');
}

/** Reads each package's current version and declared licence from the registry, with today's date. */
export function refreshCatalog(
  file = CATALOG_FILE,
  cwd = process.cwd(),
): { updated: number; failed: string[] } {
  const entries = loadCatalog(file);
  const today = new Date().toISOString().slice(0, 10);
  const failed: string[] = [];
  let updated = 0;
  for (const entry of entries) {
    for (const pkg of entry.packages) {
      const facts = npmLookup(pkg, 'latest', cwd);
      if (!facts) {
        failed.push(pkg);
        continue;
      }
      entry.registry = {
        ...entry.registry,
        [pkg]: { version: facts.version, license: facts.license, checked: today },
      };
      updated += 1;
    }
  }
  writeFileSync(file, `${JSON.stringify(entries, null, 2)}\n`);
  return { updated, failed };
}
