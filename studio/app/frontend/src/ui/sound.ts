// Plays Studio's sounds (cues.ts) with Web Audio. One switch in Settings turns them all off;
// the choice is kept on this computer. Nothing plays while the window is hidden.
import { useSyncExternalStore } from 'react'
import { CUES, type Cue, type Voice } from './cues'

const KEY = 'doyen-sound'
const listeners = new Set<() => void>()

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

let on = read()
let context: AudioContext | null = null

export function soundOn(): boolean {
  return on
}

export function setSound(next: boolean) {
  on = next
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {
    // Kept for this session only.
  }
  listeners.forEach((listener) => listener())
  if (next) play('press')
}

/** The switch's state, for a screen that shows it. */
export function useSound(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    soundOn,
  )
  return [value, setSound]
}

function audio(): AudioContext | null {
  if (context) return context
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) return null
  context = new Context()
  return context
}

/** The same noise every time, so a cue sounds the same each time. */
function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(c.sampleRate * seconds)
  const buffer = c.createBuffer(1, length, c.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = 7
  for (let i = 0; i < length; i++) {
    seed = (seed * 16807) % 2147483647
    data[i] = (seed / 2147483647) * 2 - 1
  }
  return buffer
}

function voice(c: AudioContext, v: Voice, start: number) {
  const t = start + (v.at ?? 0)
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  if (v.kind === 'tone') {
    const osc = c.createOscillator()
    osc.type = v.wave
    osc.frequency.setValueAtTime(v.from, t)
    if (v.to) osc.frequency.exponentialRampToValueAtTime(v.to, t + v.dur)
    gain.gain.exponentialRampToValueAtTime(v.gain, t + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + v.dur)
    osc.connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + v.dur + 0.02)
    return
  }
  const source = c.createBufferSource()
  source.buffer = noiseBuffer(c, v.dur)
  const filter = c.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 0.9
  filter.frequency.setValueAtTime(v.from, t)
  filter.frequency.exponentialRampToValueAtTime(v.to, t + v.dur)
  gain.gain.exponentialRampToValueAtTime(v.gain, t + v.dur * 0.35)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + v.dur)
  source.connect(filter).connect(gain).connect(c.destination)
  source.start(t)
}

export function play(cue: Cue) {
  if (!on || document.hidden) return
  const c = audio()
  if (!c) return
  if (c.state === 'suspended') void c.resume()
  for (const v of CUES[cue]) voice(c, v, c.currentTime)
}

/**
 * Every button, switch and choice answers a press with a small pop. A control that makes its
 * own sound (a drag handle) says so with data-silent.
 */
export function listenForPresses(): () => void {
  const press = (event: PointerEvent) => {
    const target = (event.target as Element | null)?.closest('button, [role="switch"], [role="radio"], [role="tab"]')
    if (!target || target.matches(':disabled, [aria-disabled="true"], [data-silent]')) return
    play('press')
  }
  document.addEventListener('pointerdown', press, true)
  return () => document.removeEventListener('pointerdown', press, true)
}
