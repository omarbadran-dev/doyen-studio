// What the assistant shows: the state of the chat on screen, read from its
// state and its last events. Plain data in, plain data out, so it is tested
// without a browser (test/assistant.test.mjs).

export type Mood = 'idle' | 'reading' | 'thinking' | 'writing' | 'testing' | 'waiting' | 'done'

interface Event {
  kind: string
  text?: string
  act?: { kind: string; title: string; status?: string } | null
}

// A command that runs tests or checks, in the usual tools of web projects.
const TEST =
  /\b(?:test|tests|vitest|jest|mocha|playwright|cypress|pytest|phpunit|rspec|doyen[- ]check|doyen audit|lint|eslint|tsc|typecheck)\b/i

/** The mood of a chat, from its state ("working", "waiting", "ready", ...) and its events, oldest first. */
export function moodOf(state: string | undefined, events: Event[]): Mood {
  if (state === 'waiting') return 'waiting'
  const last = events[events.length - 1]
  if (state === 'working') {
    for (let at = events.length - 1; at >= 0; at--) {
      const event = events[at]
      if (event.kind === 'you') return 'thinking'
      if (event.kind === 'thought' || event.kind === 'text') return 'thinking'
      if (event.kind === 'action' && event.act) {
        if (event.act.status && event.act.status !== 'running') return 'thinking'
        if (event.act.kind === 'edit') return 'writing'
        if (event.act.kind === 'run') return TEST.test(event.act.title) ? 'testing' : 'thinking'
        return 'reading' // read, search, web
      }
    }
    return 'thinking'
  }
  if (last?.kind === 'done' && last.text === 'ok') return 'done'
  return 'idle'
}
