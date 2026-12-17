// Doyen's eye as a field of points. Each point has three homes: its place in the eye, a place in the
// noise, and a place in a calm dot field. The page's scroll mixes between them through `state`.
import {
  BufferAttribute,
  BufferGeometry,
  NormalBlending,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three';

export type FieldState = {
  noise: number; // 0 eye … 1 scattered
  grid: number; // 0 eye … 1 calm dot field
  blink: number; // 0 open … 1 closed
  beat: number; // a pulse on the eye
  ring: number; // 0…1 a ring running out through the field
  alpha: number; // how much of the field shows
  spin: number; // a slow turn, in radians
  lift: number; // the eye's height on the screen
};

const EYE_TOP = 'M6 62C4 36 26 8 62 8c20 0 32 8 30 19-2 10-14 12-26 11C46 36 22 42 6 62Z';
const EYE_BOTTOM = 'M94 38c2 26-20 54-56 54C18 92 6 84 8 73c2-10 14-12 26-11 20 2 44-4 60-24Z';
const PUPIL = { x: 56, y: 48, r: 6.5 };

/** Points inside the logo, found by drawing it and reading the pixels. */
function sampleEye(count: number, rand: () => number) {
  const size = 360;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.scale(size / 100, size / 100);
  g.fillStyle = '#000';
  g.fill(new Path2D(EYE_TOP));
  g.fill(new Path2D(EYE_BOTTOM));
  const ink = g.getImageData(0, 0, size, size).data;
  const out: { x: number; y: number; pupil: boolean }[] = [];
  const pupilShare = 0.07;
  const nPupil = Math.round(count * pupilShare);
  let guard = 0;
  while (out.length < count - nPupil && guard++ < count * 40) {
    const x = rand() * size;
    const y = rand() * size;
    if (ink[(Math.floor(y) * size + Math.floor(x)) * 4 + 3] > 128) out.push({ x: (x / size) * 100, y: (y / size) * 100, pupil: false });
  }
  for (let i = 0; i < nPupil; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * PUPIL.r;
    out.push({ x: PUPIL.x + Math.cos(a) * r, y: PUPIL.y + Math.sin(a) * r, pupil: true });
  }
  return out;
}

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const vertex = /* glsl */ `
  attribute vec3 aEye;
  attribute vec3 aNoise;
  attribute vec3 aGrid;
  attribute float aPupil;
  attribute float aRand;
  uniform float uTime, uNoise, uGrid, uBlink, uBeat, uRing, uSize, uSpin, uLift;
  uniform vec2 uPointer;
  varying float vPupil;
  varying float vFade;
  void main() {
    vec3 eye = aEye;
    // the pupil looks toward the pointer
    eye.xy += uPointer * 0.07 * aPupil;
    // a blink closes the lids toward the eye's middle line
    eye.y *= mix(1.0, 0.05, uBlink);
    eye *= 1.0 + uBeat * (0.05 + 0.08 * aPupil);
    float s = sin(uSpin), c = cos(uSpin);
    eye.xz = mat2(c, -s, s, c) * eye.xz;
    eye.y += uLift;

    vec3 grid = aGrid;
    float d = length(grid.xz);
    float wave = exp(-pow((d - uRing * 6.0) * 2.2, 2.0)) * step(0.001, uRing) * (1.0 - uRing);
    grid.y += sin(d * 2.2 - uTime * 0.6) * 0.035 + wave * 0.28;

    vec3 p = mix(eye, aNoise, uNoise);
    p = mix(p, grid, uGrid);
    float wander = 0.012 + uNoise * 0.05;
    p += vec3(sin(uTime * 0.7 + aRand * 40.0), cos(uTime * 0.6 + aRand * 31.0), sin(uTime * 0.5 + aRand * 17.0)) * wander;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.75 + aRand * 0.6) * (1.0 + aPupil * 0.35) / -mv.z;
    vPupil = aPupil * (1.0 - uGrid * 0.6);
    vFade = mix(1.0, 0.55 + wave * 0.9, uGrid) * (1.0 - 0.45 * uNoise * (1.0 - uGrid));
  }
`;

const fragment = /* glsl */ `
  uniform float uAlpha;
  varying float vPupil;
  varying float vFade;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float r = length(q);
    if (r > 0.5) discard;
    float edge = smoothstep(0.5, 0.32, r);
    vec3 ink = vec3(0.114, 0.102, 0.090);
    vec3 red = vec3(0.894, 0.282, 0.122);
    gl_FragColor = vec4(mix(ink, red, vPupil), edge * uAlpha * vFade);
  }
`;

export function createEyeField(canvas: HTMLCanvasElement, opts: { count: number }) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0, 5.2);

  const rand = seeded(7);
  const eye = sampleEye(opts.count, rand);
  const n = eye.length;
  const aEye = new Float32Array(n * 3);
  const aNoise = new Float32Array(n * 3);
  const aGrid = new Float32Array(n * 3);
  const aPupil = new Float32Array(n);
  const aRand = new Float32Array(n);
  const cols = Math.ceil(Math.sqrt(n * 2.2));
  for (let i = 0; i < n; i++) {
    const e = eye[i];
    aEye.set([(e.x - 50) / 86, -(e.y - 50) / 86, (rand() - 0.5) * 0.08], i * 3);
    aNoise.set([(rand() - 0.5) * 9, (rand() - 0.5) * 5.5, -rand() * 4.5 + 0.6], i * 3);
    const gx = i % cols;
    const gz = Math.floor(i / cols);
    aGrid.set([(gx / cols - 0.5) * 11, -1.15, (gz / (n / cols) - 0.5) * 7 - 0.6], i * 3);
    aPupil[i] = e.pupil ? 1 : 0;
    aRand[i] = rand();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(aEye, 3));
  geometry.setAttribute('aEye', new BufferAttribute(aEye, 3));
  geometry.setAttribute('aNoise', new BufferAttribute(aNoise, 3));
  geometry.setAttribute('aGrid', new BufferAttribute(aGrid, 3));
  geometry.setAttribute('aPupil', new BufferAttribute(aPupil, 1));
  geometry.setAttribute('aRand', new BufferAttribute(aRand, 1));

  const uniforms = {
    uTime: { value: 0 },
    uNoise: { value: 1 },
    uGrid: { value: 0 },
    uBlink: { value: 0 },
    uBeat: { value: 0 },
    uRing: { value: 0 },
    uAlpha: { value: 1 },
    uSpin: { value: 0 },
    uLift: { value: 0 },
    uSize: { value: 22 },
    uPointer: { value: [0, 0] as [number, number] },
  };
  const material = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: uniforms as never,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
  });
  const points = new Points(geometry, material);
  scene.add(points);

  const state: FieldState = { noise: 1, grid: 0, blink: 0, beat: 0, ring: 0, alpha: 1, spin: 0, lift: 0 };
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let width = 0;
  let height = 0;
  let running = true;
  let frame = 0;
  let blank = false;
  const start = performance.now();

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the eye a steady share of the smaller side
    camera.position.z = w < h ? 5.2 * (h / w) * 0.62 : 5.2;
    camera.updateProjectionMatrix();
    uniforms.uSize.value = 22 * Math.min(window.devicePixelRatio, 2) * (Math.min(w, h) / 900 + 0.35);
  }

  function draw(now: number) {
    frame = 0;
    if (!running) return;
    resize();
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    uniforms.uTime.value = (now - start) / 1000;
    uniforms.uNoise.value = state.noise;
    uniforms.uGrid.value = state.grid;
    uniforms.uBlink.value = state.blink;
    uniforms.uBeat.value = state.beat;
    uniforms.uRing.value = state.ring;
    uniforms.uAlpha.value = state.alpha;
    uniforms.uSpin.value = state.spin + pointer.x * 0.25;
    uniforms.uLift.value = state.lift;
    uniforms.uPointer.value = [pointer.x, pointer.y];
    points.rotation.x = -pointer.y * 0.12;
    // while the eye is hidden, clear once and draw nothing
    if (state.alpha > 0.002) {
      renderer.render(scene, camera);
      blank = false;
    } else if (!blank) {
      renderer.clear();
      blank = true;
    }
    frame = requestAnimationFrame(draw);
  }

  function setRunning(on: boolean) {
    if (on === running) return;
    running = on;
    if (on && !frame) frame = requestAnimationFrame(draw);
  }

  frame = requestAnimationFrame(draw);

  return {
    state,
    /** x and y from -1 to 1 */
    point(x: number, y: number) {
      pointer.tx = x;
      pointer.ty = y;
    },
    /** One still frame, for reduced motion. */
    still() {
      resize();
      uniforms.uNoise.value = state.noise;
      uniforms.uGrid.value = state.grid;
      uniforms.uAlpha.value = state.alpha;
      uniforms.uLift.value = state.lift;
      renderer.render(scene, camera);
    },
    setRunning,
    dispose() {
      running = false;
      cancelAnimationFrame(frame);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}

export type EyeField = ReturnType<typeof createEyeField>;
