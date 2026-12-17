// A file from the Files screen, dragged onto a chat in the sidebar: it is attached to that chat's
// next message. The path travels in the drag itself, so nothing is read until it is sent.
import type { DragEvent } from 'react'
import { draftOf, setDraft } from '../chats'
import { play } from './sound'

const TYPE = 'application/x-doyen-file'
const MOST_FILES = 10

/** Props for a file's button: it can be picked up. */
export function draggableFile(path: string) {
  return {
    draggable: true as const,
    onDragStart(event: DragEvent) {
      event.dataTransfer.setData(TYPE, path)
      event.dataTransfer.effectAllowed = 'copy'
      play('lift')
    },
  }
}

/** True while a Studio file is over the target. */
export function carriesFile(event: DragEvent): boolean {
  return event.dataTransfer.types.includes(TYPE)
}

/** Attaches the dropped file to the chat's draft; false when there was none. */
export function dropFile(event: DragEvent, chatId: string): boolean {
  const path = event.dataTransfer.getData(TYPE)
  if (!path) return false
  event.preventDefault()
  const files = draftOf(chatId).files
  if (!files.includes(path)) setDraft(chatId, { files: [...files, path].slice(0, MOST_FILES) })
  play('drop')
  return true
}
