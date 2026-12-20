// The fonts a person can pick. Keys match internal/settings/typeface.go, so a
// settings file can only name one of these stacks. Studio ships no fonts of
// its own here: each stack falls back to the next one the computer has.

export interface FontChoice {
  key: string
  name: string
  stack: string
  /** Whether the font has Arabic letters. Only these are offered in Arabic. */
  arabic: boolean
}

const fallback = '"Segoe UI", system-ui, sans-serif'

export const FONTS: FontChoice[] = [
  { key: 'plex', name: 'IBM Plex Sans Arabic', stack: `"IBM Plex Sans Arabic", "Noto Sans Arabic", "Segoe UI Variable Text", ${fallback}`, arabic: true },
  { key: 'noto', name: 'Noto Sans Arabic', stack: `"Noto Sans Arabic", "Noto Sans", ${fallback}`, arabic: true },
  { key: 'segoe', name: 'Segoe UI', stack: `"Segoe UI Variable Text", ${fallback}`, arabic: true },
  { key: 'tahoma', name: 'Tahoma', stack: `Tahoma, ${fallback}`, arabic: true },
  { key: 'system', name: 'System', stack: 'system-ui, sans-serif', arabic: true },
  { key: 'georgia', name: 'Georgia', stack: 'Georgia, "Times New Roman", serif', arabic: false },
]

export const MONO_FONTS: FontChoice[] = [
  { key: 'cascadia', name: 'Cascadia Mono', stack: '"Cascadia Mono", Consolas, ui-monospace, Menlo, "Courier New", monospace', arabic: false },
  { key: 'consolas', name: 'Consolas', stack: 'Consolas, ui-monospace, Menlo, "Courier New", monospace', arabic: false },
  { key: 'jetbrains', name: 'JetBrains Mono', stack: '"JetBrains Mono", "Cascadia Mono", ui-monospace, Menlo, monospace', arabic: false },
  { key: 'fira', name: 'Fira Code', stack: '"Fira Code", "Cascadia Mono", ui-monospace, Menlo, monospace', arabic: false },
  { key: 'dejavu', name: 'DejaVu Sans Mono', stack: '"DejaVu Sans Mono", ui-monospace, Menlo, monospace', arabic: false },
  { key: 'courier', name: 'Courier New', stack: '"Courier New", ui-monospace, Menlo, monospace', arabic: false },
]

/** How much bigger or smaller the whole interface is drawn. */
export const SIZES: Record<string, number> = { small: 0.92, normal: 1, large: 1.1, larger: 1.22 }

/** The fonts that suit a language: in Arabic, only those with Arabic letters. */
export function fontsFor(lang: string): FontChoice[] {
  return lang === 'en' ? FONTS : FONTS.filter((f) => f.arabic)
}

/** The stack to use: the chosen font, or the default when it cannot show the language. */
export function stackFor(key: string, lang: string): string {
  const chosen = fontsFor(lang).find((f) => f.key === key)
  return (chosen ?? FONTS[0]).stack
}

export function monoStack(key: string): string {
  return (MONO_FONTS.find((f) => f.key === key) ?? MONO_FONTS[0]).stack
}

const seen = new Map<string, boolean>()

/**
 * Whether the computer has a font (#260): Studio ships only its Arabic face, so a font in the
 * list may be missing, and picking it would change nothing. Text drawn in the font is measured
 * against two fallbacks; if it matches both, the font isn't there.
 */
export function onComputer(name: string): boolean {
  const known = seen.get(name)
  if (known !== undefined) return known
  const draw = document.createElement('canvas').getContext('2d')
  if (!draw) return true
  const sample = 'mmmmmmmmmmlli1WW@#ابتث'
  const width = (font: string) => {
    draw.font = `72px ${font}`
    return draw.measureText(sample).width
  }
  const here = ['monospace', 'serif'].some((generic) => width(`"${name}", ${generic}`) !== width(generic))
  seen.set(name, here)
  return here
}
