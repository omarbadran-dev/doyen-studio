// The app: the start screen until a project is open, then the workshop.
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Clipboard, Events } from '@wailsio/runtime'
import {
  AIService,
  AppService,
  ChatService,
  LogService,
  ProjectService,
  TeamService,
  StatsService,
  TerminalService,
  type AppInfo,
  type Chat,
  type ChatMove,
  type Recent,
  type Session,
  type Tool,
} from '../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Report } from '../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/progress'
import type { Project } from '../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/project'
import type { Today } from '../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/stats'
import { dropChat, setDraft } from './chats'
import Loading from './Loading'
import UpdateNotice from './shell/UpdateNotice'
import About from './screens/About'
import Files from './screens/Files'
import History from './screens/History'
import Journey from './screens/Journey'
import Settings from './screens/Settings'
import Start from './screens/Start'
import Work from './screens/Work'
import type { Strings } from './i18n'
import { useSettings } from './settings'
import Panel from './shell/Panel'
import { useAlertText, usePlanLimits } from './shell/Usage'
import Sidebar, { type Page } from './shell/Sidebar'
import { clampWidth } from './dashboard'
import { Splitter } from './shell/Splitter'
import { ACTIONS, comboOf, isMac, keysFor } from './keys'
import { dropTerminal } from './terminals'
import { randomDua, type Dua } from './ui/duas'
import { useHistory } from './nav'
import { useBarsHover } from './ui/bars'
import { listenForGlow } from './ui/motion'
import { listenForPresses } from './ui/sound'
import { WipeLayer, wipe } from './ui/Wipe'
import { ForwardArrow, Icon, Lotus, type IconName } from './ui/icons'

// The 3D library is big, so it loads only when the map is opened.
const SessionMap = lazy(() => import('./screens/SessionMap'))

const VIEWS = ['work', 'journey', 'files', 'history', 'map'] as const satisfies readonly IconName[]
type View = (typeof VIEWS)[number]

/** Picked instead of a chat or a terminal: show what can be started. */
const NEW = 'new'
// The side columns' widths: the least, the most and the usual, in pixels (Go keeps the same limits).
const SIDE = { least: 200, most: 420, usual: 248 }
const PANEL = { least: 232, most: 460, usual: 272 }

/** A window wide enough for the status panel beside the work. */
const wide = window.matchMedia('(min-width: 1181px)')

/** A short message at the top of the window. */
interface Note {
  text: string
  dua?: Dua
  error?: boolean
}

export default function App() {
  const { t, settings, change } = useSettings()
  const [loading, setLoading] = useState(true)
  useEffect(listenForPresses, [])
  useEffect(listenForGlow, [])
  const [hoverBars] = useBarsHover()
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [recent, setRecent] = useState<Recent[]>([])
  const [view, setView] = useState<View>('work')
  const [page, setPage] = useState<Page | null>(null) // settings or about, over the views
  const [viewing, setViewing] = useState(1) // the stage shown in the journey
  const [tools, setTools] = useState<Tool[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [chats, setChats] = useState<Chat[]>([])
  const [picked, setPicked] = useState('')
  const [report, setReport] = useState<Report | null>(null)
  const [today, setToday] = useState<Today | null>(null)
  const [panel, setPanel] = useState(() => wide.matches)
  const [note, setNote] = useState<Note | null>(null)
  const [busy, setBusy] = useState(false)
  // Back and forward over the places the person has been (#199).
  const places = useHistory({ view, page, viewing, picked }, (place) => {
    setView(place.view)
    setPage(place.page)
    setViewing(place.viewing)
    setPicked(place.picked)
  })
  const typedAt = useRef(0)
  // Tell the person, once, when a plan's window nears or reaches its limit.
  const alertText = useAlertText()
  const plans = usePlanLimits(chats.map((c) => `${c.id}:${c.state}`).join(), (alert) =>
    setNote({ text: alertText(alert), error: alert.level === 'full' }),
  )

  // On screen: what was picked, or else the newest chat, or else the newest terminal.
  const terminal = sessions.find((session) => session.id === picked)
  const chat = picked === NEW || terminal ? undefined : (chats.find((c) => c.id === picked) ?? chats[chats.length - 1])
  const session = picked === NEW || chat ? undefined : (terminal ?? sessions[sessions.length - 1])
  // A plain folder has no client journey, so none of its screens.
  const stage = project && !project.plain ? t.stages[project.stage - 1] : undefined
  const views = project?.plain ? VIEWS.filter((id) => id !== 'journey') : VIEWS
  const browser = info?.browser ?? false

  function fail(error: unknown) {
    const text = error instanceof Error ? error.message : String(error)
    setNote({ text, error: true })
    // Kept on this computer, without keys or folders, for About's copy button.
    LogService.Record(text).catch(() => {})
  }

  /** Calls Go and shows the error, if it returns one. */
  async function ask(call: () => Promise<void>) {
    setBusy(true)
    setNote(null)
    try {
      await call()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  /** Shows the project Go returned. Null means the folder picker was closed. */
  function show(next: Project | null) {
    if (!next) return
    setProject(next)
    setViewing(next.stage)
    setView('work')
    setPage(null)
  }

  const loadChats = () => ChatService.Chats().then((list) => setChats(list ?? []), console.error)

  useEffect(() => {
    const stopListening = Events.On('terminal:sessions', (event) => setSessions(event.data ?? []))
    const stopChats = Events.On('chat:changed', loadChats)
    ask(async () => {
      setInfo(await AppService.Info())
      setTools((await TerminalService.Tools()) ?? [])
      setSessions((await TerminalService.Sessions()) ?? [])
      setRecent((await ProjectService.Recent()) ?? [])
      show(await ProjectService.Current())
    })
    StatsService.Today().then(setToday, console.error)
    return () => {
      stopListening()
      stopChats()
    }
  }, [])

  // Each project has its own chats.
  useEffect(() => {
    loadChats()
    setPicked('')
  }, [project?.dir])

  // The panel comes and goes with the room there is for it.
  useEffect(() => {
    const follow = () => setPanel(wide.matches)
    wide.addEventListener('change', follow)
    return () => wide.removeEventListener('change', follow)
  }, [])

  // Where the panel opens over the work, Esc closes it (#230).
  useEffect(() => {
    if (!panel) return
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !wide.matches) setPanel(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [panel])

  // The ring follows the open project. GitHub can take a few seconds.
  useEffect(() => {
    setReport(null)
    if (!project) return
    let wanted = true
    ProjectService.Progress().then(
      (next) => wanted && setReport(next),
      (error) => wanted && fail(error),
    )
    return () => {
      wanted = false
    }
  }, [project?.dir, project?.stage])

  // While the project is open its tasks move on: read them again after each
  // reply and every two minutes, so the dashboard shows tasks as they finish.
  const replies = chats.map((c) => c.tokens).join()
  useEffect(() => {
    if (!project) return
    let wanted = true
    const read = () => ProjectService.Progress().then((next) => wanted && setReport(next), console.error)
    if (replies) read()
    const timer = setInterval(read, 120_000)
    return () => {
      wanted = false
      clearInterval(timer)
    }
  }, [project?.dir, replies])

  // A minute of work counts only while someone is really there.
  useEffect(() => {
    let activeAt = Date.now()
    const moved = () => (activeAt = Date.now())
    const typed = () => (activeAt = typedAt.current = Date.now())
    window.addEventListener('pointermove', moved)
    window.addEventListener('pointerdown', moved)
    window.addEventListener('keydown', typed, true) // the terminal keeps its keys to itself
    const timer = setInterval(() => {
      if (document.hasFocus() && Date.now() - activeAt < 3 * 60_000) StatsService.Beat().then(setToday, console.error)
    }, 60_000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pointermove', moved)
      window.removeEventListener('pointerdown', moved)
      window.removeEventListener('keydown', typed, true)
    }
  }, [])

  // How wide the two side columns are: as dragged right now, or as kept.
  const [dragging, setDragging] = useState<{ sidebar: number; panel: number } | null>(null)
  const widths = dragging ?? {
    sidebar: clampWidth(settings.columns?.sidebar, SIDE.least, SIDE.most, SIDE.usual),
    panel: clampWidth(settings.columns?.panel, PANEL.least, PANEL.most, PANEL.usual),
  }
  const sideWidth = widths.sidebar
  const panelWidth = widths.panel
  const columnStyle = { '--side-w': `${sideWidth}px`, '--panel-w': `${panelWidth}px` } as CSSProperties
  const keepColumns = (columns: { sidebar: number; panel: number }) => {
    setDragging(null)
    change({
      columns: {
        ...settings.columns,
        sidebar: columns.sidebar === SIDE.usual ? 0 : columns.sidebar,
        panel: columns.panel === PANEL.usual ? 0 : columns.panel,
      },
    })
  }
  // The sidebar may sit on the other side, with the project status across from it, or be hidden.
  const swapped = !!settings.columns?.swap
  const sidebarShown = !settings.columns?.hideSidebar
  const showSidebar = (shown: boolean) => change({ columns: { ...settings.columns, hideSidebar: !shown } })
  // The keyboard shortcuts, as the person set them in Settings. In the
  // terminal, Ctrl and a letter stay the terminal's (Ctrl+C, Ctrl+B and the
  // rest), except on a Mac, where shortcuts use Cmd.
  const keys = keysFor(settings.keys)
  const shortcut = useRef<(event: KeyboardEvent) => void>(() => {})
  shortcut.current = (event) => {
    if (event.defaultPrevented || event.repeat || document.querySelector('.key-listening')) return
    const mac = isMac()
    const combo = comboOf(event, mac)
    if (!combo) return
    const inTerminal = event.target instanceof Element && event.target.closest('.xterm')
    if (inTerminal && !mac && /^Mod\+(Shift\+)?[A-Z]$/.test(combo)) return
    const action = ACTIONS.find((a) => keys[a] === combo)
    if (!action) return
    if (action === 'newSession' && !project) return
    if ((VIEWS as readonly string[]).includes(action) && (!project || !(views as readonly string[]).includes(action))) return
    event.preventDefault()
    if (action === 'newSession') openSession(NEW)
    else if (action === 'settings') setPage(page === 'settings' ? null : 'settings')
    else if (action === 'panel') setPanel((open) => !open)
    else {
      setView(action as View)
      setPage(null)
    }
  }
  useEffect(() => {
    const listen = (event: KeyboardEvent) => shortcut.current(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  // "Often" also cheers every 25 minutes of work, never in the middle of typing.
  useEffect(() => {
    if (settings.encouragement !== 'often' || !today?.minutes || today.minutes % 25) return
    if (Date.now() - typedAt.current < 20_000) return
    setNote({ text: t.encourageTime(today.minutes), dua: settings.palestine ? randomDua() : undefined })
  }, [today?.minutes])

  const approve = (n: number) =>
    ask(async () => {
      const next = await ProjectService.Approve(n)
      if (!next) return
      wipe(() => {
        setProject(next)
        setViewing(next.stage)
      })
      const count = await StatsService.Today()
      setToday(count)
      let text = t.journey.approved(t.stages[n - 1].name)
      if (settings.encouragement !== 'off') text += ` ${t.encourage(count.minutes, count.done, count.done)}`
      setNote({ text, dua: settings.palestine ? randomDua() : undefined })
    })

  const leave = () =>
    ask(async () => {
      await ProjectService.Close()
      setProject(null)
      setPage(null)
      setRecent((await ProjectService.Recent()) ?? [])
    })

  const openSession = (id: string) => {
    setPicked(id)
    setView('work')
    setPage(null)
  }
  const startSession = (tool: string) => ask(async () => openSession((await TerminalService.Start(tool, 100, 30)).id))
  const stopSession = (id: string) =>
    ask(async () => {
      await TerminalService.Stop(id)
      dropTerminal(id)
      setPicked('')
    })
  /** Starts a chat and shows it. */
  const newChat = async (ai: string) => {
    const next = await ChatService.Start(ai, '')
    setChats((list) => (list.some((c) => c.id === next.id) ? list : [...list, next]))
    openSession(next.id)
  }
  const startChat = (ai: string) => ask(() => newChat(ai))
  /** Another AI carries on a chat's work: its note waits in the new chat's box for the person to send. */
  const chatMoved = (move: ChatMove) => {
    const next = move.chat
    setDraft(next.id, { text: move.note })
    setChats((list) => (list.some((c) => c.id === next.id) ? list : [...list, next]))
    openSession(next.id)
  }
  /** Starts a chat on one of this computer's tasks, with the first AI that is ready. */
  const startTask = (number: number) =>
    ask(async () => {
      const ready = ((await AIService.Connections()) ?? []).find((c) => c.status === 'ready')
      const next = await ChatService.StartTask(ready?.id ?? 'claude', '', number)
      setChats((list) => (list.some((c) => c.id === next.id) ? list : [...list, next]))
      openSession(next.id)
    })
  const closeChat = (id: string) =>
    ask(async () => {
      await ChatService.Close(id)
      dropChat(id)
      setPicked('')
    })
  const chatAgain = (old: Chat) =>
    ask(async () => {
      await ChatService.Close(old.id)
      dropChat(old.id)
      await newChat(old.ai)
    })
  const chatTerminal = (id: string) =>
    ask(async () => {
      const next = await ChatService.OpenTerminal(id)
      setSessions((list) => (list.some((s) => s.id === next.id) ? list : [...list, next]))
      openSession(next.id)
    })
  const openStage = (n: number) => {
    const open = () => {
      setViewing(n)
      setView('journey')
      setPage(null)
    }
    // The cover is for going to another stage, not for pressing the one already open.
    if (view === 'journey' && !page && viewing === n) open()
    else wipe(open)
  }

  const pageContent = page === 'settings' ? <Settings onError={fail} /> : page === 'about' ? <About info={info} /> : null

  return (
    <>
      {loading && <Loading onDone={() => setLoading(false)} />}
      <WipeLayer />

      {!project ? (
        pageContent ? (
          <div className="solo">
            <header className="start-bar">
              <button className="ghost" onClick={() => setPage(null)}>
                <span className="backward">
                  <ForwardArrow />
                </span>
                {t.common.back}
              </button>
            </header>
            {pageContent}
          </div>
        ) : (
          <Start
            recent={recent}
            busy={busy}
            browser={browser}
            onCreate={(name, parent) =>
              ask(async () => show(browser ? await ProjectService.CreateIn(parent, name) : await ProjectService.Create(name)))
            }
            onOpen={(path) => ask(async () => show(browser ? await ProjectService.OpenPath(path) : await ProjectService.Open()))}
            onOpenRecent={(dir) => ask(async () => show(await ProjectService.OpenRecent(dir)))}
            onJoin={(link, parent) =>
              ask(async () => show(browser ? await TeamService.JoinIn(link, parent) : await TeamService.Join(link)))
            }
            onPage={setPage}
          />
        )
      ) : (
        <div
          className={`shell ${panel ? 'with-panel' : ''} ${swapped ? 'swapped' : ''} ${sidebarShown ? '' : 'no-sidebar'} ${hoverBars ? 'bars-hover' : ''} ${dragging ? 'resizing' : ''}`}
          style={columnStyle}
        >
          {sidebarShown && (
            <Splitter
              side={swapped ? 'right' : 'left'}
              width={sideWidth}
              least={SIDE.least}
              most={SIDE.most}
              usual={SIDE.usual}
              label={t.layout.sidebarEdge}
              onDrag={(sidebar) => setDragging({ ...widths, sidebar })}
              onKeep={(sidebar) => keepColumns({ ...widths, sidebar })}
            />
          )}
          {panel && (
            <Splitter
              side={swapped ? 'left' : 'right'}
              width={panelWidth}
              least={PANEL.least}
              most={PANEL.most}
              usual={PANEL.usual}
              label={t.layout.panelEdge}
              onDrag={(panel) => setDragging({ ...widths, panel })}
              onKeep={(panel) => keepColumns({ ...widths, panel })}
            />
          )}
          {sidebarShown && (
            <Sidebar
              project={project}
              chats={chats}
              sessions={sessions}
              active={view === 'work' && !page ? (chat?.id ?? session?.id) : undefined}
              page={page}
              busy={busy}
              onNewSession={() => openSession(NEW)}
              onSession={openSession}
              onStage={openStage}
              onPage={setPage}
              onLeave={leave}
            />
          )}

          <main className="main">
            <header className="topbar">
              <button
                className="icon-button side-toggle"
                aria-pressed={sidebarShown}
                aria-label={t.layout.sidebar}
                title={t.layout.sidebar}
                onClick={() => showSidebar(!sidebarShown)}
              >
                <Icon name="sidebar" />
              </button>
              <div className="step-buttons" role="group" aria-label={t.nav.steps}>
                <button className="icon-button nav-step" aria-label={t.nav.back} title={t.nav.back} disabled={!places.canBack} onClick={places.back}>
                  <Icon name="back" size={17} />
                </button>
                <button className="icon-button nav-step next" aria-label={t.nav.forward} title={t.nav.forward} disabled={!places.canForward} onClick={places.forward}>
                  <Icon name="back" size={17} />
                </button>
              </div>
              <nav className="tabs" aria-label={t.nav.sections}>
                {views.map((id) => (
                  <button
                    key={id}
                    aria-current={!page && view === id ? 'page' : undefined}
                    aria-label={t.nav[id]}
                    onClick={() => {
                      setView(id)
                      setPage(null)
                    }}
                  >
                    <Icon name={id} size={16} />
                    <span>{t.nav[id]}</span>
                  </button>
                ))}
              </nav>
              <button className="icon-button panel-toggle" aria-pressed={panel} aria-label={t.nav.panel} title={t.nav.panel} onClick={() => setPanel(!panel)}>
                <Icon name="panel" />
              </button>
            </header>

            {pageContent ??
              (view === 'work' ? (
                <Work
                  tools={tools}
                  chat={chat}
                  session={session}
                  busy={busy}
                  stage={stage}
                  onChat={startChat}
                  onTerminal={startSession}
                  onStopTerminal={stopSession}
                  sessions={sessions}
                  onOpenSession={openSession}
                  onCloseChat={closeChat}
                  onChatTerminal={chatTerminal}
                  onChatAgain={chatAgain}
                  onChatMoved={chatMoved}
                  onSettings={() => setPage('settings')}
                  onOpenStage={() => openStage(project.stage)}
                  onError={fail}
                />
              ) : view === 'journey' ? (
                <Journey
                  project={project}
                  viewing={viewing}
                  busy={busy}
                  onPick={setViewing}
                  onApprove={approve}
                  terminals={sessions}
                  chats={chats}
                  onOpen={openSession}
                  run={ask}
                  onProject={setProject}
                  onError={fail}
                  onShowFolder={() => ask(async () => await ProjectService.ShowFolder())}
                  onObsidian={() =>
                    ask(async () => {
                      await ProjectService.OpenInObsidian()
                      setNote({ text: t.journey.obsidianHint })
                    })
                  }
                />
              ) : view === 'files' ? (
                <Files key={project.dir} onError={fail} />
              ) : view === 'history' ? (
                <History key={project.dir} onError={fail} />
              ) : (
                <Suspense fallback={<div className="map" />}>
                  <SessionMap sessions={sessions} chats={chats} current={chat?.id ?? session?.id ?? ''} onOpen={openSession} />
                </Suspense>
              ))}
          </main>

          {panel && (
            <Panel
              project={project.dir}
              report={report}
              today={today}
              chats={chats}
              chat={chat}
              next={!page && view !== 'work' && view !== 'journey' ? stage : undefined}
              onOpenStage={() => openStage(project.stage)}
              onTask={startTask}
              plans={plans}
              onError={fail}
              onClose={() => setPanel(false)}
            />
          )}
        </div>
      )}

      {note && !loading && <Toast note={note} t={t} onClose={() => setNote(null)} />}
      {!loading && <UpdateNotice />}
    </>
  )
}

// Good news leaves by itself; an error stays until it is closed, and can be copied (#260).
function Toast({ note, t, onClose }: { note: Note; t: Strings; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    setCopied(false)
    if (note.error) return
    const timer = setTimeout(onClose, 8000)
    return () => clearTimeout(timer)
  }, [note])
  if (note.error) {
    return (
      <div className="toast error" role="alert">
        <p dir="auto">{note.text}</p>
        <div className="toast-actions">
          <button className="toast-button" onClick={() => void Clipboard.SetText(note.text).then(() => setCopied(true))}>
            {copied ? t.common.copied : t.common.copy}
          </button>
          <button className="toast-button" aria-label={t.common.close} title={t.common.close} onClick={onClose}>
            ✕
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="toast" role="status" onClick={onClose}>
      {!note.error && <Lotus />}
      <div>
        <p dir="auto">{note.text}</p>
        {note.dua && (
          <p className="dua-text" lang="ar" dir="rtl">
            {note.dua.ar}
          </p>
        )}
      </div>
    </div>
  )
}
