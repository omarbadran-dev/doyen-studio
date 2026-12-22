import { test } from 'node:test'
import assert from 'node:assert/strict'
import { installLine, LIBRARIES, slug } from '../src/libraries.ts'

const by = (id) => LIBRARIES.find((l) => l.id === id)

test('the ten libraries from 2026-12-20 are all listed once, each on its own https site', () => {
  assert.equal(LIBRARIES.length, 10)
  assert.equal(new Set(LIBRARIES.map((l) => l.id)).size, 10)
  for (const l of LIBRARIES) {
    assert.match(l.site, /^https:\/\/[^/]+\/$/)
    for (const lang of ['ar', 'en']) {
      assert.ok(l.use[lang].length > 10, `${l.name} use ${lang}`)
      assert.ok(l.licence[lang].length > 10, `${l.name} licence ${lang}`)
    }
  }
})

test('a typed name becomes the registry spelling', () => {
  assert.equal(slug('ButtonBase'), 'button-base')
  assert.equal(slug('  card resize '), 'card-resize')
  assert.equal(slug('x; rm -rf ~'), 'x-rm-rf')
  assert.equal(slug('$(whoami)'), 'whoami')
})

test('install lines use each library’s own command, and none is made up for the rest', () => {
  assert.equal(installLine(by('beui'), 'ButtonBase'), 'npx shadcn@latest add @beui/button-base')
  assert.equal(installLine(by('uiarc'), 'button'), 'npx shadcn@latest add @uiarc/button')
  assert.equal(installLine(by('boardui'), 'button-group'), 'npx boardui@latest add button-group')
  assert.equal(installLine(by('transitions'), 'card-resize'), 'npx transitions-dev add card-resize')
  assert.equal(installLine(by('libraries'), 'border-beam'), 'npm install border-beam')
  assert.equal(installLine(by('libraries'), 'left-pad'), '')
  assert.equal(installLine(by('beui'), '   '), '')
  for (const id of ['bencho', 'evilcharts', 'kobra', 'motionsites', 'horizonx'])
    assert.equal(installLine(by(id), 'anything'), '')
})

test('paid-only libraries are marked, so their page asks for the person’s own plan', () => {
  assert.deepEqual(
    LIBRARIES.filter((l) => l.paidOnly).map((l) => l.name),
    ['MotionSites', 'HorizonX'],
  )
})
