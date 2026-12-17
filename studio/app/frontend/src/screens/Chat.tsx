// A chat: the thread of everything that happened, top to bottom, and the box to
// write in. Every step the AI takes is on the thread, so nothing is hidden.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AIService, ChatService, type Chat, type ChatMove, type Connection } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Act } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/agent'
import type { Plan, Report } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/checks'
import { draftOf, setDraft, useChat, type Item } from '../chats'
import { useSettings } from '../settings'
import { numberLocale } from '../i18n'
import { Eye, type Mood } from '../ui/Brand'
import { Icon, type IconName } from '../ui/icons'
import Composer from './Composer'
import Markdown from './Markdown'

/** The words for a key Go sent, or the key itself when there are none. */
const word = (table: Record<string, string>, key: string) => table[key] ?? key

export default function ChatView(props: {
  chat: Chat
  onClose: () => void
  /** Opens the AI's own program in a terminal, on this conversation. */
  onTerminal: () => void
  /** Closes this chat and starts another with the same AI. */
  onAgain: () => void
  /** Another AI carries on this chat's work (#199). */
  onMoved: (move: ChatMove) => void
  onError: (error: unknown) => void
}) {
  const { t, lang } = useSettings()
  const { chat, onError } = props
  const items = useChat(chat.id)
  const [plan, setPlan] = useState<Plan | null>(null)
  const thread = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)

  useEffect(() => {
    atEnd.current = true
    setPlan(null)
  }, [chat.id])

  // Stay with the newest, unless the person scrolled up to read.
  useLayoutEffect(() => {
    const box = thread.current!
    if (atEnd.current) box.scrollTop = box.scrollHeight
  }, [chat.id, items, plan, chat.state, chat.checking])

  const answers = useMemo(() => {
    const found = new Map<string, string>()
    for (const { event } of items) if (event.kind === 'answer') found.set(event.id ?? '', event.text ?? '')
    return found
  }, [items])

  const reply = useStable((question: string, choice: string) => {
    ChatService.Reply(chat.id, question, choice).catch(onError)
  })
  // The problems go into the box, not to the AI: sending them is the person's step.
  const fix = useStable((report: Report) => {
    const failed = (report.steps ?? [])
      .filter((step) => step.result === 'failed')
      .map((step) => `\`${step.command}\`\n\`\`\`\n${step.output.trim()}\n\`\`\``)
    const typed = draftOf(chat.id).text
    setDraft(chat.id, { text: [typed, t.chat.fixThese, ...failed].filter(Boolean).join('\n\n') })
  })

  const busy = chat.state === 'working' || chat.state === 'waiting'
  const connected = chat.state === 'ready' || busy
  const mood: Mood = chat.state === 'connecting' ? 'connecting' : busy || chat.checking ? 'loading' : 'alive'
  const models = chat.models ?? []

  return (
    <section className="chat arrive">
      <header className="chat-bar">
        <Eye size={28} mood={mood} />
        <div className="chat-who">
          <p>
            <bdi>{chat.name}</bdi>
            {chat.title && (
              <bdi className="chat-title" title={chat.title}>
                {chat.title}
              </bdi>
            )}
          </p>
          <p className={`chat-state ${chat.state}`} aria-live="polite">
            <bdi>{chat.checking ? t.chat.checking : word(t.chat.states, chat.state)}</bdi>
            {chat.branch && (
              <span className="chat-branch" title={t.chat.ownBranch(chat.folder ?? '')}>
                {' · '}
                <bdi dir="ltr">{chat.branch}</bdi>
              </span>
            )}
          </p>
        </div>
        {chat.tokens > 0 && <span className="muted small chat-tokens">{t.chat.tokens(chat.tokens.toLocaleString(numberLocale(lang)))}</span>}
        <button
          className="ghost"
          disabled={busy || chat.checking}
          title={t.chat.check}
          onClick={() => ChatService.CheckPlan(chat.id).then(setPlan, onError)}
        >
          <Icon name="check" size={16} />
          <span>{t.chat.check}</span>
        </button>
        {chat.autoCheck && (
          <span className="chat-auto-check">
            {t.chat.checkingEachPart}
            <button className="link" onClick={() => ChatService.CheckEachPart(chat.id, false).catch(onError)}>
              {t.chat.stopCheckingEachPart}
            </button>
          </span>
        )}
        {!chat.chatOnly && (
          <button className="ghost" disabled={!connected && !chat.needSignIn} title={t.chat.showTerminal} onClick={props.onTerminal}>
            <Icon name="terminal" size={16} />
            <span>{t.chat.showTerminal}</span>
          </button>
        )}
        {!chat.chatOnly && <MoveMenu chat={chat} disabled={busy} onMoved={props.onMoved} onError={onError} />}
        <button className="icon-button" aria-label={t.chat.close} title={t.chat.close} onClick={props.onClose}>
          <Icon name="close" size={16} />
        </button>
      </header>

      <div
        className="thread"
        ref={thread}
        onScroll={() => {
          const box = thread.current!
          atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40
        }}
      >
        {items.length === 0 && chat.state !== 'failed' && (
          <div className="thread-empty">
            <Eye size={62} mood={chat.state === 'connecting' ? 'connecting' : 'alive'} />
            <p className="lead">
              {chat.state === 'connecting' ? t.chat.connecting(chat.name) : chat.chatOnly ? t.chat.chatOnlyHint : t.chat.emptyHint}
            </p>
          </div>
        )}
        {chat.state === 'failed' && <Failed chat={chat} onTerminal={props.onTerminal} onAgain={props.onAgain} onError={onError} />}

        {(items.length > 0 || busy) && (
          <ol className="steps">
            {items.map((item) => (
              <Step
                key={item.key}
                item={item}
                answer={item.event.kind === 'question' ? answers.get(item.event.id ?? '') : undefined}
                open={item.event.kind === 'question' && chat.state === 'waiting'}
                model={item.switch ? (models.find((m) => m.id === item.switch!.to)?.label ?? item.switch.to) : ''}
                onReply={reply}
                onFix={fix}
              />
            ))}
            {chat.state === 'working' && (
              <li className="step now" aria-hidden="true">
                <span className="typing">
                  <i />
                  <i />
                  <i />
                </span>
              </li>
            )}
          </ol>
        )}

        {plan && (
          <CheckAsk
            plan={plan}
            auto={chat.autoCheck}
            onCancel={() => setPlan(null)}
            onRun={(each) => {
              setPlan(null)
              atEnd.current = true
              const agree = each ? ChatService.CheckEachPart(chat.id, true) : Promise.resolve()
              agree.then(() => ChatService.Check(chat.id)).catch(onError)
            }}
          />
        )}
      </div>

      {chat.state === 'closed' ? (
        <div className="chat-over">
          <button className="primary" onClick={props.onAgain}>
            {t.chat.again}
          </button>
        </div>
      ) : (
        <Composer chat={chat} onError={onError} />
      )}
    </section>
  )
}

/** A function whose identity never changes, so the steps are not drawn again for it. */
function useStable<A extends unknown[]>(run: (...args: A) => void) {
  const latest = useRef(run)
  latest.current = run
  return useRef((...args: A) => latest.current(...args)).current
}

/** One step of the thread. */
const Step = memo(function Step(props: {
  item: Item
  /** How a question was answered, once it was. */
  answer: string | undefined
  /** The question can still be answered. */
  open: boolean
  /** The model a switch moved to, by name. */
  model: string
  onReply: (question: string, choice: string) => void
  onFix: (report: Report) => void
}) {
  const { t } = useSettings()
  const { item, answer } = props
  const { event } = item
  switch (event.kind) {
    case 'you':
      return (
        <li className="step you">
          <div className="you-box">
            {event.text && <p dir="auto">{event.text}</p>}
            {!!item.files?.length && (
              <p className="sent-files">
                {item.files.map((file) => (
                  <span key={file} className="path">
                    {file}
                  </span>
                ))}
              </p>
            )}
          </div>
        </li>
      )
    case 'text':
      return (
        <li className="step reply">
          <Markdown text={event.text ?? ''} />
        </li>
      )
    case 'thought':
      return (
        <li className="step quiet">
          <details>
            <summary>{t.chat.thinking}</summary>
            <p className="thought" dir="auto">
              {event.text}
            </p>
          </details>
        </li>
      )
    case 'action':
      return event.act ? (
        <li className={`step action ${event.act.status ?? ''}`}>
          <ActLine act={event.act} />
        </li>
      ) : null
    case 'question': {
      // Once answered it takes one line; what was asked is still a click away.
      if (answer)
        return (
          <li className="step quiet">
            <details>
              <summary>{word(t.chat.answered, answer)}</summary>
              {event.act && <ActLine act={event.act} />}
            </details>
          </li>
        )
      const waiting = props.open
      return (
        <li className={`step question ${waiting ? 'waiting' : ''}`}>
          <p className="question-title">{t.chat.asks}</p>
          {event.act && <ActLine act={event.act} opened={waiting} />}
          {waiting && (
            <div className="answers">
              <button className="primary" onClick={() => props.onReply(event.id ?? '', 'yes')}>
                {t.chat.yes}
              </button>
              {event.always && (
                <button className="secondary" onClick={() => props.onReply(event.id ?? '', 'always')}>
                  {t.chat.always}
                </button>
              )}
              <button className="secondary" onClick={() => props.onReply(event.id ?? '', 'no')}>
                {t.chat.no}
              </button>
            </div>
          )}
        </li>
      )
    }
    case 'switch':
      return item.switch ? (
        <li className="step switched">
          <Icon name="swap" size={15} />
          <span>{item.switch.why === 'you' ? t.chat.youSwitched(props.model) : t.chat.switched(props.model)}</span>
          {item.switch.why !== 'you' && <span className="muted small">{word(t.chat.why, item.switch.why)}</span>}
        </li>
      ) : null
    case 'check':
      return item.check ? (
        <li className={`step checked ${item.check.result}`}>
          <CheckResult report={item.check} onFix={props.onFix} />
        </li>
      ) : null
    case 'notice':
      return (
        <li className="step quiet">
          <p className="muted" dir="auto">
            {event.text}
          </p>
        </li>
      )
    case 'problem':
      return (
        <li className="step problem">
          <p dir="auto" role="alert">
            {event.text}
          </p>
        </li>
      )
    case 'done':
      return event.text === 'stopped' ? (
        <li className="step quiet">
          <p className="muted">{t.chat.paused}</p>
        </li>
      ) : null
    case 'ended':
      return (
        <li className="step quiet">
          <p className="muted">{t.chat.ended}</p>
        </li>
      )
    default:
      return null // tokens and answers show elsewhere
  }
})

const actIcons: Record<string, IconName> = { read: 'read', edit: 'edit', run: 'terminal', search: 'search', web: 'globe' }

/** What the AI did or wants to do, with the details folded under it. */
function ActLine({ act, opened }: { act: Act; opened?: boolean }) {
  const { t } = useSettings()
  const line = (
    <>
      <Icon name={actIcons[act.kind] ?? 'dots'} size={15} />
      <span className="act-verb">{word(t.chat.acts, act.kind)}</span>
      <code dir="ltr">{act.title}</code>
      {act.status === 'done' ? (
        <Icon name="check" size={14} className="act-ok" />
      ) : (
        act.status && <small>{word(t.chat.actStates, act.status)}</small>
      )}
    </>
  )
  if (!act.detail) return <div className="act-line">{line}</div>
  return (
    <details className="act-more" open={opened}>
      <summary className="act-line">{line}</summary>
      <pre className="output" dir="ltr">
        {act.kind === 'edit' ? <Changes text={act.detail} /> : act.detail}
      </pre>
    </details>
  )
}

/** A change to a file: the lines taken out and the lines put in. */
function Changes({ text }: { text: string }) {
  return text.split('\n').map((line, i) => (
    <span key={i} className={line.startsWith('+') ? 'added' : line.startsWith('-') ? 'removed' : undefined}>
      {line + '\n'}
    </span>
  ))
}

/** What a check will run, to look at before saying yes. */
function CheckAsk({ plan, auto, onRun, onCancel }: { plan: Plan; auto: boolean; onRun: (each: boolean) => void; onCancel: () => void }) {
  const { t } = useSettings()
  const steps = plan.steps ?? []
  return (
    <div className="check-ask arrive" role="dialog" aria-label={t.chat.check}>
      {steps.length === 0 ? (
        <p>{t.chat.checkNothing}</p>
      ) : (
        <>
          <p>
            {t.chat.checkWill}
            {plan.folder && <span className="muted small"> {t.chat.checkIn(plan.folder)}</span>}
          </p>
          <ul>
            {steps.map((step) => (
              <li key={step.command}>
                <code dir="ltr">{step.command}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="answers">
        {steps.length > 0 && (
          <button className="primary" autoFocus onClick={() => onRun(false)}>
            {t.chat.checkRun}
          </button>
        )}
        {steps.length > 0 && !auto && (
          <button className="secondary" onClick={() => onRun(true)}>
            {t.chat.checkEachPart}
          </button>
        )}
        <button className="ghost" onClick={onCancel}>
          {t.common.close}
        </button>
      </div>
    </div>
  )
}

function CheckResult({ report, onFix }: { report: Report; onFix: (report: Report) => void }) {
  const { t } = useSettings()
  const title =
    report.result === 'passed' ? t.chat.checkPassed : report.result === 'failed' ? t.chat.checkFailed : t.chat.checkUnmeasured
  return (
    <>
      <p className="check-title">
        <Icon name={report.result === 'passed' ? 'check' : 'alert'} size={16} />
        {title}
      </p>
      <ul>
        {(report.steps ?? []).map((step) => (
          <li key={step.command}>
            <details>
              <summary>
                <span className={`mark ${step.result}`} />
                <code dir="ltr">{step.command}</code>
              </summary>
              <pre className="output" dir="ltr">
                {step.output}
              </pre>
            </details>
          </li>
        ))}
      </ul>
      {report.result === 'failed' && (
        <button className="secondary" onClick={() => onFix(report)}>
          {t.chat.fix}
        </button>
      )}
    </>
  )
}

/** The AI could not start: why, and what to do about it. */
function Failed({ chat, onTerminal, onAgain, onError }: { chat: Chat; onTerminal: () => void; onAgain: () => void; onError: (e: unknown) => void }) {
  const { t } = useSettings()
  const [signing, setSigning] = useState(false)
  return (
    <div className="chat-failed">
      <p dir="auto" role="alert">
        {chat.problem}
      </p>
      <div className="answers">
        {chat.needSignIn && chat.ai === 'codex' && (
          <button
            className="primary"
            disabled={signing}
            onClick={() => {
              setSigning(true)
              AIService.SignInCodex()
                .then(onAgain, onError)
                .finally(() => setSigning(false))
            }}
          >
            {signing ? t.chat.signingIn : t.chat.signIn}
          </button>
        )}
        {chat.needSignIn && chat.ai !== 'codex' && !chat.chatOnly && (
          <button className="primary" onClick={onTerminal}>
            {t.chat.signInTerminal}
          </button>
        )}
        <button className="secondary" onClick={onAgain}>
          {t.chat.retry}
        </button>
      </div>
    </div>
  )
}

/** Carry on with another AI: a new chat in the same folder, with a note of the work so far in its box. */
function MoveMenu({ chat, disabled, onMoved, onError }: { chat: Chat; disabled: boolean; onMoved: (move: ChatMove) => void; onError: (e: unknown) => void }) {
  const { t } = useSettings()
  const [ais, setAIs] = useState<Connection[] | null>(null)
  const [moving, setMoving] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ais) return
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setAIs(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [ais])

  const open = () =>
    ais ? setAIs(null) : AIService.Connections().then((list) => setAIs((list ?? []).filter((ai) => ai.status === 'ready' && ai.kind !== 'model')), onError)
  const move = (ai: string) => {
    setMoving(true)
    ChatService.MoveTo(chat.id, ai)
      .then((result) => {
        setAIs(null)
        onMoved(result)
      }, onError)
      .finally(() => setMoving(false))
  }

  return (
    <div className="move-anchor" ref={box}>
      <button className="ghost" disabled={disabled || moving} title={t.chat.moveHint} aria-expanded={!!ais} onClick={open}>
        <Icon name="team" size={16} />
        <span>{t.chat.move}</span>
      </button>
      {ais && (
        <div className="move-list" role="menu">
          <p className="muted small">{t.chat.moveHint}</p>
          {ais.length === 0 && <p className="small">{t.chat.moveNone}</p>}
          {ais.map((ai) => (
            <button key={ai.id} role="menuitem" disabled={moving} onClick={() => move(ai.id)}>
              <bdi>{ai.name}</bdi>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
