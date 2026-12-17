// Builds plugin/vendor/css-baseline.json from the web-features dataset (Apache-2.0).
//   npm pack web-features@<version>  →  tar xzf …  →  node plugin/scripts/build-css-baseline.mjs package/data.json
// Keeps only CSS compat keys with their Baseline status, so doyen ships a small index, not the dataset.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [source] = process.argv.slice(2);
if (!source) throw new Error('usage: build-css-baseline.mjs <web-features data.json>');
const data = JSON.parse(readFileSync(source, 'utf8'));
const pkg = JSON.parse(readFileSync(path.join(path.dirname(source), 'package.json'), 'utf8'));
const keys = {};
for (const [id, feature] of Object.entries(data.features)) {
  if (feature.kind !== 'feature') continue;
  for (const [key, status] of Object.entries(feature.status?.by_compat_key ?? {})) {
    if (!key.startsWith('css.')) continue;
    keys[key] = [id, status.baseline === false ? 0 : status.baseline === 'low' ? 1 : 2, status.baseline_low_date ?? null];
  }
}
const names = {};
for (const [, [id]] of Object.entries(keys)) names[id] = data.features[id].name;
const out = {
  source: `web-features ${pkg.version} (Apache-2.0, https://github.com/web-platform-dx/web-features)`,
  built: new Date().toISOString().slice(0, 10),
  // key → [feature id, 0 limited | 1 newly available | 2 widely available, date newly available]
  keys,
  names,
};
const file = path.resolve(import.meta.dirname, '..', 'vendor', 'css-baseline.json');
writeFileSync(file, JSON.stringify(out));
console.log(`${Object.keys(keys).length} CSS keys from ${Object.keys(names).length} features → ${file}`);
