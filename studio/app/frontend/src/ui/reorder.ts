// Dragging things into a new order, the film's way: the one you hold lifts and follows your
// finger, the others slide to make room, and it settles into its place with a soft thud.
// The same moves work from the keyboard (arrow keys on the handle). Used by the sidebar's
// sessions and the panel's parts; the order itself stays with the caller.
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MutableRefObject, type PointerEvent } from 'react'
import { dropIndex } from '../dashboard'
import { measure, settle } from './motion'
import { play } from './sound'

type Drag = { id: string; to: number; height: number }

export function useReorder(options: {
  /** The ids in the order they are shown, top to bottom. */
  ids: readonly string[]
  /** Each shown row's element, by id. */
  rows: MutableRefObject<Record<string, HTMLElement | null>>
  /** The row was let go: put it before the row now at `to`, or last. */
  onLand: (id: string, to: number) => void
  /** An arrow key: move it one place. */
  onStep: (id: string, by: -1 | 1) => void
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const held = useRef<{ startY: number; middles: number[] } | null>(null)
  const before = useRef<Map<HTMLElement, DOMRect> | null>(null)

  // After a drop or a key press has re-ordered the rows, each slides from where it was.
  useLayoutEffect(() => {
    if (!before.current) return
    settle(before.current)
    before.current = null
  })

  const rowOf = (id: string) => options.rows.current[id]
  const remember = () => {
    before.current = measure(Object.values(options.rows.current))
  }

  /** The class and the room a row needs while another is dragged. */
  function row(id: string, index: number): { className: string; style: CSSProperties } {
    if (!drag) return { className: '', style: {} }
    if (drag.id === id) return { className: 'dragging', style: {} }
    const from = options.ids.indexOf(drag.id)
    let room = 0
    if (drag.to > from && index > from && index < drag.to) room = -drag.height
    else if (drag.to <= from && index >= drag.to && index < from) room = drag.height
    return { className: 'making-room', style: { '--room': `${room}px` } as CSSProperties }
  }

  function grip(id: string, index: number) {
    return {
      'data-silent': true as const,
      onPointerDown(event: PointerEvent<HTMLElement>) {
        const mine = rowOf(id)
        if (!mine) return
        event.preventDefault() // no text selected while dragging
        event.currentTarget.focus() // so the arrow keys work after a press
        event.currentTarget.setPointerCapture(event.pointerId)
        const boxes = options.ids.map((other) => rowOf(other)?.getBoundingClientRect())
        const here = boxes[index]!
        const next = boxes[index + 1]
        const last = boxes[index - 1]
        // How far the others move to make room: the row and the gap beside it.
        const height = next ? next.top - here.top : last ? here.top - last.top : here.height
        held.current = { startY: event.clientY, middles: boxes.map((box) => (box ? box.top + box.height / 2 : 0)) }
        setDrag({ id, to: index, height })
        play('lift')
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        if (drag?.id !== id || !held.current) return
        rowOf(id)?.style.setProperty('--lift', `${event.clientY - held.current.startY}px`)
        const to = dropIndex(held.current.middles, event.clientY)
        if (to !== drag.to) {
          setDrag({ ...drag, to })
          play('tick')
        }
      },
      onPointerUp() {
        if (drag?.id !== id) return
        const { to } = drag
        remember() // the lifted row and the others, where they are now
        rowOf(id)?.style.removeProperty('--lift')
        held.current = null
        setDrag(null)
        play('drop')
        options.onLand(id, to)
      },
      onPointerCancel() {
        rowOf(id)?.style.removeProperty('--lift')
        held.current = null
        setDrag(null)
      },
      onKeyDown(event: KeyboardEvent<HTMLElement>) {
        const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
        if (!by) return
        event.preventDefault()
        remember()
        play('drop')
        options.onStep(id, by)
      },
    }
  }

  return { drag, row, grip }
}
