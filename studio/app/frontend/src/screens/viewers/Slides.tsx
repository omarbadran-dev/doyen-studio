// A PowerPoint deck, drawn slide by slide with pptx-preview.
import { init } from 'pptx-preview'
import { useEffect, useRef, useState } from 'react'
import { useSettings } from '../../settings'
import { bytesOf } from '../../preview'

export default function Slides({ data }: { data: string }) {
  const { t } = useSettings()
  const box = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const host = box.current!
    const width = Math.min(960, Math.max(320, host.clientWidth - 48))
    // In list mode the slides scroll inside a box of this size.
    const viewer = init(host, { width, height: Math.max(240, host.clientHeight - 40), mode: 'list' })
    viewer.preview(bytesOf(data).buffer).catch(() => setFailed(true))
    return () => {
      viewer.destroy?.()
      host.replaceChildren()
    }
  }, [data])

  if (failed) return <p className="empty">{t.files.cannot}</p>
  return <div className="slides-view" ref={box} dir="ltr" />
}
