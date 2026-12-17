// The palettes on the Settings screen, and how a chosen accent becomes the
// page's colours. The Doyen logo and eye keep --pupil, so no palette changes them.

export interface Palette {
  key: string
  /** The accent on a light page and on a dark page. */
  light: string
  dark: string
}

export const PALETTES: Palette[] = [
  { key: 'cairo', light: '#c8391a', dark: '#f0603a' },
  { key: 'nile', light: '#1f6f8b', dark: '#4fb3d1' },
  { key: 'olive', light: '#4f7a28', dark: '#8cc152' },
  { key: 'indigo', light: '#4b4fc4', dark: '#8f93f2' },
  { key: 'rose', light: '#b8326a', dark: '#ef7aa8' },
]

/** Relative luminance of a #rrggbb colour, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Text on the accent: white or near-black, whichever reads better. */
export function onAccent(accent: string): string {
  return contrast(accent, '#ffffff') >= contrast(accent, '#1c0f0a') ? '#ffffff' : '#1c0f0a'
}

/** The accent to use, or null for Studio's own colours from the style sheet. */
export function accentFor(colours: { palette: string; accent: string } | undefined, dark: boolean): string | null {
  if (!colours || colours.palette === 'cairo') return null
  if (colours.palette === 'custom') return /^#[0-9a-f]{6}$/.test(colours.accent) ? colours.accent : null
  const p = PALETTES.find((x) => x.key === colours.palette)
  return p ? (dark ? p.dark : p.light) : null
}

/** True when the accent is hard to read as text or a line on the page. */
export function lowContrast(accent: string, dark: boolean): boolean {
  return contrast(accent, dark ? '#1c1a18' : '#fbf6ee') < 3
}
