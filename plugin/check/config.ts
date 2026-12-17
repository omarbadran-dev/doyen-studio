import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Optional project facts in `.doyen/project.json`: where the built site is, which pages matter,
 * which fonts were chosen. A project can describe itself here, but it cannot switch a check off,
 * approve anything or change how strict the gate is: those belong to the user, not the repository.
 */
export interface ProjectConfig {
  /** Where the built site lands, relative to the project, e.g. "apps/web/out". */
  siteDir?: string;
  /** The build as an argument list, run without a shell, e.g. ["pnpm", "--filter", "web", "build"]. */
  build?: string[];
  buildTimeoutSec: number;
  /** Pages to check, e.g. ["/en/", "/ar/", "/en/book/"]. */
  pages: string[];
  viewports: number[];
  budgets: { jsKb: number; pageKb: number; imageKb: number };
  /** Approved font families; anything else drawing text is reported. */
  fonts: string[];
  /** Draft text the project knows about and has listed as pending (e.g. a placeholder phone number). */
  knownDrafts: string[];
  /** Feature ids from web-features the project accepts as progressive enhancement (e.g. "view-transitions"). */
  cssAccepted: string[];
  /**
   * Approved asset origins (hosts or full origins, e.g. "cdn.example.com" or
   * "https://fonts.gstatic.com"). Every image, font, video and CSS url() in the built site must
   * be a file inside the site or come from one of these — "nothing invented" becomes a check.
   */
  approvedAssets: string[];
}

export const SAFE_PATH = /^\/[A-Za-z0-9\-._~/#?=&%]{0,120}$/;
export const DEFAULT_VIEWPORTS = [320, 390, 768, 1440];
// Default page budgets: initial JS ≤ 200 KB excluding optional
// 3D, initial transfer ≤ 1 MB, hero asset ≤ 250 KB. Reported against, never gated on.
export const DEFAULT_BUDGETS = { jsKb: 200, pageKb: 1000, imageKb: 250 };

const strings = (value: unknown, max: number, valid: (s: string) => boolean): string[] =>
  Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && valid(v)).slice(0, max)
    : [];

export function loadConfig(root: string): { config: ProjectConfig; problems: string[] } {
  const config: ProjectConfig = {
    buildTimeoutSec: 120,
    pages: [],
    viewports: DEFAULT_VIEWPORTS,
    budgets: { ...DEFAULT_BUDGETS },
    fonts: [],
    knownDrafts: [],
    cssAccepted: [],
    approvedAssets: [],
  };
  const problems: string[] = [];
  const file = path.join(root, '.doyen', 'project.json');
  if (!existsSync(file)) return { config, problems };
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  } catch {
    return { config, problems: ['.doyen/project.json is not valid JSON; using defaults'] };
  }

  if (typeof raw.siteDir === 'string') {
    const dir = path.resolve(root, raw.siteDir);
    // The audit serves this folder, so it must stay inside the project.
    if (dir === path.resolve(root) || dir.startsWith(path.resolve(root) + path.sep)) {
      config.siteDir = dir;
    } else problems.push('siteDir points outside the project; ignored');
  }
  if (raw.build !== undefined) {
    const argv = strings(raw.build, 12, (t) => /^[\w@./:=+,-]{1,100}$/.test(t));
    if (Array.isArray(raw.build) && argv.length === raw.build.length && argv.length > 0) {
      config.build = argv;
    } else problems.push('build must be a list of plain words (no shell syntax); ignored');
  }
  if (
    typeof raw.buildTimeoutSec === 'number' &&
    raw.buildTimeoutSec >= 10 &&
    raw.buildTimeoutSec <= 900
  ) {
    config.buildTimeoutSec = Math.round(raw.buildTimeoutSec);
  }
  config.pages = strings(raw.pages, 30, (p) => SAFE_PATH.test(p));
  if (Array.isArray(raw.pages) && config.pages.length !== raw.pages.length) {
    problems.push('some pages were not same-site paths starting with "/"; ignored');
  }
  const viewports = Array.isArray(raw.viewports)
    ? raw.viewports.filter((v): v is number => Number.isInteger(v) && v >= 280 && v <= 2560)
    : [];
  if (viewports.length) config.viewports = viewports.slice(0, 6);
  if (raw.budgets && typeof raw.budgets === 'object') {
    const b = raw.budgets as Record<string, unknown>;
    for (const key of ['jsKb', 'pageKb', 'imageKb'] as const) {
      const n = b[key];
      if (typeof n === 'number' && n > 0 && n < 100_000) config.budgets[key] = n;
    }
  }
  config.fonts = strings(raw.fonts, 12, (f) => /^[\w .-]{1,60}$/.test(f));
  config.knownDrafts = strings(raw.knownDrafts, 40, (s) => s.length > 1 && s.length <= 120);
  config.cssAccepted = strings(raw.cssAccepted, 40, (s) => /^[a-z0-9-]{1,60}$/.test(s));
  config.approvedAssets = strings(raw.approvedAssets, 20, (s) =>
    /^(https?:\/\/)?[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(s),
  ).map((s) => {
    // Normalise to a bare host so the asset check compares hosts, not spelling.
    try {
      return new URL(s.includes('://') ? s : `https://${s}`).host;
    } catch {
      return s;
    }
  });
  return { config, problems };
}
