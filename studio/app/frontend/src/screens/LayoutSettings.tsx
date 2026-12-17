// How the window is laid out (#164): a small picture of it where the person
// drags the sidebar to the other side, a switch to hide it, and one reset.
// Every change shows on the real window at once; the picture beats once when
// the sidebar drops into its new place.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useSettings } from '../settings'
import { useBarsHover } from '../ui/bars'

export default function LayoutSettings() {
  const { t, settings, change } = useSettings()
  const [hoverBars, setHoverBars] = useBarsHover()
  const columns = settings.columns ?? { sidebar: 0, panel: 0 }
  const swapped = !!columns.swap
  const shown = !columns.hideSidebar
  const usual = !swapped && shown && !columns.sidebar && !columns.panel

  const frame = useRef<HTMLDivElement>(null)
  const start = useRef<number | null>(null)
  const [shift, setShift] = useState(0)
  const [beat, setBeat] = useState(false)

  const set = (patch: Partial<typeof columns>) => change({ columns: { ...columns, ...patch } })
  const swap = () => {
    set({ swap: !swapped })
    setBeat(true)
  }

  // Dragging the sidebar block: it follows the pointer, and when let go past
  // the middle of the picture it moves to the other side.
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    start.current = event.clientX
  }
  const moved = (event: PointerEvent<HTMLButtonElement>) => {
    if (start.current !== null) setShift(event.clientX - start.current)
  }
  const up = (event: PointerEvent<HTMLButtonElement>) => {
    if (start.current === null) return
    const box = frame.current!.getBoundingClientRect()
    const atRight = event.clientX > box.left + box.width / 2
    // The sidebar sits on the left unless swapped, in both languages.
    const nowRight = swapped
    start.current = null
    setShift(0)
    if (atRight !== nowRight) swap()
  }
  const key = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const wantRight = event.key === 'ArrowRight'
    if (wantRight !== swapped) swap()
  }

  return (
    <section className="setting layout-setting">
      <div>
        <h2>{t.layout.title}</h2>
        <p className="muted small">{t.layout.hint}</p>
      </div>

      <div className="layout-tools">
        <div
          ref={frame}
          className={`layout-frame ${swapped ? 'swapped' : ''} ${shown ? '' : 'no-sidebar'}`}
          role="group"
          aria-label={t.layout.preview}
        >
          {shown && (
            <button
              type="button"
              className={`layout-block layout-side ${shift ? 'held' : ''} ${beat ? 'beat' : ''}`}
              style={shift ? { transform: `translateX(${shift}px)` } : undefined}
              aria-label={t.layout.dragSide}
              title={t.layout.dragSide}
              onPointerDown={down}
              onPointerMove={moved}
              onPointerUp={up}
              onPointerCancel={() => {
                start.current = null
                setShift(0)
              }}
              onClick={(event) => event.detail === 0 && swap()}
              onKeyDown={key}
              onAnimationEnd={() => setBeat(false)}
            >
              <span>{t.layout.sideList}</span>
            </button>
          )}
          <span className="layout-block layout-main">{t.layout.main}</span>
          <span className="layout-block layout-status">{t.layout.status}</span>
        </div>

        <div className="layout-actions">
          <button type="button" className="ghost small" disabled={!shown} onClick={swap}>
            {t.layout.moveSide}
          </button>
          <label className="layout-switch">
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={shown}
              aria-label={t.layout.showSide}
              onClick={() => set({ hideSidebar: shown })}
            >
              <span />
            </button>
            <span>{t.layout.showSide}</span>
          </label>
          <label className="layout-switch">
            <button type="button" role="switch" className="switch" aria-checked={hoverBars} aria-label={t.layout.hoverBars} onClick={() => setHoverBars(!hoverBars)}>
              <span />
            </button>
            <span>{t.layout.hoverBars}</span>
          </label>
          <button
            type="button"
            className="ghost small"
            disabled={usual}
            title={t.layout.resetHint}
            onClick={() => {
              change({ columns: { sidebar: 0, panel: 0 } })
              setBeat(true)
            }}
          >
            {t.layout.reset}
          </button>
        </div>
      </div>
    </section>
  )
}
