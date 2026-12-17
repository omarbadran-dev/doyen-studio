// What the project has used: tokens, a limit if the person sets one, and every
// time the model changed.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChatService, type Chat, type ProjectUsage } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { useChat } from '../chats'
import { levelOf, newAlerts, resetLabel, type Alert, type PlanUse, type PlanWindow } from '../limits'
import { NumberPop } from '../kit3d/moves'
import { useSettings } from '../settings'
import { numberLocale } from '../i18n'

export function Tokens({ moved, onError }: { moved: string; onError: (error: unknown) => void }) {
  const { t, lang } = useSettings()
  const [usage, setUsage] = useState<ProjectUsage | null>(null)
  const [typing, setTyping] = useState<string | null>(null) // the new limit, while it is typed
  const number = (n: number) => n.toLocaleString(numberLocale(lang))
  const load = () => ChatService.Usage().then(setUsage, console.error)

  useEffect(() => {
    load()
  }, [moved])

  function save(limit: number) {
    setTyping(null)
    ChatService.SetBudget(limit).then(load, onError)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const limit = Math.floor(Number(typing))
    if (limit > 0) save(limit)
  }

  if (!usage) return null
  const { tokens, budget } = usage
  const full = budget > 0 && tokens >= budget
  const [usedBefore, usedAfter] = t.usage.used('\u0000').split('\u0000')
  return (
    <section className="panel-card usage arrive">
      <h2>{t.usage.title}</h2>
      <p className="usage-count">
        {/* Only the digits that changed pop, as the project uses more. */}
        {usedBefore}
        <NumberPop value={tokens} format={number} quiet />
        {usedAfter}
      </p>
      {budget > 0 && (
        <>
          <div
            className={`meter ${full ? 'full' : tokens > budget * 0.8 ? 'near' : ''}`}
            role="meter"
            aria-label={t.usage.title}
            aria-valuemin={0}
            aria-valuemax={budget}
            aria-valuenow={Math.min(tokens, budget)}
          >
            <span style={{ width: `${Math.min(100, (tokens / budget) * 100)}%` }} />
          </div>
          <p className="muted small">{t.usage.ofLimit(number(budget))}</p>
        </>
      )}
      {full && (
        <p className="small usage-full" role="alert">
          {t.usage.full}
        </p>
      )}
      {typing === null ? (
        <button className="link small" onClick={() => setTyping(String(budget || 200000))}>
          {budget > 0 ? t.usage.changeLimit : t.usage.setLimit}
        </button>
      ) : (
        <form className="limit-form" onSubmit={submit}>
          <input
            type="number"
            min={1000}
            step={1000}
            autoFocus
            dir="ltr"
            value={typing}
            aria-label={t.usage.limitLabel}
            onChange={(event) => setTyping(event.target.value)}
            onKeyDown={(event) => event.key === 'Escape' && setTyping(null)}
          />
          <button className="secondary">{t.usage.save}</button>
          {budget > 0 && (
            <button type="button" className="link small" onClick={() => save(0)}>
              {t.usage.removeLimit}
            </button>
          )}
        </form>
      )}
    </section>
  )
}

/** Every switch in the chat on screen: to which model, and why. */
export function ModelChanges({ chat }: { chat: Chat }) {
  const { t, lang } = useSettings()
  const changes = useChat(chat.id)
    .flatMap((item) => (item.switch ? [item.switch] : []))
    .slice(-5)
    .reverse()
  if (changes.length === 0) return null
  const name = (id: string) => chat.models?.find((model) => model.id === id)?.label ?? id
  return (
    <section className="panel-card switches arrive">
      <h2>{t.usage.switches}</h2>
      <ol>
        {changes.map((change) => (
          <li key={change.at + change.to}>
            <b>
              <bdi>{name(change.to)}</bdi>
            </b>
            <time className="muted small" dateTime={change.at}>
              {new Date(change.at).toLocaleTimeString(numberLocale(lang), { hour: 'numeric', minute: '2-digit' })}
            </time>
            <span className="muted small">{(t.chat.why as Record<string, string>)[change.why] ?? change.why}</span>
            {change.from && <span className="muted small">{t.usage.from(name(change.from))}</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}

/**
 * How much of each AI plan is used, read again every minute and whenever a
 * chat moves. onAlert hears of each window that nears or reaches its limit,
 * once, so the person is told before the limit stops them.
 */
export function usePlanLimits(moved: string, onAlert: (alert: Alert) => void): PlanUse[] {
  const [uses, setUses] = useState<PlanUse[]>([])
  const told = useRef(new Set<string>())
  const alert = useRef(onAlert)
  alert.current = onAlert

  useEffect(() => {
    let live = true
    const load = () =>
      ChatService.PlanLimits().then((list) => {
        if (!live) return
        const fresh = list ?? []
        const news = newAlerts(fresh, told.current)
        told.current = news.told
        setUses(fresh)
        news.alerts.forEach((a) => alert.current(a))
      }, console.error)
    load()
    const timer = setInterval(load, 60_000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [moved])
  return uses
}

/** The words for an alert, in the person's language. */
export function useAlertText(): (alert: Alert) => string {
  const { t, lang } = useSettings()
  return (alert) => {
    const window = windowName(t.plan.windows, alert.window)
    const at = alert.window.resets ? resetLabel(alert.window.resets, lang, new Date()) : ''
    return alert.level === 'full'
      ? t.plan.full(alert.ai, window, at)
      : t.plan.near(alert.ai, window, Math.round(alert.window.used).toLocaleString(numberLocale(lang)), at)
  }
}

function windowName(names: Record<string, string>, window: PlanWindow): string {
  return names[window.name] ?? window.name
}

/** Each plan's windows: how much is used and when each resets. */
export function PlanLimits({ uses }: { uses: PlanUse[] }) {
  const { t, lang } = useSettings()
  if (uses.length === 0) return null
  const now = new Date()
  return (
    <section className="panel-card usage plan arrive">
      <h2>{t.plan.title}</h2>
      {uses.map((use) => (
        <div key={use.ai} className="plan-use">
          <h3>{use.name}</h3>
          {(use.windows ?? []).map((window) => {
            const level = levelOf(window)
            const name = windowName(t.plan.windows, window)
            return (
              <div key={window.name} className="plan-window">
                <p className="small">
                  <span>{name}</span>
                  <span className={level ? 'usage-full' : 'muted'}>{t.plan.used(Math.round(window.used).toLocaleString(numberLocale(lang)))}</span>
                </p>
                <div
                  className={`meter ${level ?? ''}`}
                  role="meter"
                  aria-label={`${use.name}, ${name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(100, window.used)}
                >
                  <span style={{ width: `${Math.min(100, window.used)}%` }} />
                </div>
                {window.resets ? <p className="muted small">{t.plan.resets(resetLabel(window.resets, lang, now))}</p> : null}
              </div>
            )
          })}
        </div>
      ))}
      <p className="muted small">{t.plan.from}</p>
    </section>
  )
}
