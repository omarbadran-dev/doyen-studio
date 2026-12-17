// The calm side: how far the project is, what it has used and how today went.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AIService, ProjectService, type Chat, type Connection } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Item, Report } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/progress'
import type { Today } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/stats'
import type { Stage } from '../i18n'
import { moodOf } from '../assistant'
import { arrange, hide, justFinished, move, moveTo, show, type Layout } from '../dashboard'
import { useChat } from '../chats'
import { useSettings } from '../settings'
import { Falcon } from '../ui/Falcon'
import { Flag } from '../ui/Flag'
import { ForwardArrow, Icon } from '../ui/icons'
import { Ring } from '../ui/Ring'
import type { PlanUse } from '../limits'
import { ModelChanges, PlanLimits, Tokens } from './Usage'
import { useReorder } from '../ui/reorder'
import { TeamCard } from './TeamCard'

/** The parts of the dashboard, in their usual order. */
const PARTS = ['progress', 'next', 'tasks', 'services', 'team', 'tokens', 'plan', 'switches', 'assistant', 'today'] as const
type Part = (typeof PARTS)[number]

export default function Panel(props: {
  /** The open project's folder: each project keeps its own arrangement. */
  project: string
  report: Report | null
  today: Today | null
  chats: Chat[]
  /** The chat on screen, if any. */
  chat: Chat | undefined
  /** The next step, on the screens that do not already show it. */
  next: Stage | undefined
  /** How much of each AI plan is used. */
  plans: PlanUse[]
  onOpenStage: () => void
  /** Starts a chat on a task of this computer's. */
  onTask: (number: number) => void
  onError: (error: unknown) => void
  /** Closes the panel where it opens over the work, on narrow windows. */
  onClose?: () => void
}) {
  const { t, settings } = useSettings()
  const { report, today, next } = props
  const [layout, setLayout] = useState<Layout>({ order: [], hidden: [] })
  const [arranging, setArranging] = useState(false)
  // The part that just landed beats once.
  const [beat, setBeat] = useState('')
  // Once a part has been moved, the parts are not new: moving them in the page
  // would otherwise replay their arrival.
  const [moved, setMoved] = useState(false)
  const partsBox = useRef<Record<string, HTMLDivElement | null>>({})

  useEffect(() => {
    let wanted = true
    setLayout({ order: [], hidden: [] })
    ProjectService.Dashboard().then((l) => wanted && setLayout({ order: l.order ?? [], hidden: l.hidden ?? [] }), console.error)
    return () => {
      wanted = false
    }
  }, [props.project])

  function change(next: Layout) {
    setLayout(next)
    ProjectService.SetDashboard(next).catch(props.onError)
  }

  const names: Record<Part, string> = {
    progress: t.panel.progress,
    next: t.work.next,
    tasks: t.dashboard.tasks,
    services: t.dashboard.services,
    team: t.team.title,
    tokens: t.usage.title,
    plan: t.plan.title,
    switches: t.usage.switches,
    assistant: t.assistant.title,
    today: t.panel.today,
  }

  const content: Record<Part, ReactNode> = {
    progress: report && report.source !== 'none' && (
      <section className="panel-card arrive">
        <h2>{t.panel.progress}</h2>
        <Ring percent={report.percent} label={t.panel.ringLabel(report.percent)} />
        <p>
          {report.source === 'journey'
            ? t.panel.stagesDone(report.tasks.done, report.tasks.total)
            : t.panel.tasksDone(report.tasks.done, report.tasks.total)}
        </p>
        {report.checks.total > 0 && <p className="muted small">{t.panel.checksDone(report.checks.done, report.checks.total)}</p>}
        <p className="muted small">
          {report.source === 'github' ? t.panel.fromGitHub : report.source === 'tasks' ? t.panel.fromFile : t.panel.fromJourney}
        </p>
      </section>
    ),
    next: next && (
      <section className="panel-card next-card arrive">
        <h2>{t.work.next}</h2>
        <p className="next-title">{next.next}</p>
        <button className="secondary" onClick={props.onOpenStage}>
          {t.work.openStage}
          <ForwardArrow />
        </button>
      </section>
    ),
    tasks: report?.items?.length ? <Tasks report={report} onTask={props.onTask} /> : null,
    services: <Services report={report} chats={props.chats} />,
    team: <TeamCard project={props.project} onError={props.onError} />,
    // It reloads whenever a chat moves, which is when tokens are used.
    tokens: <Tokens moved={props.chats.map((c) => `${c.id}:${c.state}:${c.tokens}`).join()} onError={props.onError} />,
    plan: props.plans.length > 0 && <PlanLimits uses={props.plans} />,
    switches: props.chat && <ModelChanges chat={props.chat} />,
    assistant: props.chat && settings.assistant && <Assistant chat={props.chat} />,
    today: today && (
      <section className="panel-card today arrive">
        <h2>{t.panel.today}</h2>
        {!(props.chat && settings.assistant) && <Falcon size={40} />}
        <p>{t.panel.workTime(today.minutes)}</p>
        <p className="muted small">{t.panel.finishedToday(today.done)}</p>
      </section>
    ),
  }

  const view = arrange(PARTS, layout)
  const land = (id: string, next: Layout) => {
    if (next === layout) return
    change(next)
    setBeat(id)
    setMoved(true)
  }
  const reorder = useReorder({
    ids: view.shown,
    rows: partsBox,
    onLand: (id, to) => land(id, moveTo(PARTS, layout, id, to)),
    onStep: (id, by) => land(id, move(PARTS, layout, id, by)),
  })
  return (
    <aside className={moved ? 'panel moved' : 'panel'} aria-label={t.nav.status}>
      {props.onClose && (
        <button className="icon-button panel-close" aria-label={t.common.close} title={t.common.close} onClick={props.onClose}>
          <Icon name="close" size={17} />
        </button>
      )}
      {settings.palestine && (
        <div className="palestine-card">
          <Flag width={40} label={t.palestine.flag} />
          <p>{t.palestine.note}</p>
        </div>
      )}

      {/* The same element in both modes, so a part keeps what it holds. */}
      {view.shown.map((id, i) => {
        const name = names[id as Part]
        const landed = (next: Layout) => {
          change(next)
          setBeat(id)
          setMoved(true)
        }
        const motion = reorder.row(id, i)
        const classes = ['part', motion.className]
        if (arranging) classes.push('arranging')
        if (beat === id) classes.push('beat')
        // The handle that moves this part: by dragging, or by the arrow keys.
        const grip = (className: string) => (
          <button className={className} aria-label={t.layout.grip(name)} title={t.layout.grip(name)} {...reorder.grip(id, i)}>
            ⠿
          </button>
        )
        return (
          <div key={id} ref={(el) => (partsBox.current[id] = el)} className={classes.join(' ')} style={motion.style} onAnimationEnd={() => beat === id && setBeat('')}>
            {arranging && (
              <div className="part-tools">
                {grip('icon-button grip')}
                <b>{name}</b>
                <button className="icon-button" aria-label={`${t.dashboard.up}: ${name}`} disabled={i === 0} onClick={() => landed(move(PARTS, layout, id, -1))}>
                  ↑
                </button>
                <button className="icon-button" aria-label={`${t.dashboard.down}: ${name}`} disabled={i === view.shown.length - 1} onClick={() => landed(move(PARTS, layout, id, 1))}>
                  ↓
                </button>
                <button className="link small" onClick={() => change(hide(layout, id))}>
                  {t.dashboard.hide}
                </button>
              </div>
            )}
            {!arranging && content[id as Part] && grip('icon-button grip part-grip')}
            {content[id as Part]}
            {arranging && !content[id as Part] && <p className="muted small part-later">{t.dashboard.later}</p>}
          </div>
        )
      })}

      {arranging && view.hidden.length > 0 && (
        <section className="panel-card hidden-parts">
          <h2>{t.dashboard.hidden}</h2>
          <ul>
            {view.hidden.map((id) => (
              <li key={id}>
                <span>{names[id as Part]}</span>
                <button className="link small" onClick={() => change(show(layout, id))}>
                  {t.dashboard.show}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {arranging && (layout.order.length > 0 || layout.hidden.length > 0) && (
        <button className="ghost small arrange" onClick={() => change({ order: [], hidden: [] })}>
          {t.layout.order}
        </button>
      )}
      <button className={arranging ? 'secondary arrange' : 'link small arrange'} aria-pressed={arranging} onClick={() => setArranging(!arranging)}>
        {arranging ? t.dashboard.done : t.dashboard.arrange}
      </button>
    </aside>
  )
}

/** The tasks: how many are done, those that just finished, and what comes next. */
function Tasks({ report, onTask }: { report: Report | null; onTask: (number: number) => void }) {
  const { t } = useSettings()
  const before = useRef<Item[] | undefined>(undefined)
  const [finished, setFinished] = useState<Item[]>([])
  const items = report?.items ?? null

  useEffect(() => {
    if (!items) return
    const fresh = justFinished(before.current, items) as Item[]
    before.current = items
    if (fresh.length) setFinished((list) => [...fresh, ...list].slice(0, 3))
  }, [items])

  if (!report || !items || items.length === 0) return null
  const tasks = items.filter((item) => !item.check)
  const done = tasks.filter((item) => item.done).length
  const upNext = tasks.filter((item) => !item.done).slice(0, 3)
  const label = (item: Item) => (item.number ? `#${item.number} ${item.title}` : item.title)
  return (
    <section className="panel-card tasks-card arrive">
      <h2>{t.dashboard.tasks}</h2>
      <div className="meter" role="meter" aria-label={t.dashboard.tasks} aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={done}>
        <span style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} />
      </div>
      <p className="muted small">{t.panel.tasksDone(done, tasks.length)}</p>
      {finished.length > 0 && (
        <>
          <h3>{t.dashboard.justFinished}</h3>
          <ul aria-live="polite">
            {finished.map((item) => (
              <li key={label(item)} className="finished">
                <span aria-hidden>✓</span> <bdi>{label(item)}</bdi>
              </li>
            ))}
          </ul>
        </>
      )}
      {upNext.length > 0 && (
        <>
          <h3>{t.dashboard.nextUp}</h3>
          <ul>
            {upNext.map((item) => (
              <li key={label(item)} className="task-next">
                <span>
                  <bdi>{label(item)}</bdi>
                  {item.inReview && <span className="muted small"> · {t.dashboard.inReview}</span>}
                  {!item.mine && item.person && (
                    <span className="muted small">
                      {' '}
                      · {t.dashboard.forPerson(item.person)}
                    </span>
                  )}
                </span>
                {item.mine && item.number ? (
                  <button className="ghost small" onClick={() => onTask(item.number!)} title={t.dashboard.startTaskHint}>
                    {t.dashboard.startTask}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/**
 * What is connected, by name: brand rules decide where a logo may go, and
 * Anthropic's needs written permission, so only names for now.
 */
function Services({ report, chats }: { report: Report | null; chats: Chat[] }) {
  const { t } = useSettings()
  const [connections, setConnections] = useState<Connection[]>([])
  useEffect(() => {
    let wanted = true
    AIService.Connections().then((list) => wanted && setConnections(list ?? []), console.error)
    return () => {
      wanted = false
    }
  }, [chats.length])
  const names = connections.filter((c) => c.status === 'ready').map((c) => c.name)
  if (report?.source === 'github') names.push(t.dashboard.github)
  return (
    <section className="panel-card services-card arrive">
      <h2>{t.dashboard.services}</h2>
      {names.length === 0 ? (
        <p className="muted small">{t.dashboard.noServices}</p>
      ) : (
        <ul className="service-strip">
          {names.map((name) => (
            <li key={name}>
              <span className="dot" aria-hidden />
              <bdi>{name}</bdi>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// The falcon, showing what the chat on screen is doing right now.
function Assistant({ chat }: { chat: Chat }) {
  const { t } = useSettings()
  const items = useChat(chat.id)
  const mood = moodOf(chat.state, items.slice(-12).map((item) => item.event))
  return (
    <section className="panel-card assistant-card arrive" aria-live="polite">
      <h2>{t.assistant.title}</h2>
      <Falcon size={40} mood={mood} />
      <p className="assistant-line">{t.assistant[mood]}</p>
    </section>
  )
}
