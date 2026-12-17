// A Mermaid diagram from a note. Mermaid draws it in strict mode, and the
// drawing is shown as a picture, so nothing in it can run.
import mermaid from 'mermaid'
import { useEffect, useState } from 'react'
import { useSettings } from '../../settings'

let count = 0

export default function Diagram({ code }: { code: string }) {
  const { dark } = useSettings()
  const [svg, setSvg] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'default', htmlLabels: false, flowchart: { htmlLabels: false } })
    mermaid.render(`diagram-${++count}`, code).then(
      (result) => setSvg(result.svg),
      () => setFailed(true),
    )
  }, [code, dark])

  if (failed)
    return (
      <pre dir="ltr" className="diagram-failed">
        {code}
      </pre>
    )
  if (!svg) return null
  return <img className="diagram" alt="" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />
}
