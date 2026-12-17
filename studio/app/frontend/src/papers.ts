// The quotation's sums and money, worked out on screen the same way the Go side
// prints them (internal/documents/quotation.go), so the editor shows the page's numbers.

export type Line = { name: string; quantity: number; price: number }
export type Sums = { lines: number[]; subtotal: number; tax: number; total: number }

const NAMES: Record<string, string> = {
  EGP: 'جنيه',
  USD: 'دولار',
  EUR: 'يورو',
  SAR: 'ريال',
  AED: 'درهم',
  KWD: 'دينار',
  QAR: 'ريال قطري',
  GBP: 'جنيه إسترليني',
}

// Go's math.Round rounds halves away from zero; Math.round rounds them up.
const round = (n: number) => Math.sign(n) * Math.round(Math.abs(n))
const ok = (n: number) => Number.isFinite(n)

/** Sums in hundredths of the currency. Each line is rounded once, and free work counts as nothing. */
export function sums(items: Line[], taxPercent: number, free: boolean): Sums {
  const lines = items.map((item) =>
    free || !ok(item.quantity) || !ok(item.price) ? 0 : round(item.quantity * round(item.price * 100)),
  )
  const subtotal = lines.reduce((a, b) => a + b, 0)
  const tax = free || !ok(taxPercent) ? 0 : round((subtotal * taxPercent) / 100)
  return { lines, subtotal, tax, total: subtotal + tax }
}

/** An amount in hundredths with its currency: "EGP 12,500.00", or "12,500.00 جنيه" in Arabic. */
export function money(amount: number, currency: string, language: string): string {
  const sign = amount < 0 ? '-' : ''
  const abs = Math.abs(Math.trunc(amount))
  const whole = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const number = `${sign}${whole}.${String(abs % 100).padStart(2, '0')}`
  if (language === 'ar' && NAMES[currency]) return `${number} ${NAMES[currency]}`
  return `${currency} ${number}`
}

/** Where a deal goes next, and the step back from where it is. */
export const DEAL_STEPS = ['', 'sent', 'accepted', 'paid'] as const
export type DealStatus = (typeof DEAL_STEPS)[number]

export function dealMoves(status: string): { next?: DealStatus; back?: DealStatus } {
  const at = Math.max(0, DEAL_STEPS.indexOf(status as DealStatus))
  return { next: DEAL_STEPS[at + 1], back: at > 0 ? DEAL_STEPS[at - 1] : undefined }
}

/** The quotation's gate opens once the client accepted, and paid unless the work is free. */
export function quotationGateOpen(status: string, free: boolean): boolean {
  return status === 'paid' || (status === 'accepted' && free)
}
