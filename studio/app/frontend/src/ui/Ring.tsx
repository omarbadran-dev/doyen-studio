import { useEffect, useRef, useState } from 'react'
import { NumberPop } from '../kit3d/moves'
import { play } from './sound'

const CIRCUMFERENCE = 2 * Math.PI * 72

/** The progress ring: an arc that draws itself, with the eye's pupil at its end. */
export function Ring({ percent, label }: { percent: number; label: string }) {
  // Starts empty and fills on the first frames.
  const [shown, setShown] = useState(0)
  // When the number changes the ring beats once, with the heartbeat's sound, as the film's does.
  const was = useRef(percent)
  const [beat, setBeat] = useState(false)
  useEffect(() => {
    if (was.current === percent) return
    was.current = percent
    setBeat(true)
    play('heart')
  }, [percent])
  useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(percent)))
    return () => cancelAnimationFrame(frame)
  }, [percent])

  return (
    <span className={beat ? 'ring-box beat' : 'ring-box'} role="img" aria-label={label} onAnimationEnd={() => setBeat(false)}>
      <svg className="ring" viewBox="0 0 180 180" aria-hidden="true">
        <circle className="track" cx="90" cy="90" r="72" />
        <circle
          className="arc"
          cx="90"
          cy="90"
          r="72"
          strokeDasharray={`${(CIRCUMFERENCE * shown) / 100} ${CIRCUMFERENCE}`}
          transform="rotate(-90 90 90)"
        />
        <g className="pupil-turn" style={{ transform: `rotate(${shown * 3.6}deg)` }}>
          <circle className="pupil" cx="90" cy="18" r="10" />
        </g>
      </svg>
      {/* HTML, not SVG text, so the digits that changed pop (#128). */}
      <span className="ring-percent" aria-hidden="true">
        <NumberPop value={percent} quiet />%
      </span>
    </span>
  )
}
