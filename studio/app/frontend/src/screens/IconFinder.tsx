// Draw to find an icon (#136): sketch a shape, and the icons of the site kit's
// two libraries, Lucide and Tabler, line up by how close they look. Clicking
// one copies the line to paste into the site. Everything runs in the window.
import { Clipboard } from '@wailsio/runtime'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { gridOf, importOf, likeness, normalize, type Grid } from '../iconMatch'
import { useSettings } from '../settings'
import { Segmented } from '../ui/Segmented'

type Library = 'lucide' | 'tabler'
type Shape = { library: Library; name: string; lines: string; filled: string; grid: Grid | null }
type Point = [number, number]
type Match = { shape: Shape; percent: number }

const SHOWN = 30
// Icons are drawn on 24 units with lines 2 wide. Sketches are redrawn the same
// way before matching, so a thick pen doesn't count against a thin icon.
const ICON_PX = 48
const LINE = 4

// Loaded once for the whole window, the first time the finder opens.
let shapes: Promise<Shape[]> | null = null

function loadShapes(): Promise<Shape[]> {
  shapes ??= fetch('/icon-shapes.txt')
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
    .then((text) =>
      text
        .split('\n')
        .filter(Boolean)
        .map((row) => {
          const [library, name, lines, filled] = row.split('\t')
          return { library: library as Library, name, lines, filled, grid: null }
        }),
    )
  shapes.catch(() => (shapes = null))
  return shapes
}

/** Draws each icon small once and keeps its grid, a slice at a time so the window stays responsive. */
function prepare(list: Shape[], onProgress: (done: number) => void): () => void {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = ICON_PX
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  let at = 0
  let stopped = false
  function slice() {
    if (stopped) return
    const end = Math.min(list.length, at + 250)
    for (; at < end; at++) {
      const shape = list[at]
      if (shape.grid) continue
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.clearRect(0, 0, ICON_PX, ICON_PX)
      pen.setTransform(ICON_PX / 24, 0, 0, ICON_PX / 24, 0, 0)
      pen.lineWidth = 2
      pen.lineCap = 'round'
      pen.lineJoin = 'round'
      try {
        if (shape.lines) pen.stroke(new Path2D(shape.lines))
        if (shape.filled) pen.fill(new Path2D(shape.filled))
      } catch {
        continue
      }
      const cells = normalize(alphaOf(pen.getImageData(0, 0, ICON_PX, ICON_PX).data), ICON_PX, ICON_PX)
      shape.grid = cells ? gridOf(cells) : null
    }
    onProgress(at)
    if (at < list.length) setTimeout(slice, 0)
  }
  slice()
  return () => (stopped = true)
}

function alphaOf(rgba: Uint8ClampedArray): Uint8Array {
  const alpha = new Uint8Array(rgba.length / 4)
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3] > 64 ? 1 : 0
  return alpha
}

/** The sketch, redrawn at an icon's size and line, as a grid. */
function sketchGrid(strokes: Point[][]): Grid | null {
  const points = strokes.flat()
  if (!points.length) return null
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  const side = Math.max(Math.max(...xs) - left, Math.max(...ys) - top, 1)
  const scale = (ICON_PX - 2 * LINE) / side
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = ICON_PX
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.lineWidth = LINE
  pen.lineCap = 'round'
  pen.lineJoin = 'round'
  for (const stroke of strokes) {
    pen.beginPath()
    stroke.forEach(([x, y], i) => {
      const px = LINE + (x - left) * scale
      const py = LINE + (y - top) * scale
      if (i === 0) pen.moveTo(px, py)
      else pen.lineTo(px, py)
    })
    if (stroke.length === 1) pen.lineTo(LINE + (stroke[0][0] - left) * scale + 0.1, LINE + (stroke[0][1] - top) * scale)
    pen.stroke()
  }
  const cells = normalize(alphaOf(pen.getImageData(0, 0, ICON_PX, ICON_PX).data), ICON_PX, ICON_PX)
  return cells && gridOf(cells)
}

function rank(list: Shape[], sketch: Grid, library: Library | 'both'): Match[] {
  const best: Match[] = []
  for (const shape of list) {
    if (!shape.grid || (library !== 'both' && shape.library !== library)) continue
    const percent = likeness(sketch, shape.grid)
    if (best.length === SHOWN && percent <= best[SHOWN - 1].percent) continue
    best.push({ shape, percent })
    best.sort((a, b) => b.percent - a.percent)
    if (best.length > SHOWN) best.pop()
  }
  return best
}

export default function IconFinder() {
  const { t } = useSettings()
  const board = useRef<HTMLCanvasElement>(null)
  const [list, setList] = useState<Shape[] | null>(null)
  const [ready, setReady] = useState(0)
  const [failed, setFailed] = useState(false)
  const [strokes, setStrokes] = useState<Point[][]>([])
  const drawing = useRef<Point[] | null>(null)
  const [library, setLibrary] = useState<Library | 'both'>('both')
  const [matches, setMatches] = useState<Match[]>([])
  const [copied, setCopied] = useState('')

  useEffect(() => {
    let stop = () => {}
    loadShapes().then((loaded) => {
      setList(loaded)
      stop = prepare(loaded, setReady)
    }, () => setFailed(true))
    return () => stop()
  }, [])

  // Ranked again when the sketch changes, the library changes, or more icons are ready.
  const preparing = list !== null && ready < list.length
  useEffect(() => {
    if (!list) return
    const sketch = sketchGrid(strokes)
    setMatches(sketch ? rank(list, sketch, library) : [])
  }, [list, strokes, library, preparing ? Math.floor(ready / 2000) : -1])

  // The board shows the sketch in the text colour, so it follows the theme.
  useEffect(() => paint(), [strokes])
  function paint(extra?: Point[]) {
    const canvas = board.current
    if (!canvas) return
    const pen = canvas.getContext('2d')!
    const { width, height } = canvas
    pen.clearRect(0, 0, width, height)
    pen.strokeStyle = getComputedStyle(canvas).color
    pen.lineWidth = 6
    pen.lineCap = 'round'
    pen.lineJoin = 'round'
    for (const stroke of extra ? [...strokes, extra] : strokes) {
      pen.beginPath()
      stroke.forEach(([x, y], i) => (i === 0 ? pen.moveTo(x, y) : pen.lineTo(x, y)))
      if (stroke.length === 1) pen.lineTo(stroke[0][0] + 0.1, stroke[0][1])
      pen.stroke()
    }
  }

  function pointOf(e: PointerEvent<HTMLCanvasElement>): Point {
    const box = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - box.left) * e.currentTarget.width) / box.width, ((e.clientY - box.top) * e.currentTarget.height) / box.height]
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = [pointOf(e)]
    paint(drawing.current)
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    drawing.current.push(pointOf(e))
    paint(drawing.current)
  }
  function up() {
    const stroke = drawing.current
    drawing.current = null
    if (stroke) setStrokes((now) => [...now, stroke])
  }

  function copy(match: Match) {
    const line = importOf(match.shape.library, match.shape.name)
    Clipboard.SetText(line).then(() => setCopied(match.shape.library + match.shape.name))
  }

  return (
    <div className="icon-finder">
      <div className="pieces-bar">
        <h2>{t.icons.title}</h2>
        <Segmented
          label={t.icons.library}
          value={library}
          onChange={setLibrary}
          options={[
            { value: 'both', label: t.icons.both },
            { value: 'lucide', label: 'Lucide', lang: 'en' },
            { value: 'tabler', label: 'Tabler', lang: 'en' },
          ]}
        />
      </div>
      <div className="icon-finder-body">
        <div className="icon-board">
          <div className="icon-canvas">
            <canvas
            ref={board}
            width={560}
            height={560}
            role="img"
            aria-label={t.icons.board}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            />
            {!strokes.length && <p className="icon-board-hint muted">{t.icons.hint}</p>}
          </div>
          <div className="icon-board-tools">
            <button className="secondary" disabled={!strokes.length} onClick={() => setStrokes((now) => now.slice(0, -1))}>
              {t.icons.undo}
            </button>
            <button className="secondary" disabled={!strokes.length} onClick={() => setStrokes([])}>
              {t.icons.clear}
            </button>
          </div>
        </div>
        <div className="icon-results">
          {failed ? (
            <p className="muted">{t.icons.missing}</p>
          ) : preparing || !list ? (
            <p className="muted" role="status">
              {t.icons.preparing(list ? Math.round((100 * ready) / list.length) : 0)}
            </p>
          ) : null}
          {matches.length > 0 && <p className="muted small">{t.icons.copyHint}</p>}
          <ul className="icon-matches">
            {matches.map((match) => {
              const key = match.shape.library + match.shape.name
              return (
                <li key={key}>
                  <button className={`icon-match ${copied === key ? 'copied' : ''}`} onClick={() => copy(match)} title={importOf(match.shape.library, match.shape.name)}>
                    <svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true">
                      {match.shape.lines && <path d={match.shape.lines} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
                      {match.shape.filled && <path d={match.shape.filled} fill="currentColor" />}
                    </svg>
                    <bdi className="icon-name" dir="ltr">
                      {match.shape.name}
                    </bdi>
                    <span className="icon-percent">{copied === key ? t.icons.copied : `${match.percent}%`}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}
