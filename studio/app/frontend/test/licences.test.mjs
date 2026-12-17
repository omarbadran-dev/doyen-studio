// Run with: node --test test/
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allowed, dataPackages, licenceOf, packageRoot, problems, render } from '../licences.mjs'

test('licences are told from their text', () => {
  assert.equal(licenceOf('MIT License\n\nPermission is hereby granted, free of charge, to any person'), 'MIT')
  assert.equal(licenceOf('Permission to use, copy, modify, and distribute this software for any\npurpose with or without fee'), 'ISC')
  assert.equal(licenceOf('ISC\nPermission to use, copy, modify, and/or distribute this software for any purpose'), 'ISC')
  assert.equal(licenceOf('Apache License\n                           Version 2.0, January 2004'), 'Apache-2.0')
  assert.equal(licenceOf('This repository is licensed under the Permissive License Stack'), 'MIT OR Apache-2.0')
})

test('a licence that names the GNU licences is not taken for one', () => {
  const mpl = 'Mozilla Public License, version 2.0\n\n... a Secondary License: the GNU General Public License, Version 2.0 ...'
  assert.equal(licenceOf(mpl), 'MPL-2.0')
  assert.equal(licenceOf('                    GNU GENERAL PUBLIC LICENSE\n                       Version 3'), 'GPL')
  assert.equal(licenceOf('nothing we know'), '')
})

test('a choice of licences is allowed when one of them is', () => {
  assert.ok(allowed('MIT'))
  assert.ok(allowed('(MIT OR GPL-3.0-or-later)'))
  assert.ok(allowed('EPL-2.0 OR GPL-3.0-or-later'))
  assert.ok(allowed('MIT AND BSD-3-Clause'))
  assert.ok(!allowed('MIT AND GPL-3.0-only'))
  assert.ok(!allowed('GPL-3.0-only'))
  assert.ok(!allowed(''))
})

test('the package a bundled file belongs to', () => {
  assert.equal(packageRoot('/a/node_modules/react/index.js'), '/a/node_modules/react')
  assert.equal(packageRoot('/a/node_modules/@scope/pkg/dist/x.js'), '/a/node_modules/@scope/pkg')
  assert.equal(packageRoot('/a/node_modules/x/node_modules/y/lib.js'), '/a/node_modules/x/node_modules/y')
  assert.ok(!packageRoot('/a/src/App.tsx'))
})

test('a part with no licence stops the build, and the notice lists every part', () => {
  const ok = { kind: 'npm', name: 'react', version: '19.0.0', licence: 'MIT', text: 'MIT text' }
  const none = { kind: 'go', name: 'example.com/x', version: 'v1.0.0', licence: '', text: '' }
  assert.deepEqual(problems([ok]), [])
  assert.match(problems([ok, none])[0], /example\.com\/x v1\.0\.0: no licence found/)
  const text = render([ok])
  assert.match(text, /- react 19\.0\.0 \(npm\): MIT/)
  assert.match(text, /MIT text/)
})

test('icon data packages count only when installed', () => {
  assert.deepEqual(dataPackages('/no/such/folder'), [])
  for (const file of dataPackages()) assert.match(packageRoot(file), /node_modules\/(lucide|@tabler\/icons)$/)
})
