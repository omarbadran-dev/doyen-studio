// The dashboard's parts: their order, which are hidden, and which tasks have
// just been finished. Plain data in, plain data out, so it is tested without a
// browser (test/dashboard.test.mjs).

export interface Layout {
  order: string[]
  hidden: string[]
}

/**
 * The parts in the person's order, and those they hid. Parts the layout does
 * not name keep their usual place after the part that usually comes before
 * them, so a new part shows up by itself.
 */
export function arrange(parts: readonly string[], layout: Layout): { order: string[]; shown: string[]; hidden: string[] } {
  const order = layout.order.filter((id) => parts.includes(id))
  parts.forEach((id, i) => {
    if (order.includes(id)) return
    const before = parts.slice(0, i).reverse().find((p) => order.includes(p))
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, id)
  })
  const hidden = order.filter((id) => layout.hidden.includes(id))
  return { order, shown: order.filter((id) => !hidden.includes(id)), hidden }
}

/** Moves a part past the next shown part up (-1) or down (1). */
export function move(parts: readonly string[], layout: Layout, id: string, by: -1 | 1): Layout {
  const { order, shown } = arrange(parts, layout)
  const at = shown.indexOf(id)
  const other = shown[at + by]
  if (at < 0 || other === undefined) return layout
  const next = [...order]
  next[order.indexOf(id)] = other
  next[order.indexOf(other)] = id
  return { order: next, hidden: layout.hidden }
}

export function hide(layout: Layout, id: string): Layout {
  return { order: layout.order, hidden: layout.hidden.includes(id) ? layout.hidden : [...layout.hidden, id] }
}

export function show(layout: Layout, id: string): Layout {
  return { order: layout.order, hidden: layout.hidden.filter((h) => h !== id) }
}

export interface Task {
  number?: number
  title: string
  done: boolean
}

const key = (task: Task) => (task.number ? `#${task.number}` : task.title)

/** The tasks that are done now and were not the last time the list was read. */
export function justFinished(before: readonly Task[] | undefined, now: readonly Task[]): Task[] {
  if (!before) return []
  const wasDone = new Map(before.map((task) => [key(task), task.done]))
  return now.filter((task) => task.done && wasDone.get(key(task)) === false)
}

/** Puts a part at a place among the shown parts: before the part now at `to`, or last. */
export function moveTo(parts: readonly string[], layout: Layout, id: string, to: number): Layout {
  const { order, shown } = arrange(parts, layout)
  const from = shown.indexOf(id)
  if (from < 0 || to === from || to === from + 1) return layout
  const rest = order.filter((p) => p !== id)
  const before = shown[to] // undefined: after the last shown part
  const at = before === undefined ? rest.indexOf(shown[shown.length - 1]) + 1 : rest.indexOf(before)
  rest.splice(at, 0, id)
  return { order: rest, hidden: layout.hidden }
}

/**
 * Where a dragged part lands: the index of the first shown part whose middle
 * is below the pointer, or the end. `middles` are the parts' middles, top to bottom.
 */
export function dropIndex(middles: readonly number[], y: number): number {
  const i = middles.findIndex((m) => y < m)
  return i < 0 ? middles.length : i
}

/** A column's width kept between its least and most, or its usual width. */
export function clampWidth(width: number | undefined, least: number, most: number, usual: number): number {
  if (!width || !Number.isFinite(width)) return usual
  return Math.round(Math.min(most, Math.max(least, width)))
}
