// The Knowing Eye: Doyen's mark, still or alive, and the wordmark from the banner.
import wordmark from '../assets/wordmark.png'

const TOP = 'M6 62C4 36 26 8 62 8c20 0 32 8 30 19-2 10-14 12-26 11C46 36 22 42 6 62Z'
const BOTTOM = 'M94 38c2 26-20 54-56 54C18 92 6 84 8 73c2-10 14-12 26-11 20 2 44-4 60-24Z'

/**
 * - still: a mark.
 * - alive: it blinks and looks around now and then.
 * - intro: the two halves fly in and the pupil opens.
 * - loading: the pupil circles while something is on its way.
 * - connecting: rings spread from the pupil while an account connects.
 */
export type Mood = 'still' | 'alive' | 'intro' | 'loading' | 'connecting'

export function Eye({ size = 32, mood = 'still', label }: { size?: number; mood?: Mood; label?: string }) {
  return (
    <svg
      className={`eye eye-${mood}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {mood === 'connecting' && (
        <>
          <circle className="eye-ripple" cx="56" cy="48" r="12" />
          <circle className="eye-ripple late" cx="56" cy="48" r="12" />
        </>
      )}
      <g className="eye-lids">
        <path className="eye-half eye-top" d={TOP} />
        <path className="eye-half eye-bottom" d={BOTTOM} />
        <g className="eye-look">
          <circle className="eye-pupil" cx="56" cy="48" r="7" />
        </g>
      </g>
    </svg>
  )
}

/** The intro eye with the two lines of the Eye of Horus drawn under it. */
export function HorusEye({ size = 190 }: { size?: number }) {
  return (
    <svg className="horus eye eye-intro" width={size} height={(size * 134) / 124} viewBox="-8 0 124 134" aria-hidden="true">
      <g className="eye-lids">
        <path className="eye-half eye-top" d={TOP} />
        <path className="eye-half eye-bottom" d={BOTTOM} />
        <g className="eye-look">
          <circle className="eye-pupil" cx="56" cy="48" r="7.5" />
        </g>
      </g>
      <path className="horus-line first" pathLength="100" d="M33 99L28 128" />
      <path className="horus-line second" pathLength="100" d="M52 98C62 118 80 128 96 122C108 116 105 103 95 106C88 109 90 117 97 115" />
    </svg>
  )
}

/** "doyen" in its own letters, in the theme's ink, with the red pupil in the o. */
export function Wordmark({ width = 112 }: { width?: number }) {
  return (
    <span className="wordmark" style={{ width }} role="img" aria-label="Doyen">
      <span className="wordmark-ink" style={{ maskImage: `url(${wordmark})`, WebkitMaskImage: `url(${wordmark})` }} />
      <span className="wordmark-pupil" />
    </span>
  )
}
