// The opening screen: the eye arrives, the Eye of Horus lines are drawn under it,
// a dua appears, and the studio opens. A click or a key goes straight in.
import { useEffect, useState } from 'react'
import { useSettings } from './settings'
import { HorusEye, Wordmark } from './ui/Brand'
import { randomDua } from './ui/duas'
import { Flag } from './ui/Flag'
import { Pyramids } from './ui/icons'

const LENGTH = 3200
const CALM_LENGTH = 1000
const FADE = 550

export default function Loading({ onDone }: { onDone: () => void }) {
  const { t, lang, settings, calm } = useSettings()
  const [dua] = useState(randomDua)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    const length = calm ? CALM_LENGTH : LENGTH
    const fade = setTimeout(() => setLeaving(true), length - FADE)
    const done = setTimeout(onDone, length)
    const skip = () => onDone()
    window.addEventListener('keydown', skip)
    return () => {
      clearTimeout(fade)
      clearTimeout(done)
      window.removeEventListener('keydown', skip)
    }
  }, [])

  return (
    <div className={`loading ${leaving ? 'leaving' : ''}`} onClick={onDone} title={t.loading.skip}>
      <div className="lattice-fade center" aria-hidden="true">
        <div className="lattice accent" />
      </div>
      <HorusEye />
      <div className="loading-name">
        <Wordmark width={170} />
        <span dir="ltr">Studio</span>
      </div>
      {settings.palestine && (
        <div className="loading-dua">
          <p className="dua-text" dir="rtl" lang="ar">
            {dua.ar}
          </p>
          {lang === 'en' && <p className="muted">{dua.en}</p>}
        </div>
      )}
      <p className="muted small" role="status">
        {t.loading.preparing}
      </p>
      <p className="loading-egypt muted small">
        <Pyramids />
        {t.about.made}
      </p>
      {settings.palestine && (
        <div className="loading-flag">
          <Flag width={44} label={t.palestine.flag} />
          <span>{t.palestine.note}</span>
        </div>
      )}
    </div>
  )
}
