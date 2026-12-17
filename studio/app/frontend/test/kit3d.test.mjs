// Run with: npm test  (Node 22.18 or newer reads the TypeScript itself)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { motionFor } from '../src/kit3d/motion.ts'
import { jsName, kitDir, kitFiles, toJavaScript } from '../scripts/kit3d.mjs'

const fast = { reducedMotion: false, webgl: true, cores: 8, memoryGB: 8 }

test('a 3D piece moves only where that is kind to the visitor', () => {
  assert.equal(motionFor(fast), 'moving')
  assert.equal(motionFor({ ...fast, reducedMotion: true }), 'still')
  assert.equal(motionFor({ ...fast, webgl: false }), 'picture')
  assert.equal(motionFor({ ...fast, saveData: true }), 'picture')
  assert.equal(motionFor({ ...fast, memoryGB: 2 }), 'picture')
  assert.equal(motionFor({ ...fast, cores: 2 }), 'picture')
  // Browsers that do not say how much memory or how many cores still move.
  assert.equal(motionFor({ reducedMotion: false, webgl: true }), 'moving')
})

test('the JavaScript copies of the kit match the TypeScript (npm run kit3d)', () => {
  assert.ok(kitFiles().length >= 5)
  for (const name of kitFiles()) {
    const written = readFileSync(join(kitDir, 'js', jsName(name)), 'utf8')
    assert.equal(written, toJavaScript(readFileSync(join(kitDir, name), 'utf8')), `${jsName(name)} is out of date`)
  }
})

test('kit files bring nothing from the app, so they work in any React site', () => {
  for (const name of kitFiles()) {
    const source = readFileSync(join(kitDir, name), 'utf8')
    for (const [, from] of source.matchAll(/from '([^']+)'/g))
      assert.ok(['react', 'three', '@react-three/fiber'].includes(from) || /^\.\/[a-z]+$/i.test(from), `${name} imports ${from}`)
  }
})
