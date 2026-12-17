// The river view of a project's journey: where each stage sits on the water,
// and which sessions float on it as boats. Pure, so it can be tested.

/** One colour for each tool. Not the companies' brand colours or logos. */
export const TOOL_COLORS: Record<string, string> = {
  claude: '#d9431f',
  codex: '#2b8a7a',
  copilot: '#5b6cc9',
  opencode: '#b7791f',
  shell: '#8a7f73',
}

export const WIDTH = 1000
export const HEIGHT = 280
const MARGIN = 60
const MIDDLE = 140
const SWING = 36

export interface Point {
  x: number
  y: number
}

/** Where each stage sits. The river starts on the right in Arabic and on the left in English. */
export function stagePoints(count: number, rtl: boolean): Point[] {
  const step = count > 1 ? (WIDTH - 2 * MARGIN) / (count - 1) : 0
  return Array.from({ length: count }, (_, i) => {
    const along = MARGIN + i * step
    return { x: Math.round(rtl ? WIDTH - along : along), y: MIDDLE + (i % 2 ? SWING : -SWING) }
  })
}

/** A point on the bend between two stages: t from 0 (the first) to 1 (the second). */
export function along(from: Point, to: Point, t: number): Point {
  const middle = (from.x + to.x) / 2
  const u = 1 - t
  // A cubic curve whose ends lie flat: control points (middle, from.y) and (middle, to.y).
  const x = u * u * u * from.x + 3 * u * u * t * middle + 3 * u * t * t * middle + t * t * t * to.x
  const y = u * u * u * from.y + 3 * u * u * t * from.y + 3 * u * t * t * to.y + t * t * t * to.y
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }
}

/** The SVG path through the points, bending gently between each pair. */
export function riverPath(points: Point[]): string {
  if (!points.length) return ''
  let d = `M${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const middle = (a.x + b.x) / 2
    d += `C${middle} ${a.y} ${middle} ${b.y} ${b.x} ${b.y}`
  }
  return d
}

export type BoatState = 'moving' | 'waiting' | 'resting'

export interface Boat {
  id: string
  tool: string
  name: string
  state: BoatState
  color: string
  at: Point
}

interface TerminalLike {
  id: string
  tool: string
  name: string
  running: boolean
}

interface ChatLike {
  id: string
  ai: string
  name: string
  title: string
  state: string
}

/** The most boats drawn on the water; every open session is still listed under it. */
export const MAX_BOATS = 3

/**
 * The sessions that are on the water now: running terminals and open chats.
 * Ended ones are not boats. The first few float around the current stage,
 * each in the middle of its own stretch so they never cover a stage's name:
 * the stretch after it, the one before it, then the next one after.
 */
export function boatsOn(points: Point[], stage: number, terminals: TerminalLike[], chats: ChatLike[]): { boats: Boat[]; crew: Omit<Boat, 'at'>[] } {
  const crew: Omit<Boat, 'at'>[] = [
    ...chats
      .filter((chat) => chat.state !== 'closed' && chat.state !== 'failed')
      .map((chat) => ({
        id: chat.id,
        tool: chat.ai,
        name: chat.title || chat.name,
        state: (chat.state === 'working' || chat.state === 'connecting' ? 'moving' : chat.state === 'waiting' ? 'waiting' : 'resting') as BoatState,
        color: TOOL_COLORS[chat.ai] ?? TOOL_COLORS.shell,
      })),
    ...terminals
      .filter((terminal) => terminal.running)
      .map((terminal) => ({
        id: terminal.id,
        tool: terminal.tool,
        name: terminal.name,
        state: 'moving' as BoatState,
        color: TOOL_COLORS[terminal.tool] ?? TOOL_COLORS.shell,
      })),
  ]
  if (points.length < 2) return { boats: [], crew }
  // Stretch i runs from stage i+1 to stage i+2. The current stage is `here`;
  // after the last gate the river ends, so the boats rest on its last stretch.
  const stretches = points.length - 1
  const here = Math.min(Math.max(stage - 1, 0), points.length - 1)
  const nearest = here < stretches ? here : stretches - 1
  const order = [nearest, nearest - 1, nearest + 1, nearest - 2, nearest + 2].filter((i) => i >= 0 && i < stretches)
  const boats = crew.slice(0, Math.min(MAX_BOATS, order.length)).map((boat, k) => ({
    ...boat,
    at: along(points[order[k]], points[order[k] + 1], 0.5),
  }))
  return { boats, crew }
}
