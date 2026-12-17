// The edge of a side column, dragged to make it wider or narrower. The width
// changes as you drag and is kept when you let go; a double press puts it back.
// With the keyboard: focus the edge and use the arrow keys.
import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { clampWidth } from '../dashboard'

export function Splitter(props: {
  /** Which edge of the window its column sits on. The workshop keeps its sides in both languages. */
  side: 'left' | 'right'
  width: number
  least: number
  most: number
  usual: number
  label: string
  /** While dragging, without keeping it. */
  onDrag: (width: number) => void
  /** Kept; 0 means the usual width. */
  onKeep: (width: number) => void
}) {
  const shell = useRef<DOMRect | null>(null)
  const last = useRef(props.width)
  const fit = (w: number) => clampWidth(w, props.least, props.most, props.usual)

  const widthAt = (x: number) => {
    const box = shell.current!
    // A column on the left grows away from the left edge, one on the right from the right edge.
    return props.side === 'left' ? x - box.left : box.right - x
  }

  const down = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    shell.current = event.currentTarget.parentElement!.getBoundingClientRect()
    document.documentElement.classList.add('resizing')
  }
  const moved = (event: PointerEvent<HTMLDivElement>) => {
    if (!shell.current) return
    last.current = fit(widthAt(event.clientX))
    props.onDrag(last.current)
  }
  const up = () => {
    if (!shell.current) return
    shell.current = null
    document.documentElement.classList.remove('resizing')
    props.onKeep(last.current)
  }
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const grow = props.side === 'left' ? 'ArrowRight' : 'ArrowLeft'
    const shrink = grow === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight'
    if (event.key !== grow && event.key !== shrink && event.key !== 'Home') return
    event.preventDefault()
    const next = event.key === 'Home' ? props.usual : fit(props.width + (event.key === grow ? 16 : -16))
    props.onKeep(next === props.usual ? 0 : next)
  }

  return (
    <div
      className="splitter"
      style={props.side === 'left' ? { left: props.width - 4 } : { right: props.width - 4 }}
      role="separator"
      aria-orientation="vertical"
      aria-label={props.label}
      aria-valuenow={props.width}
      aria-valuemin={props.least}
      aria-valuemax={props.most}
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={moved}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={() => props.onKeep(0)}
      onKeyDown={key}
    />
  )
}
