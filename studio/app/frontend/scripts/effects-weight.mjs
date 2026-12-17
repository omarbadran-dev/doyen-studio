// Prints what each site effect adds to a page, minified and gzipped, with React
// left out (the site has it already). Run with: npm run effects-weight
import { rolldown } from 'rolldown'
import { gzipSync } from 'node:zlib'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const kit = new URL('../src/kit3d/effects.tsx', import.meta.url).pathname
const dir = mkdtempSync(join(tmpdir(), 'doyen-effects-'))

export async function weigh(names) {
  const entry = join(dir, `${names.join('-')}.js`)
  writeFileSync(entry, `export { ${names.join(', ')} } from ${JSON.stringify(kit)}\n`)
  const bundle = await rolldown({ input: entry, external: ['react', 'react/jsx-runtime'], logLevel: 'silent' })
  const { output } = await bundle.generate({ format: 'esm', minify: true })
  return gzipSync(output[0].code).length
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const names of [['useColorFlood'], ['GrainDissolve'], ['CursorReveal'], ['ParticleText'], ['useColorFlood', 'GrainDissolve', 'CursorReveal', 'ParticleText']])
    console.log(`${names.join(' + ')}: ${(await weigh(names) / 1024).toFixed(2)} KB gzipped`)
}
