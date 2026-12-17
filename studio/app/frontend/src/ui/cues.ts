// The sounds of Studio, as plain data: what each cue is made of. Nothing is downloaded or
// shipped; sound.ts plays these with Web Audio, so there is no sound file to license.
// The rules are in docs/design/studio-motion-and-sound.md.

export type Cue = 'lift' | 'tick' | 'drop' | 'press' | 'wipe' | 'heart' | 'done' | 'error'

/** One voice of a cue: a tone that slides between two pitches, or a band of filtered noise. */
export type Voice =
  | { kind: 'tone'; wave: 'sine' | 'triangle' | 'square'; from: number; to?: number; dur: number; gain: number; at?: number }
  | { kind: 'noise'; from: number; to: number; dur: number; gain: number; at?: number }

const heart: Voice[] = [
  { kind: 'tone', wave: 'sine', from: 78, to: 52, dur: 0.14, gain: 0.16 },
  { kind: 'tone', wave: 'sine', from: 66, to: 46, dur: 0.16, gain: 0.12, at: 0.17 },
]

export const CUES: Record<Cue, Voice[]> = {
  lift: [{ kind: 'tone', wave: 'triangle', from: 520, to: 700, dur: 0.07, gain: 0.05 }],
  tick: [{ kind: 'tone', wave: 'square', from: 1250, dur: 0.035, gain: 0.018 }],
  drop: [
    { kind: 'tone', wave: 'sine', from: 150, to: 70, dur: 0.16, gain: 0.11 },
    { kind: 'tone', wave: 'triangle', from: 900, dur: 0.03, gain: 0.03 },
  ],
  press: [{ kind: 'tone', wave: 'sine', from: 240, to: 150, dur: 0.09, gain: 0.07 }],
  wipe: [{ kind: 'noise', from: 300, to: 2600, dur: 0.55, gain: 0.05 }],
  heart,
  // Done, sent, saved: the heartbeat at half its volume.
  done: heart.map((voice) => ({ ...voice, gain: voice.gain / 2 })),
  error: [{ kind: 'tone', wave: 'sine', from: 110, dur: 0.22, gain: 0.08 }],
}

/** Where a cue ends, in seconds: its latest voice. */
export function length(cue: Cue): number {
  return Math.max(...CUES[cue].map((voice) => (voice.at ?? 0) + voice.dur))
}
