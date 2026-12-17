// A 3D model to turn and zoom, drawn with three.js. glTF, STL and OBJ are read
// in the app; the parts a .gltf names come inside it from the Go side.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { useSettings } from '../../settings'
import { bytesOf, modelFormat } from '../../preview'

async function load(data: string, path: string): Promise<THREE.Object3D> {
  const bytes = bytesOf(data)
  const material = new THREE.MeshStandardMaterial({ color: 0xb8c4d6, metalness: 0.1, roughness: 0.6, flatShading: true })
  switch (modelFormat(path)) {
    case 'gltf': {
      const loader = new GLTFLoader()
      loader.setMeshoptDecoder(MeshoptDecoder)
      return (await loader.parseAsync(bytes.buffer, '')).scene
    }
    case 'stl': {
      // Many STL files leave the normals out, which would draw the model black.
      const geometry = new STLLoader().parse(bytes.buffer)
      geometry.computeVertexNormals()
      return new THREE.Mesh(geometry, material)
    }
    case 'obj':
      return new OBJLoader().parse(new TextDecoder().decode(bytes))
  }
  throw new Error('not a model')
}

export default function Model({ data, path }: { data: string; path: string }) {
  const { t, dark } = useSettings()
  const box = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const host = box.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(window.devicePixelRatio)
    host.append(renderer.domElement)
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 2)
    sun.position.set(3, 5, 4)
    scene.add(sun)
    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    let running = true

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host
      renderer.setSize(w, h)
      camera.aspect = w / Math.max(h, 1)
      camera.updateProjectionMatrix()
    }
    const watcher = new ResizeObserver(resize)
    watcher.observe(host)
    resize()

    load(data, path).then(
      (model) => {
        if (!running) return
        // Centre the model and step back until all of it is in view.
        const box3 = new THREE.Box3().setFromObject(model)
        const size = box3.getSize(new THREE.Vector3()).length() || 1
        model.position.sub(box3.getCenter(new THREE.Vector3()))
        scene.add(model)
        camera.near = size / 100
        camera.far = size * 100
        camera.position.set(1, 0.75, 1.5).setLength(size * 1.5)
        camera.updateProjectionMatrix()
        controls.target.set(0, 0, 0)
      },
      () => setFailed(true),
    )

    renderer.setAnimationLoop(() => {
      controls.update()
      renderer.render(scene, camera)
    })
    return () => {
      running = false
      watcher.disconnect()
      renderer.setAnimationLoop(null)
      controls.dispose()
      renderer.dispose()
      host.replaceChildren()
    }
  }, [data, path])

  if (failed) return <p className="empty">{t.files.cannotModel}</p>
  return <div className={`model-view ${dark ? 'dark' : ''}`} ref={box} title={t.files.turn} />
}
