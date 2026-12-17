// What a service's profile shows that isn't the service's own data: its mark.

const COLOURS = ['#c8391a', '#1f6f8b', '#4f7a28', '#4b4fc4', '#b8326a', '#8a5a2b', '#2e7a4f']

/** The first letter of each of the first two words, or a single word's first two letters. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase()
  return words[0][0].toUpperCase() + (words[0][1] ?? '').toLowerCase()
}

/** The same name always gets the same colour. */
export function colourOf(name: string): string {
  let sum = 0
  for (const c of name) sum = (sum * 31 + c.charCodeAt(0)) >>> 0
  return COLOURS[sum % COLOURS.length]
}
