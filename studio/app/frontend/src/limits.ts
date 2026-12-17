// How much of each AI plan's usage windows is used, and when to tell the
// person. Plain data in, plain data out, so it is tested without a browser
// (test/limits.test.mjs).

export interface PlanWindow {
  name: string
  minutes?: number
  used: number // percent
  resets?: number // Unix seconds
}

export interface PlanUse {
  ai: string
  name: string
  at: number
  windows: PlanWindow[] | null
}

/** From this share of a window, in percent, the person is told. */
export const NEAR_AT = 80

export type Level = 'near' | 'full' | null

export function levelOf(window: PlanWindow): Level {
  if (window.used >= 100) return 'full'
  if (window.used >= NEAR_AT) return 'near'
  return null
}

export interface Alert {
  key: string
  ai: string
  window: PlanWindow
  level: 'near' | 'full'
}

/**
 * The windows the person has not yet been told about: each window is told
 * once when it nears its limit and once more when it reaches it, and again in
 * its next period. told holds what was already said; the result adds to it.
 */
export function newAlerts(uses: PlanUse[], told: ReadonlySet<string>): { alerts: Alert[]; told: Set<string> } {
  const next = new Set(told)
  const alerts: Alert[] = []
  for (const use of uses) {
    for (const window of use.windows ?? []) {
      const level = levelOf(window)
      if (!level) continue
      const key = `${use.ai}:${window.name}:${window.resets ?? 0}:${level}`
      if (next.has(key)) continue
      next.add(key)
      alerts.push({ key, ai: use.name, window, level })
    }
  }
  return { alerts, told: next }
}

/** When a window resets: the time today, or the day and time later on. */
export function resetLabel(resets: number, lang: string, now: Date): string {
  const at = new Date(resets * 1000)
  const soon = at.getTime() - now.getTime() < 20 * 60 * 60 * 1000
  return at.toLocaleString(lang === 'ar' ? 'ar-u-nu-latn' : lang, soon ? { hour: 'numeric', minute: '2-digit' } : { weekday: 'long', hour: 'numeric', minute: '2-digit' })
}
