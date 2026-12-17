// After `vite build`, writes the page's words into dist/index.html and dist/ar/index.html,
// so the page reads with no script and search engines see it.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const ssr = fileURLToPath(new URL('../dist-ssr/entry-server.js', import.meta.url));
const { render, head } = await import(pathToFileURL(ssr).href);

for (const [file, lang] of [
  ['index.html', 'en'],
  ['ar/index.html', 'ar'],
]) {
  const path = dist + file;
  const html = readFileSync(path, 'utf8');
  if (!html.includes('<div id="root"></div>')) throw new Error(`no empty root in ${file}`);
  const out = html
    .replace(/<title>[^<]*<\/title>\s*<!--head-->/, () => head(lang))
    .replace('<div id="root"></div>', () => `<div id="root">${render(lang)}</div>`);
  if (out.includes('<!--head-->')) throw new Error(`head marker left in ${file}`);
  writeFileSync(path, out);
  console.log(`prerendered ${file}`);
}
rmSync(fileURLToPath(new URL('../dist-ssr/', import.meta.url)), { recursive: true, force: true });
