// The work screen: the next thing to do on top, then the chat, the terminal, or
// the choice of what to start.
import { useEffect, useRef } from 'react'
import type { Chat, ChatMove, Session, Tool } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Stage } from '../i18n'
import { useSettings } from '../settings'
import { showTerminal } from '../terminals'
import { ForwardArrow, Icon } from '../ui/icons'
import TwoStep from '../ui/TwoStep'
import ChatView from './Chat'
import NewSession from './NewSession'

export default function Work(props: {
  tools: Tool[]
  chat: Chat | undefined
  session: Session | undefined
  /** Every terminal session, so the ones of the same AI show as tabs. */
  sessions: Session[]
  busy: boolean
  stage: Stage | undefined
  onChat: (ai: string) => void
  onTerminal: (tool: string) => void
  onStopTerminal: (id: string) => void
  onOpenSession: (id: string) => void
  onCloseChat: (id: string) => void
  onChatTerminal: (id: string) => void
  onChatAgain: (chat: Chat) => void
  onChatMoved: (move: ChatMove) => void
  onSettings: () => void
  onOpenStage: () => void
  onError: (error: unknown) => void
}) {
  const { t } = useSettings()
  const { chat, session, stage } = props
  return (
    <div className="work view">
      {stage && (
        <div className="next-bar arrive">
          <div>
            <p className="muted small">{t.work.next}</p>
            <p className="next-title">{stage.next}</p>
          </div>
          <button className="secondary" onClick={props.onOpenStage}>
            {t.work.openStage}
            <ForwardArrow />
          </button>
        </div>
      )}

      {chat ? (
        <ChatView
          key={chat.id}
          chat={chat}
          onClose={() => props.onCloseChat(chat.id)}
          onTerminal={() => props.onChatTerminal(chat.id)}
          onAgain={() => props.onChatAgain(chat)}
          onMoved={props.onChatMoved}
          onError={props.onError}
        />
      ) : session ? (
        <section className="session arrive">
          <div className="session-bar">
            <div className="term-tabs grow" role="tablist" aria-label={session.name}>
              {props.sessions
                .filter((other) => other.tool === session.tool)
                .map((other) => (
                  <button
                    key={other.id}
                    role="tab"
                    aria-selected={other.id === session.id}
                    className="term-tab"
                    onClick={() => props.onOpenSession(other.id)}
                  >
                    <span className={`dot ${other.running ? 'on' : ''}`} />
                    <bdi>{other.name}</bdi>
                  </button>
                ))}
              <button
                className="term-tab add"
                title={t.work.anotherTab}
                aria-label={t.work.anotherTab}
                disabled={props.busy}
                onClick={() => props.onTerminal(session.tool)}
              >
                +
              </button>
            </div>
            <span className="muted small">{session.running ? t.rail.running : t.rail.ended}</span>
            <TwoStep
              className="ghost"
              ask={session.running}
              label={
                <>
                  <Icon name="stop" size={15} />
                  {t.work.stop}
                </>
              }
              sure={
                <>
                  <Icon name="stop" size={15} />
                  {t.work.stopSure}
                </>
              }
              onConfirm={() => props.onStopTerminal(session.id)}
            />
          </div>
          <TerminalView key={session.id} id={session.id} />
        </section>
      ) : (
        <NewSession
          tools={props.tools}
          busy={props.busy}
          onChat={props.onChat}
          onTerminal={props.onTerminal}
          onSettings={props.onSettings}
        />
      )}
    </div>
  )
}

function TerminalView({ id }: { id: string }) {
  const place = useRef<HTMLDivElement>(null)
  useEffect(() => showTerminal(id, place.current!), [id])
  // Not called "terminal": xterm.js gives its own element that class.
  return <div className="terminal-area" dir="ltr" ref={place} />
}
