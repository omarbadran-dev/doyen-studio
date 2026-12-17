// The assistant's ready-made characters (#132). Each is drawn on the same 12 by
// 12 grid as the falcon, in the same letters: . empty, b body, l belly,
// s scarf, a accent, w white, d dark. So each moves and holds its signs like
// the falcon does, and the person can still change its colours and name.

export type Character = {
  id: string
  name: { ar: string; en: string }
  body: string
  belly: string
  scarf: string
  accent: string
  /** Empty for the falcon, which is drawn from its own pixels. */
  pixels: string[]
}

export const CHARACTERS: Character[] = [
  { id: 'falcon', name: { ar: 'صقر', en: 'Falcon' }, body: '#8a5a2b', belly: '#ecd9b0', scarf: '#2e7a4f', accent: '#f2b134', pixels: [] },
  {
    id: 'cat',
    name: { ar: 'قطة', en: 'Cat' },
    body: '#e08a3c',
    belly: '#f6e3c6',
    scarf: '#2f6db5',
    accent: '#f2a1a8',
    pixels: [
      '.b........b.',
      '.bb......bb.',
      '.bbbbbbbbbb.',
      '.bwdbbbbwdb.',
      '.bbbbaabbbb.',
      '..bbbbbbbb..',
      '...ssssss...',
      '..bllllllb..',
      '.bbllllllbb.',
      '.bbllllllbbb',
      '..bbbbbbbb.b',
      '..ll....ll..',
    ],
  },
  {
    id: 'owl',
    name: { ar: 'بومة', en: 'Owl' },
    body: '#7a5c45',
    belly: '#e9dcc3',
    scarf: '#b8432f',
    accent: '#f2b134',
    pixels: [
      '.bb......bb.',
      '.bbbbbbbbbb.',
      'bbwwwbbwwwbb',
      'bbwdwbbwdwbb',
      'bbwwwaawwwbb',
      '.bbbbaabbbb.',
      '.bssssssssb.',
      'bbllllllllbb',
      'bbllllllllbb',
      '.bbllllllbb.',
      '..bbbbbbbb..',
      '...aa..aa...',
    ],
  },
  {
    id: 'fennec',
    name: { ar: 'فنك', en: 'Fennec' },
    body: '#d9a35f',
    belly: '#f4e6cc',
    scarf: '#2e7a4f',
    accent: '#f0b7a4',
    pixels: [
      'b..........b',
      'bb........bb',
      'bab......bab',
      'babbbbbbbbab',
      '.bbwdbbwdbb.',
      '.bbbbbbbbbb.',
      '..bllddllb..',
      '...ssssss...',
      '..bllllllb..',
      '.bbllllllbb.',
      '..bbbbbbbb..',
      '..dd....dd..',
    ],
  },
  {
    id: 'robot',
    name: { ar: 'روبوت', en: 'Robot' },
    body: '#8a96a3',
    belly: '#dfe6ec',
    scarf: '#c0392b',
    accent: '#f2b134',
    pixels: [
      '.....aa.....',
      '.....dd.....',
      '..bbbbbbbb..',
      '..bwwbbwwb..',
      '..bwdbbwdb..',
      '..bbbbbbbb..',
      '..bbddddbb..',
      '...ssssss...',
      '.bbllllllbb.',
      '.bbllaallbb.',
      '.bbllllllbb.',
      '..dd....dd..',
    ],
  },
]

/** The character a look was drawn from, or undefined when the person drew their own. */
export function characterOf(look: { pixels?: string[] | null }): Character | undefined {
  const pixels = look.pixels ?? []
  return CHARACTERS.find((c) => c.pixels.length === pixels.length && c.pixels.every((row, i) => row === pixels[i]))
}
