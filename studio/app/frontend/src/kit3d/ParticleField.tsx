// Doyen 3D kit: a slow field of points, for behind a section. MIT licence,
// part of Doyen.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Points } from 'three'
import { Stage, type StageProps } from './stage'

export interface ParticleFieldProps extends StageProps {
  /** How many points; fewer is lighter. */
  count?: number
}

export default function ParticleField({ count = 1800, color = '#c8391a', ...stage }: ParticleFieldProps) {
  return (
    <Stage color={color} camera={{ position: [0, 0, 6], fov: 60 }} {...stage}>
      <Field count={count} color={color} />
    </Stage>
  )
}

function Field({ count, color }: { count: number; color: string }) {
  const points = useRef<Points>(null!)
  // A fixed pattern, so the still frame is the same on every visit.
  const positions = useMemo(() => {
    const list = new Float32Array(count * 3)
    let seed = 7
    const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
    for (let i = 0; i < count; i++) {
      list[i * 3] = next() * 6
      list[i * 3 + 1] = next() * 3.5
      list[i * 3 + 2] = next() * 3
    }
    return list
  }, [count])
  useFrame((state, delta) => {
    points.current.rotation.y += delta * 0.03
    points.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.1) * 0.08
  })
  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={0.045} sizeAttenuation transparent opacity={0.85} depthWrite={false} />
    </points>
  )
}
