// A Word document, laid out by docx-preview inside the app.
import { renderAsync } from 'docx-preview'
import { useEffect, useRef, useState } from 'react'
import { useSettings } from '../../settings'
import { bytesOf } from '../../preview'

export default function Docx({ data }: { data: string }) {
  const { t } = useSettings()
  const box = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const host = box.current!
    renderAsync(bytesOf(data), host, undefined, {
      inWrapper: true,
      ignoreLastRenderedPageBreak: true,
      useBase64URL: true, // pictures stay inside the page, as data addresses
      renderComments: false,
    }).catch(() => setFailed(true))
    return () => host.replaceChildren()
  }, [data])

  if (failed) return <p className="empty">{t.files.cannot}</p>
  return <div className="doc-view" ref={box} dir="ltr" />
}
