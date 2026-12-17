// A PDF drawn page by page with PDF.js. Its worker is bundled with the app.
import * as pdfjs from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { useEffect, useRef, useState } from 'react'
import { useSettings } from '../../settings'
import { bytesOf } from '../../preview'

pdfjs.GlobalWorkerOptions.workerSrc = worker

// Fonts, character maps and decoders ship with the app (see vite.config.ts).
const parts = (name: string) => new URL(`pdfjs/${name}/`, document.baseURI).href

export default function Pdf({ data }: { data: string }) {
  const { t } = useSettings()
  const pages = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const task = pdfjs.getDocument({
      data: bytesOf(data),
      standardFontDataUrl: parts('standard_fonts'),
      cMapUrl: parts('cmaps'),
      iccUrl: parts('iccs'),
      wasmUrl: parts('wasm'),
      // The fonts that ship with PDF.js, not whatever this computer has, drawn
      // as shapes: the letters then sit where the PDF puts them in every web
      // view (WebKitGTK on Linux spaced them wrongly through font faces).
      useSystemFonts: false,
      disableFontFace: true,
    })
    let stopped = false
    task.promise.then(async (doc) => {
      setCount(doc.numPages)
      for (let n = 1; n <= doc.numPages && !stopped; n++) {
        const page = await doc.getPage(n)
        const viewport = page.getViewport({ scale: 1.5 })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        canvas.className = 'pdf-page'
        canvas.setAttribute('aria-label', `${n} / ${doc.numPages}`)
        pages.current?.append(canvas)
        await page.render({ canvas, viewport }).promise
      }
    }, () => setFailed(true))
    return () => {
      stopped = true
      void task.destroy()
      pages.current?.replaceChildren()
    }
  }, [data])

  if (failed) return <p className="empty">{t.files.cannot}</p>
  return (
    <div className="pdf-view" ref={pages} data-pages={count} />
  )
}
