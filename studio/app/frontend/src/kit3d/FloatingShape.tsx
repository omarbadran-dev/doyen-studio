// Doyen 3D kit: a shape that floats and turns slowly, for the top of a page.
// MIT licence, part of Doyen.
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Mesh } from 'three'
import { Stage, type StageProps } from './stage'

export interface FloatingShapeProps extends StageProps {
  shape?: 'knot' | 'orb' | 'ring'
}

export default function FloatingShape({ shape = 'knot', color = '#c8391a', ...stage }: FloatingShapeProps) {
  return (
    <Stage color={color} {...stage}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <directionalLight position={[-4, -2, -3]} intensity={0.8} color="#8fb4ff" />
      <Shape shape={shape} color={color} />
    </Stage>
  )
}

function Shape({ shape, color }: { shape: 'knot' | 'orb' | 'ring'; color: string }) {
  const mesh = useRef<Mesh>(null!)
  useFrame((state, delta) => {
    mesh.current.rotation.y += delta * 0.35
    mesh.current.rotation.x += delta * 0.12
    mesh.current.position.y = Math.sin(state.clock.elapsedTime * 0.9) * 0.15
  })
  return (
    <mesh ref={mesh} rotation={[0.4, 0.6, 0]}>
      {shape === 'orb' ? (
        <icosahedronGeometry args={[1.35, 4]} />
      ) : shape === 'ring' ? (
        <torusGeometry args={[1.1, 0.42, 48, 160]} />
      ) : (
        <torusKnotGeometry args={[0.95, 0.32, 220, 32]} />
      )}
      <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.15} clearcoat={1} clearcoatRoughness={0.2} flatShading={shape === 'orb'} />
    </mesh>
  )
}
