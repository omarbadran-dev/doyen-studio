import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { newAdr } from '../check/release.ts';

/**
 * The stack adviser (spec §6): compare two or three credible stacks against the mandatory
 * inputs, with evidence, real limitations, cost and reuse — then recommend one and offer an ADR.
 * It never recommends migrating an existing framework for a small task (§6.3).
 */

export interface StackInputs {
  description: string;
  /** marketing | dashboard | commerce | bookings | realtime | b2b | pwa | api */
  type: string;
  /** The framework already in the repo, or '' for a new project. */
  existing: string;
  seo: boolean | null;
  languages: string[];
  hosting: string;
  /** low | medium | high */
  budget: string;
  team: string;
  data: string;
  ui: string;
}

export interface StackOption {
  name: string;
  family: string;
  /** Evidence the option meets the stated requirements. */
  fits: string[];
  limits: string[];
  cost: string;
  reuse: string;
}

export interface StackAdvice {
  inputs: StackInputs;
  keepExisting: boolean;
  existingNote: string;
  options: StackOption[];
  recommendation: string;
}

const TYPES = ['marketing', 'dashboard', 'commerce', 'bookings', 'realtime', 'b2b', 'pwa', 'api'];

const KNOWN_FLAGS = new Set([
  'adr',
  'type',
  'existing',
  'seo',
  'languages',
  'hosting',
  'budget',
  'team',
  'data',
  'ui',
]);

/** Parses `doyen stack` arguments. Returns a message when the arguments are not usable. */
export function parseStackArgs(argv: string[]): { inputs: StackInputs; adr: boolean } | string {
  const flags = new Map<string, string>();
  const words: string[] = [];
  for (const arg of argv) {
    if (arg === '--adr') flags.set('adr', 'yes');
    else if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq < 0) return `doyen stack: flag ${arg.slice(0, 24)} needs =value`;
      const key = arg.slice(2, eq);
      if (!KNOWN_FLAGS.has(key)) return `doyen stack: unknown flag --${key}`;
      flags.set(key, arg.slice(eq + 1));
    } else words.push(arg);
  }
  const type = (flags.get('type') ?? '').toLowerCase();
  if (type && !TYPES.includes(type)) {
    return `doyen stack: --type must be one of ${TYPES.join(', ')}`;
  }
  const seoRaw = (flags.get('seo') ?? '').toLowerCase();
  const seo =
    seoRaw === 'yes' || seoRaw === 'true'
      ? true
      : seoRaw === 'no' || seoRaw === 'false'
        ? false
        : null;
  const budget = (flags.get('budget') ?? '').toLowerCase();
  if (budget && !['low', 'medium', 'high'].includes(budget)) {
    return 'doyen stack: --budget must be low, medium or high';
  }
  const languages = (flags.get('languages') ?? '')
    .split(',')
    .map((l) => l.trim().toLowerCase())
    .filter((l) => /^[a-z]{2,3}(-[a-z0-9]+)?$/.test(l))
    .slice(0, 6);
  const clean = (key: string) =>
    // Keep "+" so "Vite + React" and "C++" survive the sanitize.
    (flags.get(key) ?? '')
      .replace(/[^\p{L}\p{N} ,.'’()/+-]/gu, '')
      .trim()
      .slice(0, 120);
  return {
    adr: flags.get('adr') === 'yes',
    inputs: {
      description: words.join(' ').replace(/\s+/g, ' ').trim().slice(0, 300),
      type,
      existing: clean('existing'),
      seo,
      languages,
      hosting: clean('hosting'),
      budget,
      team: clean('team'),
      data: clean('data'),
      ui: clean('ui'),
    },
  };
}

const cap = (list: string[], n = 3) => list.slice(0, n);

/**
 * The comparison itself: rule-based over the mandatory inputs (§6.1), at most three options
 * (§6.3). Pure, so it is testable; the agent reading the report supplies the judgment.
 */
export function advise(inputs: StackInputs): StackAdvice {
  const multiLang = inputs.languages.length > 1;
  const lowBudget = inputs.budget === 'low';
  const nodeTeam = /node|react|js|typescript/i.test(inputs.team);

  // §6.3: never migrate an existing framework merely because another is newer. Only a
  // framework-shaped blocker in the description counts — "does not exist yet" is not one.
  const BLOCKER =
    /blocker|broken build|build is broken|won'?t build|doesn'?t build|cannot build|can'?t build|cannot ship|can'?t ship/i;
  const keepExisting = !!inputs.existing && !BLOCKER.test(inputs.description);

  const options: StackOption[] = [];
  const push = (o: StackOption) => {
    if (!options.some((x) => x.name === o.name)) options.push(o);
  };

  switch (inputs.type) {
    case 'marketing':
    case 'b2b':
      push({
        name: 'Astro',
        family: 'content-heavy / marketing (§6.2)',
        fits: [
          ...(inputs.seo ? ['static or server-rendered pages, so public pages are crawlable'] : []),
          ...(multiLang
            ? [`${inputs.languages.join(' + ')} content fits its file-based i18n routing`]
            : []),
          'ships almost no JavaScript by default, so phone weight budgets are easy',
        ],
        limits: ['interactive islands need a second framework (React and friends) inside the page'],
        cost: lowBudget
          ? 'static output deploys free or near-free on most hosts'
          : 'managed hosting still cheap for a content site',
        reuse: 'no framework code in the repo yet, so nothing is reused; content lives in Markdown',
      });
      push({
        name: 'Next.js (App Router)',
        family: 'full-stack React (§6.2)',
        fits: [
          ...(inputs.seo ? ['server rendering and metadata API for public pages'] : []),
          ...(multiLang ? ['built-in locale routing'] : []),
          'one framework for pages, API routes and later app features',
        ],
        limits: [
          'heavier bundles than a static site; needs discipline to keep pages server-rendered',
        ],
        cost: lowBudget
          ? 'free tier on Vercel/Netlify covers a small marketing site'
          : 'scales with traffic; budget for it',
        reuse: inputs.existing.toLowerCase().includes('next')
          ? 'the repo already has Next.js — this is the reuse path'
          : 'new if the repo is not Next.js',
      });
      push({
        name: 'CMS-backed static site',
        family: 'content-heavy with an editor (§6.2)',
        fits: [
          'content edited by non-developers',
          ...(inputs.seo ? ['renders to crawlable pages'] : []),
        ],
        limits: ['a vendor subscription and a build step; export or lock-in depends on the CMS'],
        cost: 'CMS subscription on top of hosting',
        reuse: 'none unless a CMS is already in place',
      });
      break;
    case 'dashboard':
    case 'api':
      push({
        name: 'React + Vite (SPA)',
        family: 'app-first SPA / admin (§6.2)',
        fits: [
          ...(inputs.seo === false
            ? ['no public rendering needed, so an SPA is the lightest fit']
            : []),
          'fast dev server and build; the smallest toolchain that does the job',
          ...(nodeTeam ? ['matches a Node/React team'] : []),
        ],
        limits: [
          ...(inputs.seo
            ? [
                'client-rendered pages are poor for SEO — add prerendering or move to a full-stack option',
              ]
            : []),
        ],
        cost: lowBudget
          ? 'static hosting is free for an internal tool'
          : 'scales with the API it talks to',
        reuse: inputs.existing.toLowerCase().includes('vite')
          ? 'the repo already builds with Vite'
          : 'new if the repo is not Vite',
      });
      push({
        name: 'TanStack Start or React Router framework mode',
        family: 'full-stack React when the dashboard needs a server (§6.2)',
        fits: [
          'server routes beside the app when data must stay on the server',
          ...(inputs.data ? [`data layer fits: ${inputs.data}`] : []),
        ],
        limits: ['more machinery than a plain SPA; only justified if the server part is real'],
        cost: 'same hosting class as the SPA plus server costs if used',
        reuse: 'none unless already present',
      });
      if (inputs.type === 'api') {
        push({
          name: 'Existing service or headless platform',
          family: 'backend platforms first (§6.2)',
          fits: ['buy or reuse before building a new backend when a product already does the job'],
          limits: ['vendor cost and lock-in; migration cost later'],
          cost: 'subscription, often cheaper than operating your own at low scale',
          reuse: 'highest if the team already knows it',
        });
      }
      break;
    case 'commerce':
      push({
        name: 'Headless commerce platform + storefront',
        family: 'commerce (§6.2, backend platforms first)',
        fits: [
          'products, cart, checkout and payments are solved problems — do not rebuild them',
          ...(inputs.seo ? ['storefront can be server-rendered for SEO'] : []),
        ],
        limits: ['subscription cost; storefront work remains'],
        cost: lowBudget
          ? 'platform free tier exists but orders usually take a cut'
          : 'scales with revenue',
        reuse: 'none unless already integrated',
      });
      push({
        name: 'Next.js storefront with the commerce module set',
        family: 'full-stack React',
        fits: [
          'one codebase for storefront and admin',
          ...(multiLang ? ['locale routing for translated storefronts'] : []),
        ],
        limits: ['more to operate than a hosted checkout'],
        cost: 'hosting only, but you operate it',
        reuse: inputs.existing.toLowerCase().includes('next')
          ? 'reuses the existing Next.js app'
          : 'new',
      });
      break;
    case 'bookings':
      push({
        name: 'Booking platform integration',
        family: 'bookings (§6.2, existing software first)',
        fits: ['scheduling, reminders and payments already work; embed or hand off'],
        limits: ['less custom UX; the platform owns the booking flow'],
        cost: lowBudget ? 'free tiers exist for low volume' : 'subscription per seat/location',
        reuse: 'highest — the least code to write and maintain',
      });
      push({
        name: 'Custom booking flow in the existing stack',
        family: 'full-stack app',
        fits: [
          'full control of the flow and branding',
          ...(inputs.ui ? [`UI ambitions: ${inputs.ui}`] : []),
        ],
        limits: ['you build and maintain slots, reminders, payments and edge cases'],
        cost: 'development time plus hosting',
        reuse: keepExisting ? `builds on the existing ${inputs.existing}` : 'new codebase',
      });
      break;
    case 'realtime':
      push({
        name: 'Full-stack framework with a realtime channel',
        family: 'realtime (§6.2)',
        fits: [
          'WebSocket or SSE routes beside the app',
          ...(inputs.seo ? ['public pages can still be server-rendered'] : []),
        ],
        limits: ['persistent connections need hosting that keeps them (not plain static)'],
        cost: 'always-on server or a realtime service subscription',
        reuse: keepExisting ? `keeps ${inputs.existing}` : 'new',
      });
      push({
        name: 'Dedicated realtime service + static frontend',
        family: 'backend services first (§6.2)',
        fits: ['offloads connections and scaling to a service that exists for exactly this'],
        limits: ['another vendor, and data sync to design'],
        cost: 'usage-priced; cheap at low volume, budget for growth',
        reuse: 'none unless already used',
      });
      break;
    case 'pwa':
      push({
        name: 'React + Vite with a PWA plugin',
        family: 'app-first SPA (§6.2)',
        fits: [
          'service worker, offline shell and install prompt from one plugin',
          ...(inputs.seo === false ? ['no public SEO need assumed for an app shell'] : []),
        ],
        limits: [
          ...(inputs.seo ? ['discoverability still needs some server-rendered landing pages'] : []),
        ],
        cost: lowBudget ? 'static hosting is free' : 'static hosting plus CDN',
        reuse: inputs.existing.toLowerCase().includes('vite')
          ? 'the repo already builds with Vite'
          : 'new if not',
      });
      push({
        name: 'Full-stack framework (framework mode)',
        family: 'full-stack React (§6.2)',
        fits: [
          'PWA plus server routes, auth and data in one codebase',
          ...(inputs.seo ? ['server-rendered marketing pages too'] : []),
        ],
        limits: ['heavier than needed if there is no server side'],
        cost: 'server hosting from the start',
        reuse:
          keepExisting && !inputs.existing.toLowerCase().includes('vite')
            ? `builds on ${inputs.existing}`
            : 'new',
      });
      break;
    default:
      // No usable --type: compare the two generic shapes instead of guessing a product type.
      push({
        name: 'React + Vite (SPA)',
        family: 'app-first SPA (§6.2)',
        fits: [
          'fast dev server and build; the smallest toolchain that does the job',
          ...(nodeTeam ? ['matches a Node/React team'] : []),
        ],
        limits: [
          ...(inputs.seo
            ? ['client-rendered pages are poor for SEO — prerender or go full-stack']
            : []),
        ],
        cost: lowBudget
          ? 'static hosting is free for a small app'
          : 'scales with the API it talks to',
        reuse: inputs.existing.toLowerCase().includes('vite')
          ? 'the repo already builds with Vite'
          : 'new if the repo is not Vite',
      });
      push({
        name: 'Full-stack framework (framework mode)',
        family: 'full-stack React (§6.2)',
        fits: [
          'pages, API routes, auth and data in one codebase',
          ...(inputs.seo ? ['server-rendered public pages'] : []),
        ],
        limits: ['more machinery than a plain SPA'],
        cost: 'server hosting from the start',
        reuse: keepExisting ? `builds on the existing ${inputs.existing}` : 'new',
      });
      break;
  }

  const ranked = options.slice(0, 3);
  const recommendation = keepExisting
    ? `Keep the existing ${inputs.existing} — §6.3: never migrate a framework for a small task unless it is a genuine blocker. Revisit only if one of the limits below actually bites.`
    : ranked[0]
      ? `${ranked[0].name}: ${ranked[0].fits[0] ?? 'best fit for the stated inputs'}.`
      : 'No credible option from the inputs given — say more about the product type and constraints.';

  return {
    inputs,
    keepExisting,
    existingNote: inputs.existing
      ? keepExisting
        ? `The repo already uses ${inputs.existing}; the comparison below applies only if it becomes a blocker.`
        : `${inputs.existing} is in the repo, but the description names a blocker — compare before changing anything.`
      : 'New project: no existing code to reuse or migrate.',
    options: ranked,
    recommendation,
  };
}

/** The report an agent reads: inputs, the 2–3 options with evidence and limits, recommendation. */
export function renderAdvice(advice: StackAdvice): string {
  const { inputs } = advice;
  const lines = [
    'doyen stack — comparison against the stated inputs (spec §6)',
    '',
    `  product:    ${inputs.type || 'not stated'}${inputs.description ? ` — ${inputs.description}` : ''}`,
    `  existing:   ${inputs.existing || 'none (new project)'}`,
    `  seo:        ${inputs.seo === null ? 'not stated' : inputs.seo ? 'needed' : 'not needed'}`,
    `  languages:  ${inputs.languages.length ? inputs.languages.join(', ') : 'not stated'}`,
    `  hosting:    ${inputs.hosting || 'not stated'}`,
    `  budget:     ${inputs.budget || 'not stated'}`,
    `  team:       ${inputs.team || 'not stated'}`,
    `  data:       ${inputs.data || 'not stated'}`,
    `  ui/motion:  ${inputs.ui || 'not stated'}`,
    '',
    advice.existingNote,
    '',
  ];
  advice.options.forEach((o, i) => {
    lines.push(`  ${i + 1}. ${o.name}  (${o.family})`);
    lines.push(`     fits:     ${cap(o.fits).join('; ') || '—'}`);
    lines.push(`     limits:   ${cap(o.limits).join('; ') || '—'}`);
    lines.push(`     cost:     ${o.cost}`);
    lines.push(`     reuse:    ${o.reuse}`);
    lines.push('');
  });
  lines.push(`  recommendation: ${advice.recommendation}`);
  lines.push('');
  lines.push(
    '  Verify current maturity, release status and hosting support for a live project before deciding (§6.2); write an ADR for the decision (doyen stack --adr).',
  );
  return lines.join('\n');
}

/** Appends the comparison to a fresh ADR, so the decision is recorded where the project keeps them. */
export function writeStackAdr(root: string, advice: StackAdvice): string {
  const headline = advice.keepExisting
    ? `keep the existing ${advice.inputs.existing}`
    : (advice.options[0]?.name ?? 'undecided');
  const file = newAdr(root, `Stack: ${advice.inputs.type || 'project'} — ${headline}`);
  appendFileSync(file, `\n## Decision\n\n${renderAdvice(advice)}\n`);
  return path.relative(root, file);
}
