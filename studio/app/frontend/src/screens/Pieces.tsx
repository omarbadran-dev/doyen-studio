// The 3D kit: pieces to drop into the project's site, each previewed here as it
// will look, moving, still (for less motion) or as a picture (for slow phones).
import { Clipboard } from '@wailsio/runtime'
import { useEffect, useState } from 'react'
import { ComponentService, type Added, type Site } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import FloatingShape from '../kit3d/FloatingShape'
import ParticleField from '../kit3d/ParticleField'
import type { Motion } from '../kit3d/motion'
import WaveGrid from '../kit3d/WaveGrid'
import { useSettings } from '../settings'
import { Segmented } from '../ui/Segmented'
import Effects from './Effects'
import Moves from './Moves'

const PIECES = [
  { id: 'floating-shape', Piece: FloatingShape },
  { id: 'particle-field', Piece: ParticleField },
  { id: 'wave-grid', Piece: WaveGrid },
] as const

export default function Pieces({ onError }: { onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [site, setSite] = useState<Site | null>(null)
  const [motion, setMotion] = useState<Motion>('moving')
  const [added, setAdded] = useState<{ id: string; result: Added } | null>(null)

  useEffect(() => {
    ComponentService.Site().then(setSite, onError)
  }, [])

  const add = (id: string) =>
    ComponentService.Add(id).then((result) => {
      setAdded({ id, result })
      setSite(result.site)
    }, onError)

  return (
    <div className="pieces" role="region" aria-label={t.pieces.title}>
      <div className="preview-bar pieces-bar">
        <span>{site?.react ? t.pieces.siteAt(site.dir || '.') : t.pieces.noSite}</span>
        <Segmented<Motion>
          label={t.pieces.showAs}
          value={motion}
          onChange={setMotion}
          options={[
            { value: 'moving', label: t.pieces.moving },
            { value: 'still', label: t.pieces.still },
            { value: 'picture', label: t.pieces.picture },
          ]}
        />
      </div>
      <div className="pieces-list">
        {PIECES.map(({ id, Piece }) => (
          <article key={id} className="piece">
            <Piece motion={motion} style={{ height: 220, borderRadius: 14 }} key={motion} />
            <div className="piece-text">
              <h3>{t.pieces.names[id]}</h3>
              <p>{t.pieces.uses[id]}</p>
              <button className="primary" disabled={!site?.react} onClick={() => add(id)}>
                {t.pieces.add}
              </button>
            </div>
            {added?.id === id && <Result added={added.result} />}
          </article>
        ))}
        <Moves site={site} onError={onError} />
        <Effects site={site} onError={onError} />
      </div>
    </div>
  )
}

function Result({ added }: { added: Added }) {
  const { t } = useSettings()
  const code = `${added.import}\n\n${added.usage}`
  const written = added.written ?? []
  const kept = added.kept ?? []
  return (
    <div className="piece-result">
      <p>{written.length ? t.pieces.written(written.length) : t.pieces.already}</p>
      {kept.length > 0 && <p className="note">{t.pieces.kept(kept.join(', '))}</p>}
      <p>{t.pieces.paste}</p>
      <Copyable text={code} />
      {added.site.install && (
        <>
          <p>{t.pieces.install}</p>
          <Copyable text={added.site.install} />
        </>
      )}
    </div>
  )
}

function Copyable({ text }: { text: string }) {
  const { t } = useSettings()
  const [copied, setCopied] = useState(false)
  return (
    <div className="copyable" dir="ltr">
      <pre>{text}</pre>
      <button
        className="ghost"
        onClick={() =>
          Clipboard.SetText(text).then(() => {
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          })
        }
      >
        {copied ? t.pieces.copied : t.pieces.copy}
      </button>
    </div>
  )
}
