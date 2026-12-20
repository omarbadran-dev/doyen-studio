// A quiet notice in the corner when a newer Studio is out, so nobody has to open About to
// find it (#260). It checks once when Studio opens, and stays closed once closed.
import { useEffect, useState } from 'react'
import { UpdateService, type Update } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { useSettings } from '../settings'

export default function UpdateNotice() {
  const { t } = useSettings()
  const [update, setUpdate] = useState<Update | null>(null)
  const [closed, setClosed] = useState(false)
  useEffect(() => {
    // A little after opening, so it doesn't compete with the first screen.
    const timer = setTimeout(() => UpdateService.Check().then(setUpdate, () => {}), 4000)
    return () => clearTimeout(timer)
  }, [])
  if (!update?.newer || closed) return null
  return (
    <div className="update-notice arrive" role="status">
      <span>{t.about.newVersion(update.latest)}</span>
      <button className="link small" onClick={() => UpdateService.Open().catch(() => {})}>
        {t.about.download}
      </button>
      <button className="icon-button small-x" aria-label={t.common.close} title={t.common.close} onClick={() => setClosed(true)}>
        ✕
      </button>
    </div>
  )
}
