// The 3D map of the sessions: the project is the eye in the middle and every
// terminal and chat circles it, lighting up when it is at work. A ring marks
// the one on screen, and clicking a name switches to it.
import { useEffect, useRef, useState } from 'react'
import {
  AmbientLight,
  BufferGeometry,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import type { Chat, Session } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { dots, type Dot } from '../mapdots'
import { useSettings } from '../settings'
import { TOOL_COLORS } from '../river'
import { lastPrinted } from '../terminals'

// One colour for each tool, the same as the river's boats.
const COLORS = TOOL_COLORS

/** The scene's colours, from the theme on screen. */
function theme() {
  const css = getComputedStyle(document.documentElement)
  const read = (name: string) => css.getPropertyValue(name).trim()
  return { ink: read('--ink'), pupil: read('--pupil'), dust: read('--line-strong') }
}

export default function SessionMap(props: {
  sessions: Session[]
  chats: Chat[]
  current: string
  onOpen: (id: string) => void
}) {
  const place = useRef<HTMLDivElement>(null)
  const labels = useRef(new Map<string, HTMLElement>())
  const [flat, setFlat] = useState(false) // true when this device cannot draw 3D
  const { t, dark, calm } = useSettings()
  const list = dots(props.sessions, props.chats, props.current, {
    running: t.rail.running,
    ended: t.rail.ended,
    states: t.chat.states,
  })
  const shown = useRef(list)
  shown.current = list

  useEffect(() => {
    try {
      return draw(place.current!, () => shown.current, labels.current, calm, () => setFlat(true))
    } catch {
      setFlat(true)
    }
  }, [dark, calm])

  return (
    <div className={`map view ${flat ? 'flat' : ''}`} role="region" aria-label={t.nav.map}>
      <div className="lattice-fade center" aria-hidden="true">
        <div className="lattice" />
      </div>
      <div className="map-canvas" ref={place} aria-hidden="true" />
      <ul className="map-labels">
        {list.map((dot) => (
          <li key={dot.id}>
            <button
              ref={(button) => {
                if (button) labels.current.set(dot.id, button)
                else labels.current.delete(dot.id)
              }}
              className={dot.here ? 'here' : undefined}
              aria-current={dot.here || undefined}
              onClick={() => props.onOpen(dot.id)}
            >
              <bdi>{dot.name}</bdi>
              <small>
                {dot.here && <>{t.map.here} · </>}
                <bdi>{dot.note}</bdi>
              </small>
            </button>
          </li>
        ))}
      </ul>
      <p className="map-hint">{list.length ? t.map.hint : t.map.empty}</p>
    </div>
  )
}

/** Draws the map into place and keeps it moving. Returns how to stop it. */
function draw(
  place: HTMLElement,
  sessions: () => Dot[],
  labels: Map<string, HTMLElement>,
  still: boolean,
  onLost: () => void,
) {
  const { ink, pupil: red, dust } = theme()
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.domElement.addEventListener('webglcontextlost', onLost)
  place.appendChild(renderer.domElement)

  const scene = new Scene()
  const camera = new PerspectiveCamera(40, 1, 0.1, 200)
  const light = new PointLight('#fff4e4', 60)
  light.position.set(2, 5, 4)
  scene.add(new AmbientLight('#ffffff', 1.6), light)

  const eye = new Mesh(
    new TorusGeometry(0.95, 0.2, 24, 96),
    new MeshStandardMaterial({ color: ink, roughness: 0.45 }),
  )
  const pupil = new Mesh(
    new SphereGeometry(0.32, 32, 16),
    new MeshStandardMaterial({ color: red, emissive: red, emissiveIntensity: 0.55 }),
  )
  scene.add(eye, pupil)

  const stars = new BufferGeometry()
  const spots: number[] = []
  for (let i = 0; i < 350; i++) {
    spots.push((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 40, -10 - Math.random() * 20)
  }
  stars.setAttribute('position', new Float32BufferAttribute(spots, 3))
  scene.add(new Points(stars, new PointsMaterial({ color: dust, size: 0.09 })))

  const ball = new SphereGeometry(0.36, 32, 16)
  const circle = new BufferGeometry().setFromPoints(
    Array.from({ length: 160 }, (_, i) => {
      const a = (i / 160) * Math.PI * 2
      return new Vector3(Math.cos(a), 0, Math.sin(a))
    }),
  )

  const halo = new TorusGeometry(0.62, 0.05, 12, 64)

  function add(dot: Dot, index: number) {
    const color = COLORS[dot.tool] ?? COLORS.shell
    const body = new Mesh(ball, new MeshStandardMaterial({ color, emissive: color, roughness: 0.35 }))
    const orbit = new LineLoop(circle, new LineBasicMaterial({ color: ink, transparent: true, opacity: 0.14 }))
    const spoke = new Line(
      new BufferGeometry().setFromPoints([new Vector3(), new Vector3()]),
      new LineBasicMaterial({ color, transparent: true }),
    )
    // The ring around the one on screen.
    const ring = new Mesh(halo, new MeshStandardMaterial({ color: red, emissive: red, emissiveIntensity: 0.6 }))
    scene.add(body, orbit, spoke, ring)
    return { body, orbit, spoke, ring, angle: 0.5 + index * 2.4 }
  }
  const nodes = new Map<string, ReturnType<typeof add>>()

  function remove(node: ReturnType<typeof add>) {
    scene.remove(node.body, node.orbit, node.spoke, node.ring)
    node.body.material.dispose()
    node.orbit.material.dispose()
    node.spoke.material.dispose()
    node.spoke.geometry.dispose()
    node.ring.material.dispose()
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = place
    if (!width || !height) return
    renderer.setSize(width, height)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  })
  resize.observe(place)

  const point = new Vector3()
  let before = performance.now()
  let frame = 0

  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    const seconds = Math.min((now - before) / 1000, 0.1)
    before = now
    const list = sessions()

    for (const [id, node] of nodes) {
      if (list.some((session) => session.id === id)) continue
      remove(node)
      nodes.delete(id)
    }

    // Far enough to see the widest circle, further back in a narrow window.
    const reach = Math.max(4.2, 3.2 + (list.length - 1))
    const distance = reach * 2.1 * Math.max(1, 1.4 / camera.aspect)
    camera.position.set(0, distance * 0.62, distance * 0.78)
    camera.lookAt(0, -0.4, 0)
    camera.updateMatrixWorld()
    eye.quaternion.copy(camera.quaternion)
    pupil.position.set(still ? 0.2 : Math.cos(now / 1400) * 0.3, still ? 0.1 : Math.sin(now / 1900) * 0.2, 0)
    pupil.position.applyQuaternion(camera.quaternion)

    list.forEach((session, index) => {
      let node = nodes.get(session.id)
      if (!node) nodes.set(session.id, (node = add(session, index)))
      const radius = 2.5 + index
      if (session.running && !still) node.angle += (seconds * 0.4) / (1 + index * 0.35)
      const since = now - (lastPrinted.get(session.id) ?? -Infinity)
      const glow = session.busy ? 0.5 + Math.sin(now / 260) * 0.5 : Math.max(0, 1 - since / 900)
      const pulse = still ? 0 : glow

      node.body.position.set(Math.cos(node.angle) * radius, 0, Math.sin(node.angle) * radius)
      node.body.scale.setScalar(1 + pulse * 0.55)
      node.body.material.emissiveIntensity = session.running ? 0.3 + pulse * 1.4 : 0
      node.body.material.opacity = session.running ? 1 : 0.35
      node.body.material.transparent = !session.running
      node.orbit.scale.setScalar(radius)
      node.ring.visible = session.here
      node.ring.position.copy(node.body.position)
      node.ring.quaternion.copy(camera.quaternion)
      node.ring.scale.setScalar(still ? 1 : 1 + Math.sin(now / 500) * 0.08)
      const ends = node.spoke.geometry.attributes.position
      ends.setXYZ(1, node.body.position.x, node.body.position.y, node.body.position.z)
      ends.needsUpdate = true
      node.spoke.material.opacity = session.running ? 0.18 + pulse * 0.75 : 0
    })

    renderer.render(scene, camera)

    // The names are real buttons laid over the picture, under their balls.
    for (const [id, node] of nodes) {
      const label = labels.get(id)
      if (!label) continue
      point.copy(node.body.position).project(camera)
      const x = ((point.x + 1) / 2) * place.clientWidth
      const y = ((1 - point.y) / 2) * place.clientHeight
      label.style.transform = `translate(${x}px, ${y}px) translate(-50%, 18px)`
    }
  }
  frame = requestAnimationFrame(tick)

  return () => {
    cancelAnimationFrame(frame)
    resize.disconnect()
    renderer.domElement.removeEventListener('webglcontextlost', onLost)
    nodes.forEach(remove)
    scene.traverse((object: any) => {
      object.geometry?.dispose()
      object.material?.dispose()
    })
    ball.dispose()
    halo.dispose()
    circle.dispose()
    renderer.dispose()
    renderer.domElement.remove()
  }
}
