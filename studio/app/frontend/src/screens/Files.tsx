// The project's files, with a preview of each.
import { draggableFile } from '../ui/filedrag'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { FileService, type Entry, type Preview } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { siteAddress } from '../preview'
import { useSettings } from '../settings'
import { Eye } from '../ui/Brand'
import { Icon } from '../ui/icons'
import Markdown, { type Links } from './Markdown'

// Each viewer, with its library, loads only when a file of its kind is opened.
const Code = lazy(() => import('./viewers/Code'))
const Pdf = lazy(() => import('./viewers/Pdf'))
const Docx = lazy(() => import('./viewers/Docx'))
const Slides = lazy(() => import('./viewers/Slides'))
const Sheet = lazy(() => import('./viewers/Sheet'))
const Model = lazy(() => import('./viewers/Model'))
const Pieces = lazy(() => import('./Pieces'))
const IconFinder = lazy(() => import('./IconFinder'))
const ReactBits = lazy(() => import('./ReactBits'))
const Libraries = lazy(() => import('./Libraries'))

export default function Files({ onError }: { onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [entries, setEntries] = useState<Entry[]>([])
  const [preview, setPreview] = useState<Preview | null>(null)
  // Instead of a file: the local site, the 3D pieces, drawing to find an icon, React Bits or the other libraries.
  const [other, setOther] = useState<'site' | 'pieces' | 'icons' | 'bits' | 'libraries' | null>(null)

  useEffect(() => {
    FileService.List().then((list) => setEntries(list ?? []), onError)
  }, [])

  const open = (path: string) =>
    FileService.Read(path).then((next) => {
      setOther(null)
      setPreview(next)
    }, onError)

  /** A note's [[link]] names a file from the project folder, without ".md". */
  const links: Links = (note) => {
    const found = entries.find((entry) => !entry.dir && entry.path === `${note}.md`)
    return found && (() => void open(found.path))
  }

  return (
    <div className="files view">
      <aside className="file-list arrive">
        <h2>{t.files.title}</h2>
        <button className={`file site-button ${other === 'site' ? 'viewing' : ''}`} onClick={() => setOther('site')}>
          <Icon name="globe" size={15} />
          {t.files.site}
        </button>
        <button className={`file site-button ${other === 'pieces' ? 'viewing' : ''}`} onClick={() => setOther('pieces')}>
          <Icon name="map" size={15} />
          {t.pieces.title}
        </button>
        <button className={`file site-button ${other === 'icons' ? 'viewing' : ''}`} onClick={() => setOther('icons')}>
          <Icon name="edit" size={15} />
          {t.icons.title}
        </button>
        <button className={`file site-button ${other === 'bits' ? 'viewing' : ''}`} onClick={() => setOther('bits')}>
          <Icon name="globe" size={15} />
          {t.reactbits.title}
        </button>
        <button className={`file site-button ${other === 'libraries' ? 'viewing' : ''}`} onClick={() => setOther('libraries')}>
          <Icon name="globe" size={15} />
          {t.libraries.title}
        </button>
        <ul dir="ltr">
          {entries.map((entry) => {
            const parts = entry.path.split('/')
            const name = parts[parts.length - 1]
            return (
              <li key={entry.path} style={{ paddingLeft: (parts.length - 1) * 14 }}>
                {entry.dir ? (
                  <span className="folder">
                    <Icon name="folder" size={15} />
                    {name}
                  </span>
                ) : (
                  <button className={`file ${entry.path === preview?.path ? 'viewing' : ''}`} onClick={() => open(entry.path)} {...draggableFile(entry.path)}>
                    <Icon name="files" size={15} />
                    {name}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </aside>

      <section className="preview arrive">
        {other === 'site' ? (
          <Site />
        ) : other === 'pieces' ? (
          <Suspense fallback={<div className="viewer-loading" />}>
            <Pieces onError={onError} />
          </Suspense>
        ) : other === 'icons' ? (
          <Suspense fallback={<div className="viewer-loading" />}>
            <IconFinder />
          </Suspense>
        ) : other === 'bits' ? (
          <Suspense fallback={<div className="viewer-loading" />}>
            <ReactBits />
          </Suspense>
        ) : other === 'libraries' ? (
          <Suspense fallback={<div className="viewer-loading" />}>
            <Libraries />
          </Suspense>
        ) : preview ? (
          <>
            <div className="preview-bar">
              <bdi className="path">{preview.path}</bdi>
            </div>
            <Suspense fallback={<div className="viewer-loading" />}>
              <Shown key={preview.path} preview={preview} links={links} />
            </Suspense>
          </>
        ) : (
          <div className="empty">
            <Eye size={64} mood="alive" />
            <h2>{t.files.choose}</h2>
            <p className="lead">{t.files.hint}</p>
          </div>
        )}
      </section>
    </div>
  )
}

function Shown({ preview, links }: { preview: Preview; links: Links }) {
  const { t } = useSettings()
  switch (preview.kind) {
    case 'markdown':
      return <Markdown text={preview.text} links={links} />
    case 'page':
      // An empty sandbox: the page's scripts do not run and it cannot touch the app.
      return <iframe className="page" sandbox="" srcDoc={preview.text} title={preview.path} />
    case 'image':
      return (
        <div className="picture">
          <img src={`data:${preview.mime};base64,${preview.data}`} alt={preview.path} />
        </div>
      )
    case 'pdf':
      return <Pdf data={preview.data} />
    case 'docx':
      return <Docx data={preview.data} />
    case 'slides':
      return <Slides data={preview.data} />
    case 'sheet':
    case 'table':
      return <Sheet data={preview.data} text={preview.text} path={preview.path} />
    case 'model':
      return <Model data={preview.data} path={preview.path} />
    case 'text':
      return <Code text={preview.text} path={preview.path} />
    default:
      return <p className="empty">{t.files.cannot}</p>
  }
}

/**
 * The project's site, running on this computer, in a view inside the app. Only
 * this computer's addresses open, and the page cannot reach the app.
 */
function Site() {
  const { t } = useSettings()
  const [typed, setTyped] = useState('')
  const [shown, setShown] = useState('')
  const [wrong, setWrong] = useState(false)
  const [round, setRound] = useState(0)

  const go = (event: FormEvent) => {
    event.preventDefault()
    const address = siteAddress(typed)
    setWrong(!address)
    if (address) {
      setShown(address)
      setTyped(address)
      setRound((n) => n + 1)
    }
  }

  return (
    <>
      <form className="preview-bar site-bar" onSubmit={go}>
        <input value={typed} dir="ltr" placeholder="localhost:5173" aria-label={t.files.address} onChange={(event) => setTyped(event.target.value)} />
        <button type="submit" className="ghost">
          {shown && siteAddress(typed) === shown ? t.files.reload : t.files.go}
        </button>
      </form>
      {wrong && <p className="site-wrong">{t.files.onlyLocal}</p>}
      {shown ? (
        <iframe key={round} className="page" src={shown} title={t.files.site} sandbox="allow-scripts allow-forms allow-same-origin" />
      ) : (
        <div className="empty">
          <Eye size={64} mood="alive" />
          <h2>{t.files.site}</h2>
          <p className="lead">{t.files.siteHint}</p>
        </div>
      )}
    </>
  )
}
