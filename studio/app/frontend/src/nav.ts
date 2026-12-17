// Back and forward through the places a person has been: the section, the settings or about
// page, the journey's stage and the session shown. A place the person reaches by clicking
// is added after the current one, and drops whatever was ahead of it, as in a browser.
import { useCallback, useEffect, useRef, useState } from 'react'

const LIMIT = 60

export function useHistory<T>(place: T, go: (place: T) => void) {
  const stack = useRef<T[]>([place])
  const at = useRef(0)
  // Set while back or forward is moving the app, so that move is not recorded as a new place.
  const moving = useRef<string | null>(null)
  const [, redraw] = useState(0)

  const key = JSON.stringify(place)
  useEffect(() => {
    if (moving.current !== null) {
      // The app caught up with a move: keep the stack as it is.
      if (moving.current === key) moving.current = null
      return
    }
    if (JSON.stringify(stack.current[at.current]) === key) return
    stack.current = [...stack.current.slice(0, at.current + 1), place].slice(-LIMIT)
    at.current = stack.current.length - 1
    redraw((n) => n + 1)
  }, [key])

  const move = useCallback(
    (step: number) => {
      const next = at.current + step
      if (next < 0 || next >= stack.current.length) return
      at.current = next
      const target = stack.current[next]
      const targetKey = JSON.stringify(target)
      // If the app is already there, nothing will change and nothing would clear the flag.
      moving.current = targetKey === key ? null : targetKey
      go(target)
      redraw((n) => n + 1)
    },
    [go, key],
  )

  return {
    canBack: at.current > 0,
    canForward: at.current < stack.current.length - 1,
    back: () => move(-1),
    forward: () => move(1),
  }
}
