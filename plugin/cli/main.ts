import { existsSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { openFile, relativePath, runSync } from '../check/platform.ts';
import { runAudit } from '../check/audit.ts';
import { auditExitCode, renderAuditText, writeAuditHtml } from '../check/audit-report.ts';
import { findBrowser } from '../check/cdp.ts';
import { loadConfig, SAFE_PATH } from '../check/config.ts';
import { main as checkMain, runCheck } from '../check/main.ts';
import { createInterface } from 'node:readline/promises';
import { buildScript, fingerprint, recordBuildConsent, stateDir } from '../check/project.ts';
import { grantApproval, listApprovals, numbered, reviewable } from '../hooks/approvals.ts';
import { projectLine } from '../hooks/card.ts';
import {
  addDependencies,
  inspectProject,
  planInstall,
  renderPlan,
  restoreLast,
  verifyDependencies,
} from '../check/deps.ts';
import { loadCatalog, refreshCatalog, renderEntry, searchCatalog } from '../check/catalog.ts';
import { captureRefs, renderRefsText, writeRefsHtml } from '../check/refs.ts';
import {
  hasReleaseConsent,
  listReleases,
  newAdr,
  recordRelease,
  recordReleaseConsent,
  releaseCommand,
  runRelease,
  type Target as ReleaseTarget,
} from '../check/release.ts';
import { install, installState, type Target } from './install.ts';
import { advise, parseStackArgs, renderAdvice, writeStackAdr, type StackInputs } from './stack.ts';
import { PRESENCE_HINT, underAgent } from '../hooks/presence.ts';
import {
  acceptLesson,
  lessonsDir,
  listPending,
  proposeLesson,
  rejectLesson,
} from '../check/lessons.ts';
import { APPS, craftStatus, installPlan, removePlan, renderStatus, runSteps } from './craft.ts';

const HELP = `doyen — senior web-engineering habits for coding agents

Usage: doyen <command> [options]

  check [--paths=/,/a] [--static] [--json]
        Build, serve and check pages at phone width: layout, tap targets, contrast and other
        accessibility rules, Arabic, overlapping text, secrets. Fast; the stop gate runs it.
  audit [--pages=/,/ar/] [--crawl] [--max-pages=12] [--quick] [--no-build | --site=dir]
        [--out=dir] [--json]
        The design audit: every page at 320/390/768/1440 px, the page scrolled screen by screen on
        a phone, reduced motion, scripts off, links, weight, draft text. Builds first (with the
        project's consent); --no-build serves the last build, --site=dir serves a folder as it is.
        Writes an HTML report with screenshots and prints a short summary.
  scan [--write]
        What doyen sees in this project, and a suggested .doyen/project.json.
  deps [plan|add|verify|restore] [package[@range] ...] [--dev] [--workspace=name]
        plan: which package.json gets it, the exact install command for this project's package
        manager, and the registry's facts (licence, install scripts, peers, size, overlap with an
        engine the project already has). add: does exactly that, keeping a copy of the manifest
        and lockfile, and checks the package resolves. verify: lockfiles, missing installs, and
        imports of packages nobody declared. restore: puts back what the last add changed.
  refs <url> [<url> ...] [--frames=6] [--out=dir]
        Real reference sites as evidence for a design direction: phone and desktop first
        screens, a phone scroll storyboard, and the fonts, colours, motion libraries, calls to
        action and weight behind the look, with the capture date. Public pages only.
  adr <title>
        A numbered decision record from the spec's template, in the project's docs/adr.
  stack [description] [--type=marketing|dashboard|commerce|bookings|realtime|b2b|pwa|api]
        [--existing=Next.js] [--seo=yes|no] [--languages=en,ar] [--hosting=vercel] [--budget=low]
        [--team="Node/React"] [--data="..."] [--ui="..."] [--adr]
        The stack adviser (spec §6): compares two or three credible stacks against the mandatory
        inputs, with evidence, limits, cost and reuse, and recommends one. Keeps the existing
        framework unless it is a real blocker. --adr records the comparison as a decision record.
  release staging | production | rollback
        Runs the command named in .doyen/project.json ("release": {"staging": [...], ...}) after
        a clean check. Staging and rollback need your consent to that exact command once;
        production needs you at the terminal every time AND a "rollback" command on file
        (spec §12.5). Every release is recorded with the working-tree fingerprint, and the last
        three are printed. A URL is reported only if the command printed one.
  catalog search <words> | catalog show <name> | catalog refresh
        The visual-library catalogue (3D, animation, scroll, shaders, UI foundations): what each
        is for, its licence notes, and how far it has been checked. Search returns at most five.
        refresh re-reads versions and declared licences from the registry, dated.
  doctor
        Checks Node, Chromium, git, Claude Code and Codex, and what doyen has installed.
  install [cli] [claude] [codex]     (all of them when none is named)
        Puts the doyen command on your PATH (a link in ~/.local/bin; on Windows, doyen.cmd in
        npm's folder) and adds the plugin to Claude Code and Codex.
  uninstall [cli] [claude] [codex]
        Removes exactly what install added.

  craft [install|remove <figcraft|effectcraft>]
        Optional design and motion apps (FigCraft, EffectCraft). With no arguments, what is
        installed and connected; install and remove ask you first and show every step.

  lesson propose
        Offers the lesson an agent wrote in .doyen/lesson.md to the user. It is kept, and shown
        to later sessions, only after the user accepts it.

For the person, in their own terminal (an agent is not allowed to run these):
  lessons         Lessons waiting for you. Then: lesson accept <id> | lesson reject <id>
  dashboard [--watch] [--no-open]
        The same picture as the console, as a page in your browser: what agents did, what
        waits for you, checks with their reports, the optional apps and the benchmark.
        --watch keeps it current while it is open.
  chat [folder] [--model <name>]
                  Talk to Claude Code in this terminal, on Doyen's own screen: its answer as it is
                  written, and every action it asks for shown in full for your yes or no. Needs
                  Claude Code installed and ANTHROPIC_API_KEY set (a Claude plan cannot be used
                  behind another app's screen).
  chat --claude [folder] [-- <claude arguments>]
                  Runs Claude Code as itself in this terminal, with your Claude plan or its own
                  sign-in. No API key, and Doyen's screen is not in the way.
  console [--text]
                  The live console (also plain \`doyen\` in a terminal): agent sessions, what
                  waits for your approval, the latest checks and audits, benchmark progress.
  approve <id>    Approve one action an agent was stopped for (Codex), once.
  approvals       What agents have asked to do in this project, and what was approved.
  consent         Allow doyen to build this project with its own build command.

Project settings live in .doyen/project.json (pages, built site folder, viewports, budgets,
fonts, known drafts). They describe the project; they cannot switch checks off or approve anything.`;

/** What a command printed, or null when it is not there or failed. */
const run = (cmd: string, args: string[]) => {
  const out = runSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 10_000,
  });
  return out.status === 0 ? out.stdout.trim() : null;
};

const timestamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

interface AuditArgs {
  siteAsIs?: string;
  build: boolean;
  pages: string[];
  crawl: boolean;
  maxPages: number;
  deep: boolean;
  out: string | null;
  json: boolean;
  impeccable: boolean;
}

export function parseAuditArgs(argv: string[], root: string): AuditArgs | string {
  const args: AuditArgs = {
    build: true,
    pages: [],
    crawl: false,
    maxPages: 0,
    deep: true,
    out: null,
    json: false,
    impeccable: true,
  };
  for (const arg of argv) {
    const [flag, value = ''] = arg.split(/=(.*)/s);
    if (flag === '--pages') {
      args.pages = value.split(',').filter(Boolean);
      if (
        !args.pages.length ||
        args.pages.length > 30 ||
        !args.pages.every((p) => SAFE_PATH.test(p))
      ) {
        return '--pages takes up to 30 same-site paths, e.g. --pages=/,/ar/,/en/book/';
      }
    } else if (flag === '--crawl') args.crawl = true;
    else if (flag === '--quick') args.deep = false;
    else if (flag === '--no-build') args.build = false;
    else if (flag === '--no-impeccable') args.impeccable = false;
    else if (flag === '--json') args.json = true;
    else if (flag === '--max-pages') {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1 || n > 80) return '--max-pages takes a number from 1 to 80';
      args.maxPages = n;
    } else if (flag === '--site') {
      const dir = path.resolve(root, value);
      if (!value || (dir !== root && !dir.startsWith(root + path.sep))) {
        return '--site must be a folder inside this project, e.g. --site=apps/web/out';
      }
      args.siteAsIs = dir;
    } else if (flag === '--out' && value) args.out = path.resolve(value);
    else return `unknown option ${arg.replace(/[^\w=/.,-]/g, '').slice(0, 40)}`;
  }
  return args;
}

async function audit(argv: string[]): Promise<number> {
  const root = process.cwd();
  const { config, problems } = loadConfig(root);
  for (const problem of problems) console.error(`doyen: ${problem}`);
  const args = parseAuditArgs(argv, root);
  if (typeof args === 'string') {
    console.error(`doyen audit: ${args}`);
    return 2;
  }
  const outDir = args.out ?? path.join(stateDir(root), 'audits', timestamp());
  const pageCount = args.pages.length || config.pages.length || 1;
  const result = await runAudit({
    root,
    config,
    pages: args.pages,
    crawl: args.crawl,
    maxPages: args.maxPages || (args.crawl ? 12 : pageCount),
    deep: args.deep,
    siteAsIs: args.siteAsIs,
    build: args.build,
    impeccable: args.impeccable,
    outDir,
    env: process.env,
    log: (line) => console.error(`doyen audit: ${line}`),
  });
  const report = result.pages.length ? writeAuditHtml(result, outDir) : null;
  console.log(
    args.json
      ? JSON.stringify({ code: auditExitCode(result), report, ...result })
      : renderAuditText(result, report),
  );
  return auditExitCode(result);
}

/** Folders that hold a built site, including in apps/* and packages/* of a monorepo. */
function builtSites(root: string): string[] {
  const found: string[] = [];
  const bases = [root];
  for (const group of ['apps', 'packages']) {
    const dir = path.join(root, group);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) bases.push(path.join(dir, name));
  }
  for (const base of bases) {
    for (const out of ['dist', 'out', 'build']) {
      if (existsSync(path.join(base, out, 'index.html'))) found.push(path.join(base, out));
    }
  }
  return found;
}

function scan(argv: string[]): number {
  const root = process.cwd();
  const { config, problems } = loadConfig(root);
  const configured = existsSync(path.join(root, '.doyen', 'project.json'));
  const sites = builtSites(root);
  const site = config.siteDir ?? sites[0] ?? null;
  const locales = site
    ? readdirSync(site).filter(
        (name) =>
          /^[a-z]{2}(-[A-Z]{2})?$/.test(name) && existsSync(path.join(site, name, 'index.html')),
      )
    : [];
  const lines = [
    projectLine(root) || 'Project: no package.json or index.html here',
    `Settings: ${configured ? '.doyen/project.json' : 'none (.doyen/project.json not found)'}`,
    ...problems.map((p) => `  ${p}`),
    `Built site: ${sites.length ? sites.map((s) => relativePath(root, s) || '.').join(', ') : 'none found (build first, or set siteDir)'}`,
    `Languages in the built site: ${locales.length ? locales.join(', ') : 'none found as folders'}`,
  ];
  const suggestion = {
    // Written into a file the project commits, so it has to read the same on every system.
    ...(site && site !== root ? { siteDir: relativePath(root, site) } : {}),
    pages: config.pages.length
      ? config.pages
      : locales.length
        ? locales.map((l) => `/${l}/`)
        : ['/'],
    viewports: config.viewports,
    budgets: config.budgets,
    fonts: config.fonts,
    knownDrafts: config.knownDrafts,
  };
  if (!configured) {
    lines.push('Suggested .doyen/project.json:', JSON.stringify(suggestion, null, 2));
    if (argv.includes('--write')) {
      mkdirSync(path.join(root, '.doyen'), { recursive: true });
      writeFileSync(
        path.join(root, '.doyen', 'project.json'),
        `${JSON.stringify(suggestion, null, 2)}\n`,
      );
      lines.push('Written to .doyen/project.json.');
    }
  }
  console.log(lines.join('\n'));
  return 0;
}

/** A yes from a person at a terminal; nothing else counts. */
async function confirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('doyen: this needs a person at a terminal, so it does not run here.');
    return false;
  }
  const agent = underAgent();
  if (agent) {
    console.error(`doyen: not asking, because ${agent}. ${PRESENCE_HINT}`);
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await rl.question(`${question} [y/N] `)).trim());
  } finally {
    rl.close();
  }
}

async function approve(argv: string[]): Promise<number> {
  const root = process.cwd();
  const id = argv[0] ?? '';
  const pending = listApprovals(root).find((a) => a.id === id && !a.used);
  if (!pending) {
    console.error(
      `doyen approve: no open request "${id.replace(/[^0-9a-f]/g, '')}" in this project (see doyen approvals)`,
    );
    return 2;
  }
  const detail = pending.detail ?? '';
  if (!reviewable(detail)) {
    console.error(
      'doyen approve: this request does not carry an action short enough to review; not approved.',
    );
    return 1;
  }
  console.log(
    `Request ${pending.id} (class ${pending.cls}). The agent wants to run exactly this:\n`,
  );
  console.log(numbered(detail));
  console.log('');
  if (!(await confirm('Approve this exact action, once?'))) return 1;
  grantApproval(root, id);
  console.log('Approved. The agent can now run exactly that action once, within 24 hours.');
  return 0;
}

function approvals(): number {
  const list = listApprovals(process.cwd());
  if (!list.length) console.log('No requests in this project.');
  for (const a of list) {
    const state = a.used ? 'used' : a.approved ? 'approved, not used yet' : 'waiting for you';
    console.log(
      `${a.id}  ${new Date(a.created).toISOString().slice(0, 16)}  ${state.padEnd(22)} ${a.cls}  ${a.summary}`,
    );
  }
  return 0;
}

async function consent(): Promise<number> {
  const root = process.cwd();
  const script = buildScript(root);
  if (script === null) {
    console.log('This project has no build command; doyen serves it as it is.');
    return 0;
  }
  console.log(`doyen will build this project with: ${script.split('\n')[0]}`);
  console.log(
    'That runs code from this project. The approval stays until any package script or the build command changes.',
  );
  if (!(await confirm('Allow it?'))) return 1;
  recordBuildConsent(root);
  console.log('Recorded.');
  return 0;
}

async function refs(argv: string[]): Promise<number> {
  const urls = argv.filter((a) => !a.startsWith('--'));
  const out = argv.find((a) => a.startsWith('--out='))?.slice(6);
  const frames = Number(argv.find((a) => a.startsWith('--frames='))?.slice(9) ?? 6);
  if (!urls.length) {
    console.error('doyen refs: give at least one public page, e.g. doyen refs https://example.com');
    return 2;
  }
  const dir = out ? path.resolve(out) : path.join(stateDir(process.cwd()), 'refs', timestamp());
  const captures = await captureRefs(urls, dir, {
    frames: Number.isInteger(frames) && frames >= 0 && frames <= 12 ? frames : 6,
    log: (line) => console.error(`doyen refs: ${line}`),
  });
  const report = writeRefsHtml(captures, dir);
  console.log(renderRefsText(captures, report));
  return captures.every((c) => c.facts) ? 0 : 1;
}

function adr(argv: string[]): number {
  const title = argv.join(' ').trim();
  if (!title) {
    console.error(
      'doyen adr: give the decision a title, e.g. doyen adr Booking hands off to Fresha',
    );
    return 2;
  }
  console.log(`Written: ${path.relative(process.cwd(), newAdr(process.cwd(), title))}`);
  return 0;
}

/**
 * `doyen stack`: the stack adviser. At a terminal with no arguments it asks the spec's mandatory
 * inputs (§6.1); non-interactive use passes them as flags (an agent pipes answers in, it does not
 * get a prompt it could ignore).
 */
async function stackCommand(argv: string[]): Promise<number> {
  const parsed = parseStackArgs(argv);
  if (typeof parsed === 'string') {
    console.error(parsed);
    return 2;
  }
  let { inputs } = parsed;
  const missing = !inputs.type || !inputs.description ? ['--type', 'a description'] : [];
  if (missing.length && process.stdin.isTTY && process.stdout.isTTY && !underAgent()) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (!inputs.type) {
        const answer = (
          await rl.question(
            `Product type (${['marketing', 'dashboard', 'commerce', 'bookings', 'realtime', 'b2b', 'pwa', 'api'].join(', ')})? `,
          )
        )
          .trim()
          .toLowerCase();
        if (!answer) {
          console.error(
            'doyen stack: give --type and a description, e.g. doyen stack "booking site for a clinic" --type=bookings',
          );
          return 2;
        }
        inputs = { ...inputs, type: answer };
      }
      if (!inputs.description) {
        inputs = {
          ...inputs,
          description: (await rl.question('One line about the product? ')).trim(),
        };
      }
      const ask = async (
        key: 'seo' | 'languages' | 'hosting' | 'budget' | 'team',
        label: string,
      ) => {
        const answer = (await rl.question(`${label}? (blank = not stated) `)).trim();
        if (!answer) return;
        if (key === 'seo') inputs = { ...inputs, seo: /^y/i.test(answer) };
        else if (key === 'languages')
          inputs = {
            ...inputs,
            languages: answer
              .split(',')
              .map((l) => l.trim().toLowerCase())
              .filter(Boolean),
          };
        else inputs = { ...inputs, [key]: answer.slice(0, 120) } as StackInputs;
      };
      await ask('seo', 'Public pages need SEO');
      await ask('languages', 'Languages (comma separated)');
      await ask('hosting', 'Target hosting');
      await ask('budget', 'Budget (low/medium/high)');
      await ask('team', 'Team experience');
    } finally {
      rl.close();
    }
  } else if (missing.length) {
    console.error(
      `doyen stack: give --type and a description, e.g. doyen stack "booking site for a clinic" --type=bookings --seo=yes --languages=en,ar --budget=low`,
    );
    return 2;
  }
  const advice = advise(inputs);
  console.log(renderAdvice(advice));
  if (parsed.adr) {
    console.log(`\nWritten: ${writeStackAdr(process.cwd(), advice)}`);
  }
  return 0;
}

async function release(argv: string[]): Promise<number> {
  const root = process.cwd();
  const target = argv[0] as ReleaseTarget;
  if (target !== 'staging' && target !== 'production' && target !== 'rollback') {
    console.error('doyen release: staging, production or rollback');
    return 2;
  }
  const argvOf = releaseCommand(root, target);
  if (!argvOf) {
    console.error(
      `doyen release: no ${target} command in .doyen/project.json. Add "release": { "${target}": ["your", "command"] } first; doyen never guesses one.`,
    );
    return 2;
  }
  // Spec §12.5: production sits behind a separate approval AND a rollback plan.
  if (target === 'production' && !releaseCommand(root, 'rollback')) {
    console.error(
      'doyen release: production needs a rollback plan first. Add "release": { "rollback": ["your", "rollback", "command"] } to .doyen/project.json, then deploy.',
    );
    return 2;
  }
  if (target === 'production') {
    console.log(`Production deploy with: ${argvOf.join(' ')}`);
    console.log(`Rollback plan on file: ${releaseCommand(root, 'rollback')!.join(' ')}`);
    if (!(await confirm('Deploy to production now?'))) return 1;
  } else if (!hasReleaseConsent(root, argvOf)) {
    console.log(
      `${target === 'rollback' ? 'Rollback' : 'Staging deploy'} with: ${argvOf.join(' ')}`,
    );
    if (
      !(await confirm(
        target === 'rollback'
          ? 'Allow doyen to run this rollback command, now and later?'
          : 'Allow doyen to run this command for staging, now and later?',
      ))
    )
      return 1;
    recordReleaseConsent(root, argvOf);
  }
  const pages = loadConfig(root).config.pages.slice(0, 3);
  const checked = await runCheck({
    root,
    staticOnly: false,
    paths: pages.length ? pages : ['/'],
    env: process.env,
  });
  const blocking = checked.findings.filter((f) => !f.advisory);
  if (blocking.length) {
    console.error(`doyen release: not released; the check found ${blocking.length} problem(s):`);
    for (const f of blocking.slice(0, 8)) console.error(`  ${f.area} ${f.text}`);
    return 1;
  }
  const result = runRelease(root, argvOf, process.env);
  recordRelease(
    root,
    {
      target,
      time: new Date().toISOString(),
      fingerprint: fingerprint(root),
      ok: result.ok,
      url: result.url,
    },
    process.env,
  );
  console.log(
    result.ok
      ? target === 'rollback'
        ? 'Rolled back.'
        : `Released to ${target}.`
      : `The ${target} command failed:`,
  );
  console.log(result.tail);
  console.log(
    result.url ? `Address the command reported: ${result.url}` : 'The command printed no address.',
  );
  const history = listReleases(root).slice(-3);
  if (history.length) {
    console.log('\nRecent releases (newest last):');
    for (const r of history) {
      console.log(
        `  ${r.time.slice(0, 16)}  ${r.target.padEnd(10)} ${r.ok ? 'ok  ' : 'FAIL'}  ${r.url ?? ''}`,
      );
    }
  }
  return result.ok ? 0 : 1;
}

function catalog(argv: string[]): number {
  const [action = 'search', ...rest] = argv;
  const entries = loadCatalog();
  if (action === 'refresh') {
    const { updated, failed } = refreshCatalog();
    console.log(
      `Read ${updated} packages from the registry${failed.length ? `; not found: ${failed.join(', ')}` : ''}.`,
    );
    return failed.length ? 1 : 0;
  }
  if (action === 'show') {
    const wanted = rest.join(' ').toLowerCase();
    const entry = entries.find(
      (e) => e.name.toLowerCase() === wanted || e.packages.includes(wanted),
    );
    if (!entry) {
      console.error(`doyen catalog: no entry named "${wanted.replace(/[^\w @./-]/g, '')}"`);
      return 2;
    }
    console.log(renderEntry(entry));
    return 0;
  }
  if (action !== 'search') {
    console.error('doyen catalog: use search, show or refresh');
    return 2;
  }
  const found = searchCatalog(entries, rest.join(' '));
  if (!found.length) {
    console.log(
      'Nothing in the catalogue matches. It lists candidates, not every library; check the project first.',
    );
    return 0;
  }
  console.log(found.map(renderEntry).join('\n\n'));
  console.log(
    '\nCandidates only: check the exact package, version and licence for this use before adding one (doyen deps plan).',
  );
  return 0;
}

async function deps(argv: string[]): Promise<number> {
  const cwd = process.cwd();
  const [action = 'status', ...rest] = argv;
  const dev = rest.includes('--dev');
  const workspace = rest.find((a) => a.startsWith('--workspace='))?.slice('--workspace='.length);
  const specs = rest.filter((a) => !a.startsWith('--'));
  if (action === 'status') {
    const p = inspectProject(cwd);
    console.log(`Project root: ${p.root}`);
    console.log(
      `Package manager: ${p.manager ?? 'none detected'}${p.declared ? ` (declared ${p.declared})` : ''}`,
    );
    console.log(`Lockfiles: ${p.lockfiles.join(', ') || 'none'}`);
    for (const pkg of p.packages)
      console.log(`  workspace ${pkg.name}  ${path.relative(p.root, pkg.dir)}`);
    return 0;
  }
  if (action === 'verify') {
    const result = verifyDependencies(cwd);
    console.log(
      `doyen deps verify: ${result.problems.length} problem${result.problems.length === 1 ? '' : 's'}`,
    );
    for (const p of result.problems) console.log(`  PROBLEM ${p}`);
    for (const n of result.notes) console.log(`  note    ${n}`);
    return result.problems.length ? 1 : 0;
  }
  if (action === 'restore') {
    const restored = restoreLast(inspectProject(cwd).root);
    console.log(
      restored.length
        ? `Restored: ${restored.join(', ')}`
        : 'Nothing to restore (or the files changed since; left alone).',
    );
    return 0;
  }
  if (action !== 'plan' && action !== 'add') {
    console.error('doyen deps: use plan, add, verify or restore');
    return 2;
  }
  if (!specs.length) {
    console.error(
      `doyen deps ${action}: name at least one package, e.g. doyen deps ${action} dayjs`,
    );
    return 2;
  }
  const plan = planInstall(cwd, specs, { dev, workspace });
  console.log(renderPlan(plan));
  if (action === 'plan') return plan.problems.length ? 1 : 0;
  if (plan.problems.length) {
    console.error('doyen deps add: not installed until the problems above are settled.');
    return 1;
  }
  const flagged = plan.items.some((i) => i.flags.length);
  if (
    flagged &&
    !rest.includes('--yes') &&
    !(await confirm('Install anyway, with the warnings above?'))
  ) {
    return 1;
  }
  const result = addDependencies(plan, process.env);
  for (const [name, version] of Object.entries(result.installed)) {
    console.log(
      `  ${name}: ${version ? `installed ${version}` : 'not installed'}; ${result.resolves[name] ? 'resolves' : 'does NOT resolve'} from ${path.relative(plan.project.root, plan.target) || '.'}`,
    );
  }
  if (!result.ok) {
    console.log(`The install did not finish cleanly:\n${result.output}`);
    if (result.restored.length) console.log(`Put back: ${result.restored.join(', ')}`);
    return 1;
  }
  console.log(
    'Installed. Next: use it, then run doyen check (or doyen audit) to verify the feature, not just the install.',
  );
  return 0;
}

function installCommand(argv: string[], remove: boolean): number {
  const named = argv.filter((a): a is Target => ['cli', 'claude', 'codex'].includes(a));
  const targets: Target[] = named.length ? named : ['cli', 'claude', 'codex'];
  const steps = install(targets, process.env, remove);
  for (const step of steps) {
    console.log(`${step.ok ? 'ok  ' : 'FAIL'} ${step.target.padEnd(7)} ${step.text}`);
  }
  return steps.every((s) => s.ok) ? 0 : 1;
}

function doctor(): number {
  const rows: [string, boolean, string][] = [];
  const [major, minor] = process.versions.node.split('.').map(Number);
  rows.push(['Node.js', major! > 22 || (major === 22 && minor! >= 19), process.versions.node]);
  const browser = findBrowser();
  rows.push([
    'Chromium or Chrome',
    !!browser,
    browser ?? 'not found — set DOYEN_CHROME to its path',
  ]);
  const git = run('git', ['--version']);
  rows.push(['git', !!git, git ?? 'not found']);
  const claude = run('claude', ['--version']);
  rows.push(['Claude Code', !!claude, claude ?? 'not found (optional)']);
  const codex = run('codex', ['--version']);
  rows.push(['Codex', !!codex, codex ?? 'not found (optional)']);
  const state = installState(process.env);
  rows.push(['doyen command', state.cli, state.cli ? 'linked' : 'not linked (doyen install cli)']);
  if (state.claude !== null) {
    rows.push([
      'Claude Code plugin',
      state.claude,
      state.claude ? 'installed' : 'not installed (doyen install claude)',
    ]);
  }
  if (state.codex !== null) {
    rows.push([
      'Codex plugin',
      state.codex,
      state.codex
        ? 'available (trust its hooks with /hooks)'
        : 'not installed (doyen install codex)',
    ]);
  }
  for (const [name, ok, detail] of rows)
    console.log(`${ok ? 'ok  ' : 'MISS'} ${name.padEnd(20)} ${detail}`);
  const required = rows.slice(0, 3).every(([, ok]) => ok);
  return required ? 0 : 1;
}

async function dashboard(argv: string[]): Promise<number> {
  const watch = argv.includes('--watch');
  const { snapshot } = await import('../console/data.ts');
  const { renderDashboard, writeDashboard } = await import('../console/dashboard.ts');
  // The optional apps are looked up once: asking Flatpak every few seconds is not worth it.
  const apps = craftStatus();
  const write = () =>
    writeDashboard(renderDashboard(snapshot(), apps, Date.now(), watch ? 5 : undefined));
  const file = write();
  console.log(`Dashboard: ${file}`);
  if (!argv.includes('--no-open')) openFile(file);
  if (!watch) return 0;
  console.log('Keeping it current every 5 seconds; press Ctrl+C to stop.');
  await new Promise<void>((resolve) => {
    const timer = setInterval(write, 5000);
    process.once('SIGINT', () => {
      clearInterval(timer);
      resolve();
    });
  });
  return 0;
}

async function lesson(argv: string[]): Promise<number> {
  const [action, id] = argv;
  if (action === 'propose') {
    const result = proposeLesson(process.cwd());
    if (typeof result === 'string') {
      console.error(`doyen lesson: not proposed — ${result}`);
      return 1;
    }
    console.log(
      `Proposed "${result.title}" (${result.id}). It waits for the user, who accepts it with \`doyen lesson accept ${result.id}\` or in the console; tell them it is there.`,
    );
    return 0;
  }
  const pending = listPending();
  if (!action) {
    if (!pending.length) console.log('No lessons are waiting.');
    for (const p of pending) {
      console.log(
        `${p.id}  ${p.project}  [${p.tags.join(', ')}]\n  ${p.title}\n  ${p.body.replace(/\n/g, '\n  ')}\n`,
      );
    }
    console.log(`Accepted lessons are kept in ${lessonsDir()}`);
    return 0;
  }
  const found = pending.find((p) => p.id === id);
  if ((action !== 'accept' && action !== 'reject') || !found) {
    console.error('doyen lesson: use accept <id> or reject <id> with an id from `doyen lessons`');
    return 2;
  }
  console.log(
    `${found.title}\n\n${found.body}\n\nproject: ${found.project} · tags: ${found.tags.join(', ')}\n`,
  );
  const question =
    action === 'accept'
      ? 'Keep this lesson? Later sessions on matching projects will be shown it.'
      : 'Discard this lesson?';
  if (!(await confirm(question))) return 1;
  if (action === 'accept') console.log(`Kept: ${acceptLesson(found.id)}`);
  else {
    rejectLesson(found.id);
    console.log('Discarded.');
  }
  return 0;
}

async function craft(argv: string[]): Promise<number> {
  const [action, name] = argv;
  const list = craftStatus();
  if (!action || action === 'status') {
    console.log(renderStatus(list));
    return 0;
  }
  const status = list.find((s) => s.app === name);
  if ((action !== 'install' && action !== 'remove') || !status) {
    console.error(
      `doyen craft: use install or remove with one of: ${Object.keys(APPS).join(', ')}`,
    );
    return 2;
  }
  const steps =
    action === 'install' ? installPlan(status.app, status) : removePlan(status.app, status);
  if (!steps.length) {
    console.log(
      action === 'install'
        ? `${status.app} is already installed and connected.`
        : `${status.app} is not connected to any agent.`,
    );
    return 0;
  }
  console.log(`doyen craft ${action} ${status.app} will run, in order:\n`);
  for (const step of steps) console.log(`  ${step.why}:\n    ${step.argv.join(' ')}`);
  if (action === 'remove')
    console.log(
      `\nThe app itself stays. To remove it too: flatpak uninstall --user ${APPS[status.app].id}`,
    );
  console.log('');
  if (!(await confirm('Run these steps?'))) return 1;
  if (!runSteps(steps)) return 1;
  console.log(
    action === 'install'
      ? `\nDone. Start a new agent session to use ${status.app}; the doyen:${status.app === 'figcraft' ? 'design-comp' : 'motion-asset'} skill explains how.`
      : '\nDone.',
  );
  return 0;
}

async function consoleCommand(argv: string[]): Promise<number> {
  const { renderSnapshot, snapshot } = await import('../console/data.ts');
  // Approving needs a person at a real terminal; anything else gets the read-only picture.
  if (argv.includes('--text') || !process.stdin.isTTY || !process.stdout.isTTY) {
    console.log(renderSnapshot(snapshot()));
    return 0;
  }
  try {
    const { runConsole } = await import('../console/app.ts');
    return await runConsole();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ERR_MODULE_NOT_FOUND') throw error;
    console.log(renderSnapshot(snapshot()));
    console.error(
      '\n(The live console needs its packages: run `npm ci` in the Doyen plugin folder.)',
    );
    return 0;
  }
}

async function chatCommand(argv: string[]): Promise<number> {
  const split = argv.indexOf('--');
  const own = split >= 0 ? argv.slice(split + 1) : [];
  if (split >= 0) argv = argv.slice(0, split);
  const at = argv.indexOf('--model');
  const model = at >= 0 ? argv[at + 1] : undefined;
  const folder = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--model');
  const dir = path.resolve(folder ?? process.cwd());
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('doyen chat needs a terminal you can type in.');
    return 2;
  }
  if (argv.includes('--claude')) {
    const { runClaudeItself } = await import('../chat/itself.ts');
    return await runClaudeItself(dir, own);
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(
      'doyen chat needs an API key in ANTHROPIC_API_KEY. Doyen does not use a Claude plan behind its own screen;\nuse `doyen chat --claude` to run Claude Code itself with a plan.',
    );
    return 2;
  }
  const { runChat } = await import('../chat/app.ts');
  return await runChat(dir, model);
}

export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === 'check') return await checkMain(rest);
    if (command === 'audit') return await audit(rest);
    if (command === 'scan') return scan(rest);
    if (command === 'doctor') return doctor();
    if (command === 'deps') return await deps(rest);
    if (command === 'catalog') return catalog(rest);
    if (command === 'refs') return await refs(rest);
    if (command === 'adr') return adr(rest);
    if (command === 'stack') return await stackCommand(rest);
    if (command === 'release') return await release(rest);
    if (command === 'install') return installCommand(rest, false);
    if (command === 'uninstall') return installCommand(rest, true);
    if (command === 'approve') return await approve(rest);
    if (command === 'approvals') return approvals();
    if (command === 'consent') return await consent();
    if (command === 'craft') return await craft(rest);
    if (command === 'dashboard') return await dashboard(rest);
    if (command === 'lesson' || command === 'lessons') return await lesson(rest);
    if (command === 'chat') return await chatCommand(rest);
    if (command === 'console' || (!command && process.stdin.isTTY && process.stdout.isTTY)) {
      return await consoleCommand(rest);
    }
    console.log(HELP);
    return command && command !== 'help' && command !== '--help' ? 2 : 0;
  } catch (error) {
    console.error(`doyen: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}
