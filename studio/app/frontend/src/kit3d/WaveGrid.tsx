// Doyen 3D kit: a grid of points that rolls like water, for a band across a
// page. MIT licence, part of Doyen.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Points } from 'three'
import { Stage, type StageProps } from './stage'

export interface WaveGridProps extends StageProps {
  /** Points along each side of the grid. */
  size?: number
}

export default function WaveGrid({ size = 70, color = '#c8391a', ...stage }: WaveGridProps) {
  return (
    <Stage color={color} camera={{ position: [0, 3.2, 6], fov: 50 }} {...stage}>
      <Grid size={size} color={color} />
    </Stage>
  )
}

function height(x: number, z: number, t: number) {
  return Math.sin(x * 0.9 + t) * 0.25 + Math.cos(z * 0.7 + t * 0.8) * 0.25
}

function Grid({ size, color }: { size: number; color: string }) {
  const points = useRef<Points>(null!)
  const positions = useMemo(() => {
    const list = new Float32Array(size * size * 3)
    for (let i = 0; i < size; i++)
      for (let j = 0; j < size; j++) {
        const n = (i * size + j) * 3
        list[n] = (i / (size - 1) - 0.5) * 10
        list[n + 2] = (j / (size - 1) - 0.5) * 10
        list[n + 1] = height(list[n], list[n + 2], 0)
      }
    return list
  }, [size])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    const attribute = points.current.geometry.attributes.position
    const list = attribute.array as Float32Array
    for (let n = 0; n < list.length; n += 3) list[n + 1] = height(list[n], list[n + 2], t)
    attribute.needsUpdate = true
  })
  return (
    <points ref={points} rotation={[0, Math.PI / 8, 0]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={0.05} sizeAttenuation />
    </points>
  )
}
