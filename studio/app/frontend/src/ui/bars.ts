// Whether the side bars and the chat's header stay out of the way until they are needed
// (#199): a thin edge shows where each is, and the pointer or the keyboard brings it out.
// Kept on this computer. Hidden until needed is the usual.
import { useSyncExternalStore } from 'react'

const KEY = 'doyen-bars'
const listeners = new Set<() => void>()

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'always'
  } catch {
    return true
  }
}

let hover = read()

export function setBarsHover(next: boolean) {
  hover = next
  try {
    localStorage.setItem(KEY, next ? 'hover' : 'always')
  } catch {
    // Kept for this session only.
  }
  listeners.forEach((listener) => listener())
}

export function useBarsHover(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => hover,
  )
  return [value, setBarsHover]
}
