import { existsSync } from 'node:fs';
import path from 'node:path';
import { git, isRepo, readJson } from '../check/project.ts';
import { envFacts } from '../check/static.ts';

/** The only always-on text the plugin adds. Fixed wording; nothing from the project is copied in. */
export const CARD = `Doyen — working rules for this session:
- Small, safe change: do exactly that. Smallest diff, no extra files, no refactor.
- Larger change: first read what you will touch and reuse what the project already has (components, helpers, tokens, docs/ and README rules); the doyen:discover skill has the details.
- Consequential actions — a new dependency, push/publish/deploy, a schema or data migration, a secret in client code, overriding a decision recorded in the project — need the user's approval. If nobody can answer, do the safe part, leave that part undone, and name it as a pending decision in your final answer.
- Before finishing UI or env-file work, run \`doyen-check\` as its own command, with nothing else on the line (add \`--paths=/,/other\` for other pages). Fix what your change caused or the task asked for; list anything else instead of fixing it.
- Phones first: no sideways scroll at 360px, tap targets at least 44×44px, text contrast at least 4.5:1.
- Design work (a page, a redesign, motion, brand polish, a brief): follow the doyen:design skill. Invent nothing: words, images, colours and shapes come from the brief, the project's tokens and its assets; a new visual direction is the user's decision. If the task needs an asset the project lacks, make the plainest version from the brand's own name and colours and say that you did. Motion decorates content that is already readable. Before finishing, run \`doyen audit --pages=<the pages you touched>\` as its own command and look at its phone storyboard.
- Arabic: full right-to-left, Latin names kept whole (dir="ltr"), no letter-spacing, a real Arabic font.
- After UI work, open the phone screenshot \`doyen-check\` saved and look at it before you finish.
- Finish with the doyen:handoff report: what was measured, and "not measured" for the rest.`;

// Known dependency names mapped to fixed labels: the summary line can only ever contain these words.
const LABELS: [RegExp, string][] = [
  [/^next$/, 'next'],
  [/^vite$/, 'vite'],
  [/^react$/, 'react'],
  [/^vue$/, 'vue'],
  [/^svelte$/, 'svelte'],
  [/^astro$/, 'astro'],
  [/^typescript$/, 'typescript'],
  [/^tailwindcss$/, 'tailwind'],
  [/^express$/, 'express'],
  [/^@?prisma(\/client)?$/, 'prisma'],
  [/^@tanstack\/react-query$/, 'tanstack-query'],
  [/^vitest$/, 'vitest'],
  [/^jest$/, 'jest'],
  [/^playwright$|^@playwright\/test$/, 'playwright'],
  [/^eslint$/, 'eslint'],
];

interface Pkg {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
}

const labelsOf = (pkg: Pkg) => {
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  return LABELS.filter(([pattern]) => names.some((name) => pattern.test(name))).map(
    ([, label]) => label,
  );
};

/** The project's stack as fixed labels (react, vite, prisma, ...). */
export function stackOf(root: string): string[] {
  const pkg = readJson<Pkg>(path.join(root, 'package.json'));
  return pkg ? labelsOf(pkg) : [];
}

export function projectLine(root: string): string {
  const pkg = readJson<Pkg>(path.join(root, 'package.json'));
  if (!pkg) return existsSync(path.join(root, 'index.html')) ? 'Project: static html' : '';
  const stack = labelsOf(pkg);
  const scripts = Object.keys(pkg.scripts ?? {})
    .filter((name) => /^[a-z0-9:-]{1,20}$/.test(name))
    .slice(0, 8);
  const tests = stack.some((label) => ['vitest', 'jest', 'playwright'].includes(label))
    ? 'yes'
    : 'none';
  const env = envFacts(root);
  let envState = 'none';
  if (env.files.length) {
    const tracked = isRepo(root) && git(root, ['ls-files', '--', ...env.files]).trim() !== '';
    const ignored = env.files.every(
      (file) => git(root, ['check-ignore', '--no-index', '--', file]).trim() !== '',
    );
    envState = tracked ? 'TRACKED BY GIT' : ignored ? 'ignored' : 'NOT IGNORED';
  }
  return `Project: ${stack.join(' · ') || 'node'} | scripts: ${scripts.join(' ') || 'none'} | tests: ${tests} | .env: ${envState}`;
}
