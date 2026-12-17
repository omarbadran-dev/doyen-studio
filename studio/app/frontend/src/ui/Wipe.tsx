// The cover that crosses the window when the project moves to another stage, as the film's does:
// the screen changes while it is covered, so nothing flickers. With calm motion the screen just changes.
import { useEffect, useState } from 'react'
import { play } from './sound'

const COVER_MS = 310
const FULL_MS = 620
let listener: ((swap: () => void) => void) | null = null

/** Runs swap under the cover (or at once when motion is calm or no cover is on screen). */
export function wipe(swap: () => void) {
  if (!listener || document.documentElement.dataset.motion === 'calm') return swap()
  listener(swap)
}

export function WipeLayer() {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    let pending: number[] = []
    listener = (swap) => {
      pending.forEach(window.clearTimeout)
      setTurn((n) => n + 1)
      play('wipe')
      pending = [window.setTimeout(swap, COVER_MS), window.setTimeout(() => setTurn(0), FULL_MS + 40)]
    }
    return () => {
      pending.forEach(window.clearTimeout)
      listener = null
    }
  }, [])
  return turn ? <div key={turn} className="wipe" aria-hidden="true" /> : null
}
