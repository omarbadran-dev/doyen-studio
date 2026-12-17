// Doyen 3D kit: when a piece may move. MIT licence, part of Doyen.
//
// A piece moves only where that is kind to the visitor. It stands still, drawn
// once, for people who asked their system for less motion, and becomes a flat
// picture on phones that are slow or saving data, or that have no WebGL.
import { useEffect, useState } from 'react'

/** moving: animated. still: one frame, no movement. picture: no 3D at all. */
export type Motion = 'moving' | 'still' | 'picture'

export interface Device {
  reducedMotion: boolean
  webgl: boolean
  saveData?: boolean
  cores?: number
  memoryGB?: number
}

export function motionFor(device: Device): Motion {
  if (!device.webgl || device.saveData) return 'picture'
  if ((device.memoryGB ?? 8) <= 2 || (device.cores ?? 8) <= 2) return 'picture'
  return device.reducedMotion ? 'still' : 'moving'
}

/** What this visitor's device allows, kept up to date when they change the setting. */
export function useMotion(): Motion {
  // The picture first: it is what a server renders, and it costs nothing.
  const [motion, setMotion] = useState<Motion>('picture')
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
    const update = () =>
      setMotion(
        motionFor({
          reducedMotion: query.matches,
          webgl: hasWebGL(),
          saveData: nav.connection?.saveData,
          cores: nav.hardwareConcurrency,
          memoryGB: nav.deviceMemory,
        }),
      )
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return motion
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}
