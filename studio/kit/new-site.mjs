#!/usr/bin/env node
// Creates a new website from the kit and installs every library in one step.
//   node studio/kit/new-site.mjs <folder>
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const target = process.argv[2];
if (!target) {
  console.error('usage: node studio/kit/new-site.mjs <folder>');
  process.exit(1);
}
const dir = path.resolve(target);
if (existsSync(dir) && readdirSync(dir).length) {
  console.error(`${dir} is not empty; choose a new folder.`);
  process.exit(1);
}
cpSync(fileURLToPath(new URL('./template', import.meta.url)), dir, { recursive: true });

const manifest = path.join(dir, 'package.json');
const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
pkg.name = path.basename(dir).toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'site';
writeFileSync(manifest, `${JSON.stringify(pkg, null, 2)}\n`);

console.log(`Installing every library into ${dir} ...`);
const npm = spawnSync('npm install', { cwd: dir, stdio: 'inherit', shell: true });
if (npm.status === 0) console.log(`\nDone. Next:\n  cd "${dir}"\n  npm run dev`);
process.exit(npm.status ?? 1);
