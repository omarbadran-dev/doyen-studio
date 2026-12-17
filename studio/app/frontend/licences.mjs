// Third-party licences for Studio's builds (#172). When the app is built, the
// Vite plugin in vite.config.ts lists every frontend package that ends up in
// the bundle and every Go module linked into the app, reads each one's licence,
// and ships them together as licences.txt, which the About screen opens. The
// build stops when a package's licence can't be read or isn't one Doyen has
// agreed to ship (GPL, for example), so a new dependency is looked at first.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// Licences Studio may ship: each asks for its notice to travel with the app,
// which licences.txt does. MPL-2.0 and EPL-2.0 also ask that their files'
// source stay available; we use those packages unmodified from npm and the Go
// proxy, so their source is where we got it. (EPL-2.0 comes with elkjs, which
// Mermaid uses to lay out diagrams.)
export const ALLOWED = [
  '0BSD',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC0-1.0',
  'EPL-2.0',
  'ISC',
  'MIT',
  'MPL-2.0',
  'Unlicense',
  'Zlib',
]

// Tell a licence from its text, for Go modules, which carry no licence field.
const TEXTS = [
  [/Permissive License Stack/i, 'MIT OR Apache-2.0'],
  [/Mozilla Public License,? (Version |v\. ?)?2\.0/i, 'MPL-2.0'],
  [/Apache License,?\s+Version 2\.0/i, 'Apache-2.0'],
  [/Permission is hereby granted, free of charge/i, 'MIT'],
  [/Permission to use, copy, modify,? and(\/or)? distribute this software for any\s+purpose/i, 'ISC'],
  [/This is free and unencumbered software released into the public domain/i, 'Unlicense'],
  [/CC0 1\.0 Universal/i, 'CC0-1.0'],
  [/This software is provided ['‘]as-is['’]/i, 'Zlib'],
  [/Blue Oak Model License/i, 'BlueOak-1.0.0'],
]

// The GNU licences, told by their heading only: other licences name them in passing.
const GNU = [
  [/GNU AFFERO GENERAL PUBLIC LICENSE/i, 'AGPL'],
  [/GNU LESSER GENERAL PUBLIC LICENSE/i, 'LGPL'],
  [/GNU GENERAL PUBLIC LICENSE/i, 'GPL'],
]

/** The SPDX name of a licence text, or '' when it isn't one Studio knows. */
export function licenceOf(text) {
  // The GNU licences open with their own name; others mention them further down.
  const heading = text.split('\n').find((line) => line.trim()) ?? ''
  for (const [shape, name] of GNU) if (shape.test(heading)) return name
  for (const [shape, name] of TEXTS) if (shape.test(text)) return name
  if (/Redistribution and use in source and binary forms/i.test(text))
    return /Neither the name|names of (its|the) contributors|name of the copyright holder/i.test(text) ? 'BSD-3-Clause' : 'BSD-2-Clause'
  return ''
}

/** Whether Studio may ship a package under this SPDX expression. With OR, one allowed choice is enough; with AND, every part must be allowed. */
export function allowed(expression) {
  const e = String(expression ?? '').trim().replace(/^\((.*)\)$/, '$1')
  if (!e) return false
  if (/ OR /i.test(e)) return e.split(/ OR /i).some(allowed)
  if (/ AND /i.test(e)) return e.split(/ AND /i).every(allowed)
  return ALLOWED.includes(e.replace(/^\(|\)$/g, '').trim())
}

/** The folder of the npm package a bundled file comes from, or '' for the app's own files. */
export function packageRoot(id) {
  const file = id.replace(/^\0/, '').split('?')[0].replace(/\\/g, '/')
  const at = file.lastIndexOf('/node_modules/')
  if (at < 0) return ''
  const parts = file.slice(at + '/node_modules/'.length).split('/')
  const name = parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
  return file.slice(0, at) + '/node_modules/' + name
}

const LICENCE_FILE = /^(licen[cs]e|copying|unlicense)(\.(md|txt|markdown))?$|^licen[cs]e[-.]/i

function licenceText(dir) {
  let names = []
  try {
    names = readdirSync(dir).filter((n) => LICENCE_FILE.test(n)).sort()
  } catch {
    return ''
  }
  return names.map((n) => readFileSync(join(dir, n), 'utf8').trim()).join('\n\n')
}

/** One npm package: its name, version, licence and the text that goes with it. */
export function npmEntry(root) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const field = typeof pkg.license === 'object' ? pkg.license?.type : pkg.license
  const text = licenceText(root)
  return { kind: 'npm', name: pkg.name, version: pkg.version, licence: field || licenceOf(text), text }
}

/** The Go modules linked into Studio for Windows, macOS and Linux, with the Go runtime itself. */
export function goEntries(appDir) {
  const seen = new Map()
  for (const goos of ['windows', 'darwin', 'linux']) {
    const out = execFileSync(
      'go',
      ['list', '-e', '-deps', '-f', '{{with .Module}}{{if not .Main}}{{.Path}}\t{{.Version}}\t{{.Dir}}{{with .Replace}}\t{{.Version}}\t{{.Dir}}{{end}}{{end}}{{end}}', '.'],
      { cwd: appDir, encoding: 'utf8', env: { ...process.env, GOOS: goos, CGO_ENABLED: '1', GOFLAGS: '-mod=mod' } },
    )
    for (const line of out.split('\n').filter(Boolean)) {
      const [path, version, dir, replacedVersion, replacedDir] = line.split('\t')
      if (seen.has(path)) continue
      const text = licenceText(replacedDir || dir)
      seen.set(path, { kind: 'go', name: path, version: replacedVersion || version, licence: licenceOf(text), text })
    }
  }
  const goroot = execFileSync('go', ['env', 'GOROOT'], { encoding: 'utf8' }).trim()
  const goVersion = execFileSync('go', ['env', 'GOVERSION'], { encoding: 'utf8' }).trim()
  const goText = licenceText(goroot)
  const entries = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
  return [{ kind: 'go', name: 'Go (runtime and standard library)', version: goVersion, licence: licenceOf(goText), text: goText }, ...entries]
}

/** What stops the build: a package with no licence Studio can read, or one it hasn't agreed to ship. */
export function problems(entries) {
  return entries
    .filter((e) => !allowed(e.licence))
    .map((e) => `${e.name} ${e.version}: ${e.licence ? `licence ${e.licence} is not on the list Studio ships` : 'no licence found'}`)
}

/** licences.txt: a heading, a short list, then every licence text in full. */
export function render(entries) {
  const head = [
    'Doyen Studio includes open-source software from the people and projects below.',
    'Each part keeps its own licence, given in full after the list.',
    '',
  ]
  const list = entries.map((e) => `- ${e.name} ${e.version} (${e.kind === 'go' ? 'Go' : 'npm'}): ${e.licence}`)
  const texts = entries.map((e) =>
    [`${'='.repeat(72)}`, `${e.name} ${e.version}: ${e.licence}`, '', e.text || `(The package carries no licence file; its declared licence is ${e.licence}.)`].join('\n'),
  )
  return [...head, ...list, '', ...texts, ''].join('\n')
}

// Packages whose data the build writes into a file of its own, which Vite
// doesn't see as part of the bundle: the icon shapes come from these.
const SHIPPED_AS_DATA = ['lucide', '@tabler/icons']

/** The package files of SHIPPED_AS_DATA that are installed, as if they were in the bundle. */
export function dataPackages(frontendDir = import.meta.dirname) {
  return SHIPPED_AS_DATA.map((name) => join(frontendDir, 'node_modules', name, 'package.json')).filter((file) => existsSync(file))
}

/** Every npm package in the bundle, from the files Vite put in it. */
export function npmEntries(moduleIds) {
  const roots = new Set(moduleIds.map(packageRoot).filter((r) => r && existsSync(join(r, 'package.json'))))
  return [...roots]
    .map(npmEntry)
    .filter((e, i, all) => all.findIndex((o) => o.name === e.name && o.version === e.version) === i)
    .sort((a, b) => a.name.localeCompare(b.name))
}

