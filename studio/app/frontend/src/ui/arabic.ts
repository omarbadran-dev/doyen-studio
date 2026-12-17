// Arabic in a terminal. A terminal draws one character per cell, left to right, and joins nothing,
// so Arabic comes out as loose letters in the wrong order. Before the text is drawn, each Arabic
// letter is swapped for the form it takes in its place in the word (the presentation forms every
// Arabic font carries) and each Arabic phrase is turned round. Every character keeps one cell, so a
// program that draws its screen with the cursor (Claude Code, Codex) still lands where it expects.
//
// Kept simple on purpose: no lam-alef ligature (it would take two cells into one), and a phrase
// that the terminal wraps onto the next line is turned round per line, not across the wrap.

/** For each letter: its isolated, final, initial and medial forms; 0 where the letter has none. */
const FORMS: Record<number, [number, number, number, number]> = {
  0x0621: [0xfe80, 0, 0, 0],
  0x0622: [0xfe81, 0xfe82, 0, 0],
  0x0623: [0xfe83, 0xfe84, 0, 0],
  0x0624: [0xfe85, 0xfe86, 0, 0],
  0x0625: [0xfe87, 0xfe88, 0, 0],
  0x0626: [0xfe89, 0xfe8a, 0xfe8b, 0xfe8c],
  0x0627: [0xfe8d, 0xfe8e, 0, 0],
  0x0628: [0xfe8f, 0xfe90, 0xfe91, 0xfe92],
  0x0629: [0xfe93, 0xfe94, 0, 0],
  0x062a: [0xfe95, 0xfe96, 0xfe97, 0xfe98],
  0x062b: [0xfe99, 0xfe9a, 0xfe9b, 0xfe9c],
  0x062c: [0xfe9d, 0xfe9e, 0xfe9f, 0xfea0],
  0x062d: [0xfea1, 0xfea2, 0xfea3, 0xfea4],
  0x062e: [0xfea5, 0xfea6, 0xfea7, 0xfea8],
  0x062f: [0xfea9, 0xfeaa, 0, 0],
  0x0630: [0xfeab, 0xfeac, 0, 0],
  0x0631: [0xfead, 0xfeae, 0, 0],
  0x0632: [0xfeaf, 0xfeb0, 0, 0],
  0x0633: [0xfeb1, 0xfeb2, 0xfeb3, 0xfeb4],
  0x0634: [0xfeb5, 0xfeb6, 0xfeb7, 0xfeb8],
  0x0635: [0xfeb9, 0xfeba, 0xfebb, 0xfebc],
  0x0636: [0xfebd, 0xfebe, 0xfebf, 0xfec0],
  0x0637: [0xfec1, 0xfec2, 0xfec3, 0xfec4],
  0x0638: [0xfec5, 0xfec6, 0xfec7, 0xfec8],
  0x0639: [0xfec9, 0xfeca, 0xfecb, 0xfecc],
  0x063a: [0xfecd, 0xfece, 0xfecf, 0xfed0],
  0x0641: [0xfed1, 0xfed2, 0xfed3, 0xfed4],
  0x0642: [0xfed5, 0xfed6, 0xfed7, 0xfed8],
  0x0643: [0xfed9, 0xfeda, 0xfedb, 0xfedc],
  0x0644: [0xfedd, 0xfede, 0xfedf, 0xfee0],
  0x0645: [0xfee1, 0xfee2, 0xfee3, 0xfee4],
  0x0646: [0xfee5, 0xfee6, 0xfee7, 0xfee8],
  0x0647: [0xfee9, 0xfeea, 0xfeeb, 0xfeec],
  0x0648: [0xfeed, 0xfeee, 0, 0],
  0x0649: [0xfeef, 0xfef0, 0, 0],
  0x064a: [0xfef1, 0xfef2, 0xfef3, 0xfef4],
  // Persian and Urdu letters that Egyptian text meets now and then
  0x067e: [0xfb56, 0xfb57, 0xfb58, 0xfb59],
  0x0686: [0xfb7a, 0xfb7b, 0xfb7c, 0xfb7d],
  0x06a4: [0xfb6a, 0xfb6b, 0xfb6c, 0xfb6d],
  0x06af: [0xfb92, 0xfb93, 0xfb94, 0xfb95],
  0x06cc: [0xfbfc, 0xfbfd, 0xfbfe, 0xfbff],
}
const TATWEEL = 0x0640

/** Vowel marks and other signs that sit on a letter and take no cell of their own. */
function isMark(c: number): boolean {
  return (c >= 0x064b && c <= 0x065f) || c === 0x0670 || (c >= 0x06d6 && c <= 0x06ed)
}
function isRTL(c: number): boolean {
  return (
    (c >= 0x0590 && c <= 0x08ff) || (c >= 0xfb1d && c <= 0xfdff) || (c >= 0xfe70 && c <= 0xfefc)
  ) && !isDigit(c)
}
function isDigit(c: number): boolean {
  return (c >= 0x30 && c <= 0x39) || (c >= 0x0660 && c <= 0x0669) || (c >= 0x06f0 && c <= 0x06f9)
}
/** A strong left-to-right character: Latin and most other scripts. */
function isLTR(c: number): boolean {
  if (isRTL(c) || isDigit(c) || isMark(c)) return false
  return /\p{L}/u.test(String.fromCodePoint(c))
}
const joinsBoth = (c: number) => c === TATWEEL || (FORMS[c] !== undefined && FORMS[c][2] !== 0)
const joins = (c: number) => c === TATWEEL || FORMS[c] !== undefined

/** The letters of a phrase in the forms their places in their words call for (still in reading order). */
function joinLetters(chars: number[]): number[] {
  const near = (from: number, step: number) => {
    for (let i = from + step; i >= 0 && i < chars.length; i += step) if (!isMark(chars[i])) return chars[i]
    return undefined
  }
  return chars.map((c, i) => {
    const forms = FORMS[c]
    if (!forms) return c
    const before = near(i, -1)
    const after = near(i, 1)
    const fromBefore = before !== undefined && joinsBoth(before)
    const toAfter = forms[2] !== 0 && after !== undefined && joins(after)
    const form = fromBefore && toAfter ? forms[3] : fromBefore ? forms[1] : toAfter ? forms[2] : forms[0]
    return form || forms[0]
  })
}

const MIRROR: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' }

/** Turns one phrase round for a left-to-right grid: letters with their marks, and numbers, stay whole. */
function turn(chars: number[]): string {
  const units: string[] = []
  let i = 0
  while (i < chars.length) {
    if (isDigit(chars[i])) {
      let j = i + 1
      while (j < chars.length && (isDigit(chars[j]) || ((chars[j] === 0x2e || chars[j] === 0x2c || chars[j] === 0x3a) && j + 1 < chars.length && isDigit(chars[j + 1])))) j++
      units.push(String.fromCodePoint(...chars.slice(i, j)))
      i = j
      continue
    }
    let j = i + 1
    while (j < chars.length && isMark(chars[j])) j++
    const unit = String.fromCodePoint(...chars.slice(i, j))
    units.push(MIRROR[unit] ?? unit)
    i = j
  }
  return units.reverse().join('')
}

/** One stretch of plain text (no control sequences): every Arabic phrase in it joined and turned round. */
export function shapeLine(text: string): string {
  const chars = [...text].map((s) => s.codePointAt(0)!)
  if (!chars.some(isRTL)) return text
  let out = ''
  let i = 0
  while (i < chars.length) {
    if (!isRTL(chars[i])) {
      out += String.fromCodePoint(chars[i])
      i++
      continue
    }
    // The phrase runs on through spaces, marks and numbers, up to the last Arabic letter or number
    // before a Latin letter or a line break.
    let end = i
    let j = i
    while (j < chars.length && !isLTR(chars[j]) && chars[j] >= 0x20) {
      if (isRTL(chars[j]) || isDigit(chars[j]) || isMark(chars[j])) end = j
      j++
    }
    // A bracket that closes right after the phrase belongs to it.
    while (end + 1 < chars.length && ')]}»'.includes(String.fromCodePoint(chars[end + 1])) && chars.slice(i, end + 1).some((c) => '([{«'.includes(String.fromCodePoint(c)))) end++
    out += turn(joinLetters(chars.slice(i, end + 1)))
    i = end + 1
  }
  return out
}

/**
 * Text on its way to the terminal: plain text between control sequences is shaped, every control
 * sequence passes through as it is. A sequence cut by the end of a piece is safe too: its rest is
 * plain ASCII, which shaping never changes.
 */
export function forTerminal(text: string): string {
  if (!/[֐-ࣿיִ-﷿ﹰ-ﻼ]/.test(text)) return text
  let out = ''
  let plain = ''
  const flush = () => {
    if (plain) out += shapeLine(plain)
    plain = ''
  }
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '\x1b') {
      flush()
      let j = i + 1
      const kind = text[j]
      if (kind === '[') {
        j++
        while (j < text.length && !(text.charCodeAt(j) >= 0x40 && text.charCodeAt(j) <= 0x7e)) j++
        j++
      } else if (kind === ']' || kind === 'P' || kind === '_' || kind === '^') {
        // a string ends at BEL or at ESC \
        while (j < text.length && text[j] !== '\x07' && !(text[j] === '\x1b' && text[j + 1] === '\\')) j++
        j += text[j] === '\x07' ? 1 : 2
      } else {
        j++
      }
      out += text.slice(i, Math.min(j, text.length))
      i = j
      continue
    }
    if (ch < ' ' || ch === '\x7f') {
      flush()
      out += ch
      i++
      continue
    }
    plain += ch
    i++
  }
  flush()
  return out
}
