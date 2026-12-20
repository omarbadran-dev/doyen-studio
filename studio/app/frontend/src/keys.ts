// Keyboard shortcuts: what each action's keys are, how a key press is written,
// and how a combo is shown on Windows, Linux and Mac. "Mod" is Ctrl, or Cmd on a Mac.

export const ACTIONS = ['newSession', 'settings', 'panel', 'work', 'journey', 'files', 'history', 'map'] as const
export type Action = (typeof ACTIONS)[number]

export const DEFAULT_KEYS: Record<Action, string> = {
  newSession: 'Mod+N',
  settings: 'Mod+,',
  panel: 'Mod+B',
  work: 'Mod+1',
  journey: 'Mod+2',
  files: 'Mod+3',
  history: 'Mod+4',
  map: 'Mod+5',
}

/** Keys the system or every app already uses; taking one would surprise people. */
export const TAKEN = ['Mod+C', 'Mod+V', 'Mod+X', 'Mod+Z', 'Mod+A', 'Mod+Q', 'Mod+W', 'Mod+S', 'Mod+F', 'Mod+P', 'Mod+R', 'Mod+T', 'Alt+F4']

export const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

/** The keys in effect: the person's own, then the defaults. "off" means none. */
export function keysFor(own: { [action: string]: string | undefined } | null | undefined): Record<Action, string> {
  const keys = { ...DEFAULT_KEYS }
  for (const action of ACTIONS) if (own?.[action]) keys[action] = own[action]
  return keys
}

const PUNCTUATION: Record<string, string> = {
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Equal: '=', Minus: '-', Backquote: 'Backquote',
}

/** Writes a key press as a combo, or null for a press that can't be one (a lone Shift). */
export function comboOf(
  event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
  mac: boolean,
): string | null {
  const { code } = event
  let key: string | null = null
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3)
  else if (/^Digit[0-9]$/.test(code)) key = code.slice(5)
  else if (/^Numpad[0-9]$/.test(code)) key = code.slice(6)
  else if (/^F([1-9]|1[0-2])$/.test(code)) key = code
  else if (PUNCTUATION[code]) key = PUNCTUATION[code]
  if (!key) return null
  const mod = mac ? event.metaKey : event.ctrlKey
  // A plain letter or number is typing, not a shortcut; F keys can stand alone.
  if (!mod && !event.altKey && !/^F\d+$/.test(key)) return null
  return [mod && 'Mod', event.altKey && 'Alt', event.shiftKey && 'Shift', key].filter(Boolean).join('+')
}

/** A combo as people read it on this system: "Ctrl+Shift+N", or "⌘⇧N" on a Mac. */
export function show(combo: string, mac: boolean): string {
  if (combo === 'off') return ''
  const parts = combo.split('+')
  const key = parts.pop()!
  const name = key === 'Backquote' ? '`' : key
  if (mac) {
    const sign: Record<string, string> = { Mod: '⌘', Alt: '⌥', Shift: '⇧' }
    return parts.map((p) => sign[p]).join('') + name
  }
  return [...parts.map((p) => (p === 'Mod' ? 'Ctrl' : p)), name].join('+')
}

/** The action already on these keys, other than the one being changed. */
export function clash(keys: Record<Action, string>, action: Action, combo: string): Action | null {
  if (combo === 'off') return null
  return ACTIONS.find((other) => other !== action && keys[other] === combo) ?? null
}

/**
 * The key a shortcut means, whatever the keyboard layout. With an Arabic layout, the key marked C
 * types "ؤ", so event.key is never "c": the physical key (event.code) is what counts for letters.
 */
export function shortcutKey(event: { key: string; code?: string }): string {
  const letter = /^Key([A-Z])$/.exec(event.code ?? '')
  return letter ? letter[1]!.toLowerCase() : event.key.toLowerCase()
}
