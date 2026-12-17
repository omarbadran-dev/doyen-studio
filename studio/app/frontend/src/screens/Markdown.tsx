import { lazy, Suspense, type ReactNode } from 'react'

// Mermaid is large, so it loads only for a note that has a diagram.
const Diagram = lazy(() => import('./viewers/Diagram'))

/** Opens a linked note, or returns nothing when it is not written yet. */
export type Links = (note: string) => (() => void) | undefined

// Enough Markdown for a project's notes: headings, lists, tables, code, bold and
// the [[links]] between notes. It builds elements, never HTML text, so a file
// cannot slip anything into the app.
export default function Markdown({ text, links }: { text: string; links?: Links }) {
  const inline = (part: string) => parse(part, links)
  const lines = text.split(/\r?\n/)
  const blocks: ReactNode[] = []
  let i = 0

  /** Takes every following line that matches. */
  function take(pattern: RegExp): string[] {
    const found: string[] = []
    while (i < lines.length && pattern.test(lines[i])) found.push(lines[i++])
    return found
  }

  while (i < lines.length) {
    const key = i
    const line = lines[i]
    const heading = /^(#{1,3}) +(.*)/.exec(line)
    if (line.startsWith('```')) {
      i++
      const code = take(/^(?!```)/)
      i++
      blocks.push(
        /^```\s*mermaid\b/.test(line) ? (
          <Suspense key={key}>
            <Diagram code={code.join('\n')} />
          </Suspense>
        ) : (
          <pre key={key} dir="ltr">
            {code.join('\n')}
          </pre>
        ),
      )
    } else if (heading) {
      i++
      const Heading = `h${heading[1].length}` as 'h1' | 'h2' | 'h3'
      blocks.push(
        <Heading key={key} dir="auto">
          {inline(heading[2])}
        </Heading>,
      )
    } else if (/^[-*] /.test(line)) {
      blocks.push(
        // The direction goes on the list, so its bullets sit on the reading side.
        <ul key={key} dir="auto">
          {take(/^[-*] /).map((item, n) => (
            <li key={n}>{inline(item.slice(2))}</li>
          ))}
        </ul>,
      )
    } else if (/^\d+\. /.test(line)) {
      blocks.push(
        <ol key={key} dir="auto">
          {take(/^\d+\. /).map((item, n) => (
            <li key={n}>{inline(item.replace(/^\d+\. /, ''))}</li>
          ))}
        </ol>,
      )
    } else if (line.startsWith('|')) {
      const [head, ...body] = take(/^\|/)
        .filter((row) => !/^[|\s:-]+$/.test(row))
        .map((row) => row.split('|').slice(1, -1))
      blocks.push(
        <table key={key}>
          <thead>
            <tr>
              {head?.map((cell, n) => (
                <th key={n}>{inline(cell.trim())}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, r) => (
              <tr key={r}>
                {row.map((cell, n) => (
                  <td key={n}>{inline(cell.trim())}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      )
    } else {
      i++
      if (line.trim())
        blocks.push(
          <p key={key} dir="auto">
            {inline(line)}
          </p>,
        )
    }
  }

  return <article className="markdown">{blocks}</article>
}

function parse(text: string, links: Links | undefined): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[\[[^\]]+\]\])/).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (/^`[^`]+`$/.test(part)) return <code key={i}>{part.slice(1, -1)}</code>
    if (/^\[\[[^\]]+\]\]$/.test(part)) {
      const [note, label] = part.slice(2, -2).split('|')
      const open = links?.(note.trim())
      return (
        <button key={i} type="button" className="wikilink" disabled={!open} onClick={open}>
          {label ?? note}
        </button>
      )
    }
    return part
  })
}
