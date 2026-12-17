// About: what Studio is, and where it comes from.
import { useEffect, useState } from 'react'
import { Clipboard } from '@wailsio/runtime'
import { LogService, UpdateService, type AppInfo, type Update } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { useSettings } from '../settings'
import { Eye, Wordmark } from '../ui/Brand'
import { Falcon } from '../ui/Falcon'
import { Lotus, Pyramids } from '../ui/icons'

export default function About({ info }: { info: AppInfo | null }) {
  const { t } = useSettings()
  return (
    <div className="about view">
      <div className="lattice-fade top" aria-hidden="true">
        <div className="lattice" />
      </div>
      <Eye size={96} mood="alive" />
      <h1 className="about-name">
        <Wordmark width={150} />
        <span dir="ltr">Studio</span>
      </h1>
      <p className="lead">{t.about.what}</p>

      <section className="egypt arrive">
        <span className="egypt-art">
          <Pyramids size={84} />
          <Falcon size={40} />
        </span>
        <h2>{t.about.made}</h2>
        <p>{t.about.by}</p>
      </section>

      <p className="touches muted">
        <Lotus />
        {t.about.touches}
      </p>
      <p className="muted small">
        {t.about.version(info?.version ?? '0.1.0')}. {t.about.openSource}
      </p>
      <p className="muted small">{t.about.building(__BACKLOG__.percent)}</p>
      {!info?.browser && <NewVersion />}
      <ProblemLog />
      <Licences />
    </div>
  )
}

// NewVersion says when a newer Studio is out. It opens the installer; the system installs it.
function NewVersion() {
  const { t } = useSettings()
  const [update, setUpdate] = useState<Update | null>(null)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    UpdateService.Check().then(setUpdate, () => setUpdate(null))
  }, [])
  if (!update?.newer) return null
  return (
    <p className="small">
      {t.about.newVersion(update.latest)}{' '}
      <button className="link small" onClick={() => UpdateService.Open().catch((e) => setProblem(String(e)))}>
        {t.about.download}
      </button>
      {problem && <span className="muted"> {problem}</span>}
    </p>
  )
}

// ProblemLog copies the problems Studio showed, to paste into a report. The log
// stays on this computer, and keys, e-mail addresses and folders are left out.
function ProblemLog() {
  const { t } = useSettings()
  const [said, setSaid] = useState('')
  function copy() {
    LogService.Text()
      .then((text) => Clipboard.SetText(text))
      .then(() => setSaid(t.about.logCopied))
      .catch((e) => setSaid(String(e)))
  }
  function clear() {
    LogService.Clear()
      .then(() => setSaid(t.about.logCleared))
      .catch((e) => setSaid(String(e)))
  }
  return (
    <p className="muted small">
      {t.about.log}{' '}
      <button className="link small" onClick={copy}>
        {t.about.logCopy}
      </button>{' '}
      ·{' '}
      <button className="link small" onClick={clear}>
        {t.about.logClear}
      </button>
      {said && <span role="status"> {said}</span>}
    </p>
  )
}

// Licences shows every open-source part Studio ships, with its licence in full.
// The build writes licences.txt; it is read only when someone opens it.
function Licences() {
  const { t } = useSettings()
  const [text, setText] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  function toggle() {
    setOpen(!open)
    if (text !== null) return
    fetch('/licences.txt')
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((body) => setText(body.startsWith('<') ? t.about.licencesMissing : body))
      .catch(() => setText(t.about.licencesMissing))
  }
  return (
    <div className="licences">
      <button className="link small" aria-expanded={open} onClick={toggle}>
        {t.about.licences}
      </button>
      {open && (
        <pre className="licences-text" dir="ltr" tabIndex={0} aria-label={t.about.licences}>
          {text ?? t.about.licencesLoading}
        </pre>
      )}
    </div>
  )
}
