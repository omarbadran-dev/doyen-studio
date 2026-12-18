// Starting something: a chat with an AI on Studio's own screen, or the AI's
// program in a terminal, as it is.
import { useEffect, useState } from 'react'
import { AIService, type Connection, type Tool } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Strings } from '../i18n'
import { useSettings } from '../settings'
import { Eye } from '../ui/Brand'
import { Icon } from '../ui/icons'

/** How Studio reaches an AI, in a few words. */
function way(ai: Connection, t: Strings): string {
  if (ai.status === 'no-key') return t.newSession.needsKey
  if (ai.kind === 'claude') return t.newSession.apiKey
  if (ai.kind === 'codex') return t.newSession.chatgpt
  if (ai.kind === 'acp') return t.newSession.account
  return ai.local ? t.newSession.local : t.newSession.chatOnly
}

export default function NewSession(props: {
  tools: Tool[]
  busy: boolean
  onChat: (ai: string) => void
  onTerminal: (tool: string) => void
  onSettings: () => void
}) {
  const { t, lang } = useSettings()
  const [ais, setAIs] = useState<Connection[] | null>(null)

  useEffect(() => {
    let wanted = true
    AIService.Connections().then((list) => wanted && setAIs(list ?? []), console.error)
    return () => {
      wanted = false
    }
  }, [])

  const usable = (ais ?? []).filter((ai) => ai.status === 'ready' || ai.status === 'no-key')
  const rest = (ais ?? []).filter((ai) => !usable.includes(ai))

  return (
    <section className="empty-work arrive" aria-label={t.newSession.title}>
      <div className="lattice-fade center" aria-hidden="true">
        <div className="lattice" />
      </div>
      <Eye size={66} mood={ais ? 'alive' : 'connecting'} />
      <h1>{t.newSession.title}</h1>
      <p className="lead">{t.newSession.hint}</p>

      <h2>
        <Icon name="work" size={15} />
        {t.newSession.chat}
      </h2>
      {!ais && <p className="muted small">{t.newSession.looking}</p>}
      <div className="tool-grid">
        {usable.map((ai) => (
          <button
            key={ai.id}
            className={`tool-card ${ai.status}`}
            disabled={props.busy}
            onClick={() => (ai.status === 'ready' ? props.onChat(ai.id) : props.onSettings())}
          >
            <bdi>{ai.name}</bdi>
            <small>{way(ai, t)}</small>
          </button>
        ))}
      </div>
      {rest.length > 0 && (
        <p className="muted small">
          {t.newSession.notSetUp(rest.map((ai) => ai.name).join(lang === 'ar' ? '، ' : ', '))}{' '}
          <button className="link" onClick={props.onSettings}>
            {t.newSession.setUp}
          </button>
        </p>
      )}

      <h2>
        <Icon name="terminal" size={15} />
        {t.newSession.terminal}
      </h2>
      <div className="chips">
        {/* A tool that isn't installed stays in the list, greyed, so the person knows it exists (#260). */}
        {props.tools.map((tool) => (
          <button
            key={tool.id}
            className="chip"
            disabled={props.busy || !tool.found}
            title={tool.found ? undefined : t.newSession.notInstalled}
            onClick={() => props.onTerminal(tool.id)}
          >
            <bdi>{tool.name}</bdi>
          </button>
        ))}
      </div>
      {props.tools.some((tool) => !tool.found) && (
        <p className="muted small">
          {t.newSession.installHint(
            props.tools
              .filter((tool) => !tool.found)
              .map((tool) => tool.name)
              .join(lang === 'ar' ? '، ' : ', '),
          )}
        </p>
      )}
    </section>
  )
}
