// The site effects (#131): each one shown live here, and all of them added to
// the project's site as one file. Studio shows the same file the site gets.
import { useState } from 'react'
import { type Site } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { CursorReveal, GrainDissolve, ParticleText, useColorFlood } from '../kit3d/effects'
import { useSettings } from '../settings'
import { PieceList, type Piece } from './Moves'

function FloodDemo() {
  const { t } = useSettings()
  const flood = useColorFlood()
  const [page, setPage] = useState(1)
  return (
    <button className="secondary move-demo-button" onClick={(event) => flood(event, '#c8391a', () => setPage(page + 1))}>
      {t.effects.next} <span dir="ltr">({t.effects.page} {page})</span>
    </button>
  )
}

function GrainDemo() {
  const { t } = useSettings()
  const [round, setRound] = useState(0)
  return (
    <button className="ghost effect-grain-button" onClick={() => setRound(round + 1)} title={t.effects.again}>
      <GrainDissolve key={round} className="effect-grain">
        {t.moves.hero}
      </GrainDissolve>
    </button>
  )
}

function RevealDemo() {
  const { t } = useSettings()
  return (
    <CursorReveal className="effect-reveal" size={60} under={<div className="effect-reveal-under">{t.effects.revealUnder}</div>}>
      <div className="effect-reveal-top">{t.effects.revealTop}</div>
    </CursorReveal>
  )
}

function ParticleDemo() {
  const { t } = useSettings()
  const [round, setRound] = useState(0)
  return (
    <button className="ghost effect-particles-button" onClick={() => setRound(round + 1)} title={t.effects.again}>
      <ParticleText key={round} text={t.effects.word} height={84} gap={3} />
    </button>
  )
}

const EFFECTS: Piece[] = [
  { id: 'useColorFlood', usage: "const flood = useColorFlood()\n<a href=\"/menu\" onClick={(e) => { e.preventDefault(); flood(e, '#c8391a', () => navigate('/menu')) }}>Menu</a>", Demo: FloodDemo },
  { id: 'GrainDissolve', usage: '<GrainDissolve>\n  <img src="/salon.jpg" alt="The salon" />\n</GrainDissolve>', Demo: GrainDemo },
  { id: 'CursorReveal', usage: '<CursorReveal under={<img src="/after.jpg" alt="" />}>\n  <img src="/before.jpg" alt="The room before" />\n</CursorReveal>', Demo: RevealDemo },
  { id: 'ParticleText', usage: '<ParticleText text="Welcome" height={160} />', Demo: ParticleDemo },
]

export default function Effects({ site, onError }: { site: Site | null; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  return <PieceList piece="effects" title={t.effects.title} hint={t.effects.hint} add={t.effects.add} uses={t.effects.uses} items={EFFECTS} site={site} onError={onError} />
}
