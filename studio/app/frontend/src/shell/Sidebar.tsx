// The side of the workshop: the project, its sessions and where its journey is.
// A session is a chat on Studio's screen, or a terminal.
import type { Chat, Session } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Project } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/project'
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { arrange, move, moveTo, type Layout } from '../dashboard'
import { useSettings } from '../settings'
import { Wordmark } from '../ui/Brand'
import { Icon, Lotus } from '../ui/icons'
import { carriesFile, dropFile } from '../ui/filedrag'
import { useReorder } from '../ui/reorder'

export type Page = 'settings' | 'about'

export default function Sidebar(props: {
  project: Project
  chats: Chat[]
  sessions: Session[]
  /** The chat or terminal on screen, if any. */
  active: string | undefined
  page: Page | null
  busy: boolean
  onNewSession: () => void
  onSession: (id: string) => void
  onStage: (stage: number) => void
  onPage: (page: Page) => void
  onLeave: () => void
}) {
  const { t } = useSettings()
  const { project } = props
  return (
    <aside className="sidebar" aria-label={t.nav.side}>
      <div className="lattice-fade bottom" aria-hidden="true">
        <div className="lattice" />
      </div>
      <div className="side-brand">
        <Wordmark width={92} />
      </div>
      <div className="side-project">
        {/* The name keeps its own direction; where it sits follows the interface. */}
        <span className="grow">
          <bdi>{project.name}</bdi>
        </span>
        <button className="icon-button" title={t.rail.switchProject} aria-label={t.rail.switchProject} disabled={props.busy} onClick={props.onLeave}>
          <Icon name="home" size={16} />
        </button>
      </div>
      <button className="primary new-session" onClick={props.onNewSession}>
        <Icon name="plus" size={16} />
        {t.rail.newSession}
      </button>

      <div className="side-scroll">
        <h2>{t.rail.sessions}</h2>
        {props.sessions.length + props.chats.length === 0 && <p className="muted small side-none">{t.rail.noSessions}</p>}
        <Sessions {...props} />

        {!project.plain && (
          <>
            <h2>{t.rail.journeyOf(project.name)}</h2>
            <ol className="side-journey">
              {t.stages.map((stage, index) => {
                const n = index + 1
                const state = n < project.stage ? 'done' : n === project.stage ? 'current' : 'ahead'
                return (
                  <li key={n} className={state}>
                    <button onClick={() => props.onStage(n)} aria-current={state === 'current' ? 'step' : undefined}>
                      <span className="node">{state === 'done' ? <Lotus size={11} /> : n}</span>
                      {stage.name}
                    </button>
                  </li>
                )
              })}
            </ol>
          </>
        )}
      </div>

      <div className="side-foot">
        <button className="ghost" aria-current={props.page === 'settings' ? 'page' : undefined} onClick={() => props.onPage('settings')}>
          <Icon name="settings" size={16} />
          {t.nav.settings}
        </button>
        <button className="ghost" aria-current={props.page === 'about' ? 'page' : undefined} onClick={() => props.onPage('about')}>
          <Icon name="about" size={16} />
          {t.nav.about}
        </button>
      </div>
    </aside>
  )
}

/**
 * The sessions, in the order the person dragged them to (#164). The order
 * lasts as long as the sessions do: they end when Studio closes.
 */
function Sessions(props: { project: Project; chats: Chat[]; sessions: Session[]; active: string | undefined; onSession: (id: string) => void }) {
  const { t } = useSettings()
  const [layout, setLayout] = useState<Layout>({ order: [], hidden: [] })
  // The one that just landed beats once.
  const [beat, setBeat] = useState('')
  // The chat a file is being dragged over.
  const [over, setOver] = useState('')
  const rows = useRef<Record<string, HTMLLIElement | null>>({})
  useEffect(() => setLayout({ order: [], hidden: [] }), [props.project.dir])

  const items: Record<string, { name: string; row: ReactNode }> = {}
  for (const chat of props.chats) {
    items[chat.id] = {
      name: chat.title || chat.name,
      row: (
        <button className={chat.id === props.active ? 'active' : ''} onClick={() => props.onSession(chat.id)}>
          <span className={`dot ${chat.state}`} title={(t.chat.states as Record<string, string>)[chat.state]} />
          <bdi>{chat.title || chat.name}</bdi>
          {chat.title && <small>{chat.name}</small>}
        </button>
      ),
    }
  }
  for (const session of props.sessions) {
    items[session.id] = {
      name: session.name,
      row: (
        <button className={session.id === props.active ? 'active' : ''} onClick={() => props.onSession(session.id)}>
          <span className={`dot ${session.running ? 'on' : ''}`} />
          <bdi>{session.name}</bdi>
          <small className="kind" title={session.running ? t.rail.running : t.rail.ended}>
            <Icon name="terminal" size={14} />
          </small>
        </button>
      ),
    }
  }
  const ids = Object.keys(items)
  const shown = arrange(ids, layout).shown
  const landed = (id: string, next: Layout) => {
    if (next === layout) return
    setLayout(next)
    setBeat(id)
  }

  const reorder = useReorder({
    ids: shown,
    rows,
    onLand: (id, to) => landed(id, moveTo(ids, layout, id, to)),
    onStep: (id, by) => landed(id, move(ids, layout, id, by)),
  })

  return (
    <ul className="side-sessions">
      {shown.map((id, i) => {
        const motion = reorder.row(id, i)
        const classes = [motion.className]
        if (beat === id) classes.push('beat')
        if (over === id) classes.push('drop-target')
        // Only a chat takes a file; a terminal does not.
        const isChat = props.chats.some((chat) => chat.id === id)
        const fileProps = isChat
          ? {
              onDragOver: (event: DragEvent) => {
                if (!carriesFile(event)) return
                event.preventDefault()
                setOver(id)
              },
              onDragLeave: () => setOver((now) => (now === id ? '' : now)),
              onDrop: (event: DragEvent) => {
                setOver('')
                if (dropFile(event, id)) props.onSession(id)
              },
            }
          : {}
        return (
          <li key={id} ref={(el) => (rows.current[id] = el)} className={classes.join(' ')} style={motion.style} onAnimationEnd={() => beat === id && setBeat('')} {...fileProps}>
            {items[id].row}
            {shown.length > 1 && (
              <button className="side-grip grip" aria-label={t.layout.grip(items[id].name)} title={t.layout.grip(items[id].name)} {...reorder.grip(id, i)}>
                ⠿
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
