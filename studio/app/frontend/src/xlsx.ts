// Reads the cells of an Excel workbook (.xlsx) on this computer, with no
// server: the file is a zip of XML parts, and only the values are needed.
import JSZip from 'jszip'

export interface Sheet {
  name: string
  rows: string[][]
}

/** At most this many rows and columns are shown, so a huge sheet stays quick. */
export const MAX_ROWS = 2000
export const MAX_COLUMNS = 100

export async function readWorkbook(bytes: Uint8Array | ArrayBuffer): Promise<Sheet[]> {
  const zip = await JSZip.loadAsync(bytes)
  const text = async (name: string) => (await zip.file(name)?.async('string')) ?? ''
  const shared = [...(await text('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]))
  const targets = new Map<string, string>()
  for (const m of (await text('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id')
    const target = attr(m[0], 'Target')
    if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`)
  }
  const sheets: Sheet[] = []
  for (const m of (await text('xl/workbook.xml')).matchAll(/<sheet\b[^>]*>/g)) {
    const target = targets.get(attr(m[0], 'r:id') ?? '')
    if (!target) continue
    sheets.push({ name: decode(attr(m[0], 'name') ?? ''), rows: readSheet(await text(target), shared) })
  }
  return sheets
}

function readSheet(xml: string, shared: string[]): string[][] {
  const rows: string[][] = []
  for (const row of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g)) {
    const number = Number(attr(row[1] ?? row[3], 'r')) || rows.length + 1
    if (number > MAX_ROWS) break
    const cells: string[] = []
    for (const c of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(c[1], 'r')
      const column = ref ? columnOf(ref) : cells.length
      if (column >= MAX_COLUMNS) continue
      cells[column] = valueOf(attr(c[1], 't'), c[2] ?? '', shared)
    }
    while (rows.length < number - 1) rows.push([])
    rows.push(Array.from(cells, (cell) => cell ?? ''))
  }
  return rows
}

function valueOf(type: string | undefined, inner: string, shared: string[]): string {
  const value = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1]
  switch (type) {
    case 's':
      return shared[Number(value)] ?? ''
    case 'inlineStr':
      return textOf(inner)
    case 'b':
      return value === '1' ? 'TRUE' : 'FALSE'
    default: {
      if (value) return decode(value)
      // A formula that was never worked out, as from a file made by a script:
      // its formula, so the cell is not shown empty.
      const formula = /<f[^>]*>([\s\S]*?)<\/f>/.exec(inner)?.[1]
      return formula ? `=${decode(formula)}` : ''
    }
  }
}

/** "C12" → 2. */
export function columnOf(ref: string): number {
  let n = 0
  for (const letter of /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? '') n = n * 26 + letter.charCodeAt(0) - 64
  return n - 1
}

/** The text of an <si> or <is>, joining its runs and leaving out phonetic hints. */
function textOf(xml: string): string {
  return [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join('')
}

function attr(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]
}

function decode(text: string): string {
  return text.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
    return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()]!
  })
}
