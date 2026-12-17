// Builds the npm package in dist/npm at the repository root: the plugin as listed in package.json "files",
// with its TypeScript compiled to JavaScript.
//
// Node runs the .ts sources directly, but it refuses to strip types from files under
// node_modules, which is where `npm install -g doyen-studio` puts them. So the published package ships
// .js, and the few places that name a .ts file (the launchers, the hook manifests, the guard's
// rewrite of `doyen check`) are pointed at the .js file. Nothing in the source tree changes.
//
// Uses the TypeScript compiler from bench/node_modules (run `npm ci` in bench first).
// Usage: node plugin/scripts/pack-npm.mjs   then   npm publish dist/npm
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const PLUGIN = path.resolve(import.meta.dirname, '..');
const REPO = path.resolve(PLUGIN, '..');
const OUT = path.join(REPO, 'dist', 'npm');
const ts = createRequire(path.join(REPO, 'bench', 'package.json'))('typescript');

const pkg = JSON.parse(readFileSync(path.join(PLUGIN, 'package.json'), 'utf8'));

function fail(message) {
  console.error(`pack-npm: ${message}`);
  process.exit(1);
}

function compile(file) {
  const result = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2023,
      module: ts.ModuleKind.ESNext,
      verbatimModuleSyntax: true,
      rewriteRelativeImportExtensions: true,
      jsx: ts.JsxEmit.Preserve,
    },
  });
  if (result.diagnostics?.length) {
    const text = ts.formatDiagnostics(result.diagnostics, {
      getCanonicalFileName: (name) => name,
      getCurrentDirectory: () => REPO,
      getNewLine: () => '\n',
    });
    fail(`cannot compile ${path.relative(REPO, file)}\n${text}`);
  }
  return result.outputText;
}

function copy(from, to) {
  if (statSync(from).isDirectory()) {
    for (const name of readdirSync(from)) copy(path.join(from, name), path.join(to, name));
    return;
  }
  mkdirSync(path.dirname(to), { recursive: true });
  if (from.endsWith('.ts') && !from.endsWith('.d.ts')) {
    writeFileSync(to.replace(/\.ts$/, '.js'), compile(from));
  } else {
    copyFileSync(from, to);
  }
}

/** Replaces `from` with `to` in one packaged file, exactly `count` times, or stops the build. */
function rewrite(file, from, to, count) {
  const full = path.join(OUT, file);
  const text = readFileSync(full, 'utf8');
  const found = text.split(from).length - 1;
  if (found !== count)
    fail(`expected ${count} × ${JSON.stringify(from)} in ${file}, found ${found}`);
  writeFileSync(full, text.replaceAll(from, to));
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const entry of pkg.files) copy(path.join(PLUGIN, entry), path.join(OUT, entry));
copyFileSync(path.join(REPO, 'README.md'), path.join(OUT, 'README.md'));

rewrite('bin/doyen', "'../cli/main.ts'", "'../cli/main.js'", 1);
rewrite('bin/doyen-check', "'../check/main.ts'", "'../check/main.js'", 1);
rewrite('hooks/hooks.json', '.ts\\"', '.js\\"', 4);
rewrite('hooks/codex.json', '.ts\\"', '.js\\"', 4);
rewrite('hooks/guard.js', "'main.ts'", "'main.js'", 1);

// Anything that still names a .ts file would fail at run time; stop here instead.
for (const dir of ['bin', 'chat', 'check', 'cli', 'console', 'hooks']) {
  for (const name of readdirSync(path.join(OUT, dir), { recursive: true })) {
    const file = path.join(OUT, dir, name);
    if (statSync(file).isDirectory()) continue;
    if (name.endsWith('.ts')) fail(`${dir}/${name} was not compiled`);
    const line = readFileSync(file, 'utf8')
      .split('\n')
      .find((text) => /\.ts['"`\\]/.test(text));
    if (line) fail(`${dir}/${name} still names a .ts file: ${line.trim()}`);
  }
}

const published = { ...pkg };
for (const key of ['private', 'devDependencies', 'scripts']) delete published[key];
writeFileSync(path.join(OUT, 'package.json'), `${JSON.stringify(published, null, 2)}\n`);

console.log(
  `pack-npm: ${published.name}@${published.version} ready in ${path.relative(REPO, OUT)}`,
);
