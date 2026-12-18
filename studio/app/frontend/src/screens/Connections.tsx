// Every AI Studio can use, and how to connect it.
import { useEffect, useState, type FormEvent } from 'react'
import { AIService, type Connection } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { Browser } from '@wailsio/runtime'
import { useSettings } from '../settings'
import { ForwardArrow } from '../ui/icons'
import { ServiceMark } from '../ui/ServiceMark'
import TwoStep from '../ui/TwoStep'

type OnError = (error: unknown) => void

export default function Connections({ onError }: { onError: OnError }) {
  const { t } = useSettings()
  const [list, setList] = useState<Connection[] | null>(null)
  const [keyFrom, setKeyFrom] = useState('')
  // Blocks first, then one AI's page (#199).
  const [open, setOpen] = useState<string | null>(null)

  const load = () =>
    Promise.all([AIService.Connections(), AIService.ClaudeKey()]).then(([connections, from]) => {
      setList(connections ?? [])
      setKeyFrom(from)
    }, onError)

  useEffect(() => {
    load()
  }, [])

  return (
    <section className="group" aria-labelledby="connections">
      {/* The settings page above already says it; the heading stays for screen readers. */}
      <h2 id="connections" className="sr-only">
        {t.connections.title}
      </h2>
      {!list ? (
        <p className="muted small">{t.newSession.looking}</p>
      ) : (
        <>
          {open ? (
            <>
              <button type="button" className="ghost settings-back" onClick={() => setOpen(null)}>
                <span className="backward">
                  <ForwardArrow />
                </span>
                {t.connections.title}
              </button>
              {list
                .filter((ai) => ai.id === open)
                .map((ai) => (
              <div key={ai.id} className="card">
                <div className="card-head">
                  <ServiceMark name={ai.name} />
                  <h3>
                    <bdi>{ai.name}</bdi>
                  </h3>
                  <span className={`badge ${ai.status}`}>{(t.connections.status as Record<string, string>)[ai.status]}</span>
                  {ai.added && (
                    <TwoStep className="link small" label={t.connections.remove} sure={t.connections.sure} onConfirm={() => AIService.RemoveAddress(ai.id).then(load, onError)} />
                  )}
                </div>
                {(t.connections.about[ai.id] || ai.paid) && (
                  <div className="service-profile">
                    {t.connections.about[ai.id] && <p>{t.connections.about[ai.id]}</p>}
                    {ai.paid && <p className="muted small">{t.connections.paid[ai.paid]}</p>}
                    <div className="row-form">
                      {ai.status === 'not-installed' && ai.site && (
                        <button className="secondary" onClick={() => Browser.OpenURL(ai.site)}>
                          {t.connections.getIt} ↗
                        </button>
                      )}
                      {ai.pricing && (
                        <button className="link small" onClick={() => Browser.OpenURL(ai.pricing)}>
                          {t.connections.prices} ↗
                        </button>
                      )}
                      {ai.site && ai.status !== 'not-installed' && (
                        <button className="link small" onClick={() => Browser.OpenURL(ai.site)}>
                          {t.connections.site} ↗
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {ai.kind === 'claude' && <ClaudeKey from={keyFrom} onChange={load} onError={onError} />}
                {ai.kind === 'codex' && ai.status === 'ready' && <CodexSignIn onError={onError} />}
                {ai.kind === 'acp' && ai.status === 'ready' && <p className="muted small">{t.connections.acpHint}</p>}
                {ai.kind === 'model' && ai.status === 'offline' && !ai.added && <p className="muted small">{t.connections.localHint}</p>}
                {ai.kind === 'model' && ai.status === 'no-model' && <p className="muted small">{t.connections.noModelHint(ai.name)}</p>}
                {ai.added && ai.url && (
                  <p>
                    <span className="path">{ai.url}</span>
                  </p>
                )}
              </div>
                ))}
            </>
          ) : (
            <div className="blocks">
              {list.map((ai) => (
                <button key={ai.id} type="button" className="block-tile connection-tile" onClick={() => setOpen(ai.id)}>
                  <ServiceMark name={ai.name} />
                  <b>
                    <bdi>{ai.name}</bdi>
                  </b>
                  <span className={`badge ${ai.status}`}>{(t.connections.status as Record<string, string>)[ai.status]}</span>
                </button>
              ))}
            </div>
          )}
          <AddModel onAdded={load} onError={onError} />
        </>
      )}
    </section>
  )
}

/** The Claude API key. It is checked, saved in the computer's password store, and never shown again. */
function ClaudeKey({ from, onChange, onError }: { from: string; onChange: () => Promise<void>; onError: OnError }) {
  const { t } = useSettings()
  const [key, setKey] = useState('')
  const [checking, setChecking] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    setChecking(true)
    try {
      await AIService.SaveClaudeKey(key)
      setKey('')
      await onChange()
    } catch (error) {
      onError(error)
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      <p className="muted small">{t.connections.claudeHint}</p>
      {from === 'saved' ? (
        <p className="small">
          {t.connections.keySaved}{' '}
          <TwoStep className="link" label={t.connections.removeKey} sure={t.connections.sureKey} onConfirm={() => AIService.RemoveClaudeKey().then(onChange, onError)} />
        </p>
      ) : (
        <>
          {from === 'environment' && <p className="small">{t.connections.keyEnv}</p>}
          <form className="row-form" onSubmit={save}>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              dir="ltr"
              value={key}
              placeholder="sk-ant-…"
              aria-label={t.connections.keyLabel}
              onChange={(event) => setKey(event.target.value)}
            />
            <button className="secondary" disabled={!key.trim() || checking}>
              {checking ? t.connections.checkingKey : t.connections.save}
            </button>
          </form>
          <p className="muted small">{t.connections.keyWhere}</p>
        </>
      )}
    </>
  )
}

function CodexSignIn({ onError }: { onError: OnError }) {
  const { t } = useSettings()
  const [state, setState] = useState<'' | 'waiting' | 'done'>('')
  return (
    <>
      <p className="muted small">{t.connections.codexHint}</p>
      <div className="row-form">
        <button
          className="secondary"
          disabled={state === 'waiting'}
          onClick={() => {
            setState('waiting')
            AIService.SignInCodex().then(
              () => setState('done'),
              (error) => {
                setState('')
                onError(error)
              },
            )
          }}
        >
          {state === 'waiting' ? t.connections.signingIn : t.connections.signIn}
        </button>
        {state === 'done' && <span className="small">{t.connections.signedIn}</span>}
      </div>
    </>
  )
}

/** Any other model with an OpenAI-style address: try it, then keep it. */
function AddModel({ onAdded, onError }: { onAdded: () => Promise<void>; onError: OnError }) {
  const { t } = useSettings()
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [key, setKey] = useState('')
  const [found, setFound] = useState<number | null>(null)
  const [working, setWorking] = useState(false)

  async function run(call: () => Promise<void>) {
    setWorking(true)
    try {
      await call()
    } catch (error) {
      onError(error)
    } finally {
      setWorking(false)
    }
  }

  const test = () =>
    run(async () => {
      setFound(null)
      setFound(((await AIService.TestAddress(address, key)) ?? []).length)
    })

  const add = (event: FormEvent) => {
    event.preventDefault()
    run(async () => {
      await AIService.AddAddress(name, address, key)
      setName('')
      setAddress('')
      setKey('')
      setFound(null)
      await onAdded()
    })
  }

  return (
    <form className="card add-model" onSubmit={add}>
      <h3>{t.connections.addTitle}</h3>
      <p className="muted small">{t.connections.addHint}</p>
      <label className="field">
        {t.connections.name}
        <input value={name} dir="auto" onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="field">
        {t.connections.address}
        <input value={address} dir="ltr" placeholder="http://localhost:8080/v1" onChange={(event) => setAddress(event.target.value)} />
      </label>
      <label className="field">
        {t.connections.key}
        <input type="password" autoComplete="off" value={key} dir="ltr" onChange={(event) => setKey(event.target.value)} />
      </label>
      <div className="row-form">
        <button type="button" className="secondary" disabled={!address.trim() || working} onClick={test}>
          {t.connections.test}
        </button>
        <button className="primary" disabled={!name.trim() || !address.trim() || working}>
          {t.connections.add}
        </button>
        {found !== null && <span className="small">{t.connections.found(found)}</span>}
      </div>
    </form>
  )
}

