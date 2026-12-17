// One xterm.js terminal for each session. They live outside React, so changing
// screens keeps what is on them.
import { Events } from '@wailsio/runtime'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { TerminalService, type Output } from '../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { forTerminal } from './ui/arabic'

interface Live {
  term: Terminal
  fit: FitAddon
  box: HTMLDivElement
  /** Bytes already on screen. */
  shown: number
  /** Pieces that arrived while the history was loading; null once it is on screen. */
  early: Output[] | null
  /** Reads the bytes as text; a character cut between two pieces waits for its rest. */
  text: TextDecoder
}

const live = new Map<string, Live>()

/** When each session last printed something. The map pulses with it. */
export const lastPrinted = new Map<string, number>()

Events.On('terminal:output', (event) => {
  const piece = event.data as Output
  lastPrinted.set(piece.id, performance.now())
  const terminal = live.get(piece.id)
  if (!terminal) return // it asks for the whole history when it is first shown
  if (terminal.early) terminal.early.push(piece)
  else print(terminal, piece)
})

function print(terminal: Live, piece: Output) {
  if (piece.end <= terminal.shown) return
  const bytes = Uint8Array.from(atob(piece.data), (c) => c.charCodeAt(0))
  // Arabic is joined and turned round on its way in (ui/arabic.ts); everything else is as printed.
  terminal.term.write(forTerminal(terminal.text.decode(bytes, { stream: true })))
  terminal.shown = piece.end
}

let family = '"Cascadia Mono", Consolas, "Courier New", monospace'

/** The chosen font, then one that has every Arabic letter form, so Arabic never comes out as boxes. */
const withArabic = (chosen: string) => chosen.replace(/,?\s*monospace\s*$/, '') + ', "IBM Plex Sans Arabic", "Segoe UI", monospace'
let size = 14

/** Sets the font of every terminal, open or still to come. */
export function setTerminalType(nextFamily: string, nextSize: number) {
  if (nextFamily === family && nextSize === size) return
  family = nextFamily
  size = nextSize
  for (const terminal of live.values()) {
    terminal.term.options.fontFamily = withArabic(family)
    terminal.term.options.fontSize = size
    if (terminal.term.element) terminal.fit.fit()
  }
}

function create(id: string): Live {
  const box = document.createElement('div')
  box.className = 'terminal-box'
  const term = new Terminal({
    fontFamily: withArabic(family),
    fontSize: size,
    cursorBlink: true,
    // A terminal stays dark in both themes: the tools choose their colours for it.
    theme: {
      background: '#1c1916',
      foreground: '#f7f0e4',
      cursor: '#f0603a',
      selectionBackground: '#4c453d',
    },
  })
  const fit = new FitAddon()
  term.loadAddon(fit)
  const terminal: Live = { term, fit, box, shown: 0, early: [], text: new TextDecoder() }
  live.set(id, terminal)
  // What the person types goes to the program. A closed session just ignores it.
  term.onData((text) => void TerminalService.Write(id, text).catch(() => {}))

  TerminalService.History(id)
    .then((history) => print(terminal, history))
    .catch(() => {})
    .finally(() => {
      terminal.early?.forEach((piece) => print(terminal, piece))
      terminal.early = null
    })
  return terminal
}

/** Shows a session's terminal inside parent. Returns the way to take it out again. */
export function showTerminal(id: string, parent: HTMLElement): () => void {
  const terminal = live.get(id) ?? create(id)
  parent.replaceChildren(terminal.box)
  if (!terminal.term.element) terminal.term.open(terminal.box)
  const resize = new ResizeObserver(() => {
    terminal.fit.fit()
    void TerminalService.Resize(id, terminal.term.cols, terminal.term.rows).catch(() => {})
  })
  resize.observe(parent)
  terminal.term.focus()
  return () => {
    resize.disconnect()
    terminal.box.remove()
  }
}

/** Frees the terminal of a session that was closed. */
export function dropTerminal(id: string) {
  live.get(id)?.term.dispose()
  live.delete(id)
  lastPrinted.delete(id)
}
