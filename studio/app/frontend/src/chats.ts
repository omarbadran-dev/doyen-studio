// Each chat's history, and what is typed in its box but not sent yet. They live
// outside React, so changing screens keeps them.
import { Events } from '@wailsio/runtime'
import { useEffect, useSyncExternalStore } from 'react'
import { ChatService, type ChatEntry } from '../bindings/github.com/omarbadran-dev/Doyen/studio/app'

/** One thing in a chat, with a key that stays while its pieces arrive. */
export interface Item extends ChatEntry {
  key: number
}

interface Log {
  items: Item[]
  seq: number
  /** What arrived while the history was loading; null once it is here. */
  early: ChatEntry[] | null
}

const logs = new Map<string, Log>()
const listeners = new Set<() => void>()
const none: Item[] = []

function tell() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Adds an entry to the history the way Go does: pieces of a reply join up, and an action that moved on stays where it was. */
function join(items: Item[], entry: ChatEntry): Item[] {
  const { kind, id } = entry.event
  const last = items[items.length - 1]
  if ((kind === 'text' || kind === 'thought') && last?.event.kind === kind && last.event.id === id) {
    const text = (last.event.text ?? '') + (entry.event.text ?? '')
    return [...items.slice(0, -1), { ...last, seq: entry.seq, event: { ...last.event, text } }]
  }
  if (kind === 'action') {
    for (let at = items.length - 1; at >= 0; at--) {
      if (items[at].event.kind === 'action' && items[at].event.id === id) {
        const next = items.slice()
        next[at] = { ...entry, key: items[at].key }
        return next
      }
    }
  }
  return [...items, { ...entry, key: entry.seq }]
}

Events.On('chat:event', (event) => {
  const { chat, entry } = event.data as { chat: string; entry: ChatEntry }
  const log = logs.get(chat)
  if (!log) return // the whole history is asked for when the chat is first shown
  if (log.early) log.early.push(entry)
  else if (entry.seq > log.seq) {
    logs.set(chat, { items: join(log.items, entry), seq: entry.seq, early: null })
    tell()
  }
})

async function load(id: string) {
  if (logs.has(id)) return
  const early: ChatEntry[] = []
  logs.set(id, { items: none, seq: 0, early })
  try {
    const history = await ChatService.History(id)
    let items: Item[] = (history.entries ?? []).map((entry) => ({ ...entry, key: entry.seq }))
    let seq = history.seq
    for (const entry of early) {
      if (entry.seq <= seq) continue
      items = join(items, entry)
      seq = entry.seq
    }
    logs.set(id, { items, seq, early: null })
    tell()
  } catch (error) {
    logs.delete(id) // try again the next time it is shown
    console.error(error)
  }
}

/** A chat's history, kept up to date. */
export function useChat(id: string | undefined): Item[] {
  const items = useSyncExternalStore(subscribe, () => (id ? logs.get(id)?.items : undefined) ?? none)
  useEffect(() => {
    if (id) load(id)
  }, [id])
  return items
}

/** What is waiting to be sent in a chat. */
export interface Draft {
  text: string
  files: string[]
}

const drafts = new Map<string, Draft>()
const blank: Draft = { text: '', files: [] }

export const draftOf = (id: string): Draft => drafts.get(id) ?? blank

export function setDraft(id: string, patch: Partial<Draft>) {
  drafts.set(id, { ...draftOf(id), ...patch })
  tell()
}

export function useDraft(id: string): Draft {
  return useSyncExternalStore(subscribe, () => draftOf(id))
}

/** Forgets a chat that was closed. */
export function dropChat(id: string) {
  logs.delete(id)
  drafts.delete(id)
}
