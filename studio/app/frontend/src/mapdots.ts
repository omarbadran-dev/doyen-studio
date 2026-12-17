// The balls of the sessions map, one for each terminal and chat.
import type { Chat, Session } from '../bindings/github.com/omarbadran-dev/Doyen/studio/app'

/** One ball on the map: a terminal or a chat. */
export interface Dot {
  id: string
  tool: string // picks the colour
  name: string
  running: boolean
  busy: boolean // a chat at work: it keeps glowing
  note: string
  here: boolean // on screen now
}

/** The balls for the terminals and chats, oldest first. */
export function dots(
  sessions: Session[],
  chats: Chat[],
  current: string,
  words: { running: string; ended: string; states: Record<string, string> },
): Dot[] {
  return [
    ...sessions.map((session) => ({
      id: session.id,
      tool: session.tool,
      name: session.name,
      running: session.running,
      busy: false,
      note: session.running ? words.running : words.ended,
      here: session.id === current,
    })),
    ...chats.map((chat) => ({
      id: chat.id,
      tool: chat.ai,
      name: chat.name,
      running: chat.state !== 'failed' && chat.state !== 'closed',
      busy: chat.state === 'working' || chat.state === 'waiting',
      note: [words.states[chat.state] ?? chat.state, chat.branch].filter(Boolean).join(' · '),
      here: chat.id === current,
    })),
  ]
}
