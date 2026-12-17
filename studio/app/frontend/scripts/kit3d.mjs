// Writes the JavaScript copies of the 3D kit (src/kit3d/js), for sites that do
// not use TypeScript. Run with: npm run kit3d. A test checks they are current.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const dir = new URL('../src/kit3d/', import.meta.url).pathname

/** The JavaScript form of one kit file, as this script writes it. */
export function toJavaScript(source) {
  return ts
    .transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve, verbatimModuleSyntax: false },
    })
    .outputText.replace(/^export \{\};\n/m, '')
}

export const kitFiles = () => readdirSync(dir).filter((name) => /\.tsx?$/.test(name))
export const jsName = (name) => name.replace(/\.ts$/, '.js').replace(/\.tsx$/, '.jsx')
export const kitDir = dir

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(join(dir, 'js'), { recursive: true })
  for (const name of kitFiles()) writeFileSync(join(dir, 'js', jsName(name)), toJavaScript(readFileSync(join(dir, name), 'utf8')))
  console.log('kit3d/js written')
}
