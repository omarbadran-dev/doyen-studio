// Plain helpers for the file previews: no DOM and no viewer libraries, so the
// tests can run them in Node.

/** The Monaco language that colours a file, going by its name. */
export function languageOf(path: string): string {
  const name = path.split('/').pop()!.toLowerCase()
  if (name === 'dockerfile') return 'dockerfile'
  if (name === 'makefile') return 'plaintext'
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : ''
  return LANGUAGES[ext] ?? 'plaintext'
}

const LANGUAGES: Record<string, string> = {
  ts: 'typescript', tsx: 'typescript', mts: 'typescript', cts: 'typescript',
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  json: 'json', jsonc: 'json', css: 'css', scss: 'scss', less: 'less', html: 'html', htm: 'html',
  go: 'go', py: 'python', rb: 'ruby', rs: 'rust', java: 'java', kt: 'kotlin', swift: 'swift',
  c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', hpp: 'cpp', cs: 'csharp', php: 'php', lua: 'lua',
  sh: 'shell', bash: 'shell', zsh: 'shell', ps1: 'powershell', bat: 'bat', sql: 'sql',
  yaml: 'yaml', yml: 'yaml', toml: 'ini', ini: 'ini', xml: 'xml', svg: 'xml', md: 'markdown',
  graphql: 'graphql', dart: 'dart', r: 'r', scala: 'scala', vue: 'html', svelte: 'html',
}

/** Reads comma or tab separated values, with quoted cells as spreadsheets write them. */
export function parseTable(text: string, separator = ','): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === separator) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

/**
 * The address to show in the site view, or null. Only this computer's own
 * addresses are allowed, so the view never opens a page on the internet.
 */
export function siteAddress(input: string): string | null {
  let text = input.trim()
  if (/^\d+$/.test(text)) text = `localhost:${text}`
  if (!/^[a-z]+:\/\//i.test(text)) text = `http://${text}`
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  const host = url.hostname.toLowerCase()
  const local = host === 'localhost' || host.endsWith('.localhost') || host === '[::1]' || /^127(\.\d{1,3}){3}$/.test(host)
  return local ? url.href : null
}

/** How a model file is read by three.js. */
export function modelFormat(path: string): 'gltf' | 'stl' | 'obj' | null {
  const ext = path.toLowerCase().split('.').pop()
  if (ext === 'glb' || ext === 'gltf') return 'gltf'
  if (ext === 'stl' || ext === 'obj') return ext
  return null
}

/** The bytes of a base64 text, as the viewers want them. */
export function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}
