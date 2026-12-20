// The team card: invite a teammate's computer by link or QR code, and let in
// each new device by hand.
import { Eye } from '../ui/Brand'
import { useEffect, useState } from 'react'
import { Events } from '@wailsio/runtime'
import {
  GitService,
  TeamService,
  type GitView,
  type TeamInvite,
  type TeamPeople,
  type TeamStatus,
} from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Device, SyncReport } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/team'
import { useSettings } from '../settings'
import { KeptCopies } from './KeptCopies'

export function TeamCard(props: { project: string; onError: (error: unknown) => void }) {
  const { t, settings } = useSettings()
  const [invite, setInvite] = useState<TeamInvite | null>(null)
  const [asking, setAsking] = useState<Device[]>([])
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState<TeamStatus | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [news, setNews] = useState('')
  const [relay, setRelay] = useState('')
  const [people, setPeople] = useState<TeamPeople | null>(null)
  // The person whose removal waits for a second press, to confirm it.
  const [removing, setRemoving] = useState<string | null>(null)

  useEffect(() => {
    setInvite(null)
    setAsking([])
    setNews('')
    let wanted = true
    const readPeople = () => TeamService.People().then((p) => wanted && setPeople(p), console.error)
    readPeople()
    // Shared when it was last open: share it again, so the team can sync.
    TeamService.Status().then((st) => {
      if (!wanted) return
      setStatus(st)
      if (st.role === 'owner')
        TeamService.Invite().then((i) => {
          if (!wanted) return
          show(i)
          readPeople() // sharing puts the owner and earlier computers on the team
        }, console.error)
    }, console.error)
    const offAsking = Events.On('team:asking', (event) => setAsking(event.data ?? []))
    const offJoined = Events.On('team:joined', () => {
      TeamService.Invite().then((i) => wanted && show(i), console.error)
      readPeople()
    })
    const offSynced = Events.On(
      'team:synced',
      (event) => wanted && setNews(t.team.theySynced(event.data?.device?.name ?? '')),
    )
    // A teammate's Studio syncs on its own; a quiet line says what came and went.
    const offAuto = Events.On('team:autosynced', (event) => wanted && setNews(t.team.onItsOwn + t.team.synced(count(event.data))))
    // The owner's computer answered again after being away: it synced at once.
    const offBack = Events.On('team:back', (event) => wanted && setNews(t.team.back(event.data?.owner ?? '') + t.team.synced(count(event.data?.report))))
    return () => {
      wanted = false
      offAuto()
      offBack()
      offAsking()
      offJoined()
      offSynced()
    }
  }, [props.project])

  async function sync() {
    setSyncing(true)
    setNews('')
    try {
      setNews(t.team.synced(count(await TeamService.Sync())))
      setPeople(await TeamService.People())
    } catch (error) {
      props.onError(error)
    } finally {
      setSyncing(false)
    }
  }

  function show(next: TeamInvite) {
    setInvite(next)
    setRelay(next.relay)
    setAsking(next.asking ?? [])
    setCopied(false)
  }
  const act = (work: () => Promise<unknown>) => work().catch(props.onError)

  return (
    <section className="panel-card team-card arrive">
      <h2>{t.team.title}</h2>
      {asking.map((device) => (
        <div key={device.id} className="team-ask" role="alert">
          <p>{t.team.wants(device.name)}</p>
          <div className="team-row">
            <button className="primary small" onClick={() => act(() => TeamService.Answer(device.id, true))}>
              {t.team.letIn}
            </button>
            <button className="secondary small" onClick={() => act(() => TeamService.Answer(device.id, false))}>
              {t.team.turnAway}
            </button>
          </div>
        </div>
      ))}
      {news && (
        <p className="small team-news" role="status">
          {news}
        </p>
      )}
      <KeptCopies project={props.project} onError={props.onError} />
      {people && (people.people ?? []).length > 1 && (
        <div className="team-people">
          <h3>{t.team.peopleTitle}</h3>
          {(people.people ?? []).map((person) => (
            <div key={person.id} className="team-person">
              <span className="small">
                <bdi>{person.name}</bdi>
                {person.id === people.me && <span className="muted"> · {t.team.you}</span>}
              </span>
              <div className="team-roles" role="group" aria-label={t.team.rolesOf(person.name)}>
                {(people.roles ?? []).map((role) => {
                  const on = (person.roles ?? []).includes(role)
                  return status?.role === 'owner' ? (
                    <button
                      key={role}
                      className="chip small"
                      aria-pressed={on}
                      onClick={() =>
                        act(async () => {
                          const next = on
                            ? (person.roles ?? []).filter((r) => r !== role)
                            : [...(person.roles ?? []), role]
                          setPeople(await TeamService.SetRoles(person.id, next))
                        })
                      }
                    >
                      {t.team.role(role)}
                    </button>
                  ) : on ? (
                    <span key={role} className="chip small">
                      {t.team.role(role)}
                    </span>
                  ) : null
                })}
              </div>
              {status?.role === 'owner' && person.id !== people.me && !person.owner && (
                <button
                  className="secondary small"
                  aria-label={t.team.removeOf(person.name)}
                  onBlur={() => setRemoving(null)}
                  onClick={() =>
                    removing === person.id
                      ? act(async () => {
                          setRemoving(null)
                          setPeople(await TeamService.RemoveDevice(person.id))
                        })
                      : setRemoving(person.id)
                  }
                >
                  {removing === person.id ? t.team.removeSure : t.team.remove}
                </button>
              )}
            </div>
          ))}
          <p className="muted small">{t.team.rolesHint}</p>
        </div>
      )}
      {status?.role === 'member' ? (
        <>
          <p className="muted small">{t.team.member(status.owner)}</p>
          <button className="primary" disabled={syncing} onClick={sync}>
            {syncing ? t.team.syncing : t.team.sync}
          </button>
        </>
      ) : !invite ? (
        <>
          <p className="muted small">{t.team.hint}</p>
          <button className="secondary" onClick={() => act(async () => show(await TeamService.Invite()))}>
            {t.team.invite}
          </button>
        </>
      ) : (
        <>
          <div className="invite-ticket arrive">
            <p className="invite-head">
              <Eye size={26} />
              <span>
                <small className="muted">{t.team.inviteTitle}</small>
                <b>
                  <bdi>{props.project.split(/[\\/]/).filter(Boolean).pop()}</bdi>
                </b>
              </span>
            </p>
            <div className="invite-frame">
              <img className="team-qr" src={invite.qr} alt={t.team.qrAlt} width={188} height={188} />
            </div>
            <p className="muted small invite-how">{t.team.how}</p>
          </div>
          <div className="team-link">
            <input readOnly value={invite.link} dir="ltr" aria-label={t.team.link} onFocus={(e) => e.target.select()} />
            <button
              className="secondary small"
              onClick={() => act(() => navigator.clipboard.writeText(invite.link).then(() => setCopied(true)))}
            >
              {copied ? t.team.copied : t.team.copy}
            </button>
          </div>
          {(invite.devices ?? []).length > 0 && (
            <p className="small">
              {t.team.devices}{' '}
              {(invite.devices ?? []).map((d, i) => (
                <span key={d.id}>
                  {i > 0 && (settings.language === 'ar' ? '، ' : ', ')}
                  <bdi>{d.name}</bdi>
                </span>
              ))}
            </p>
          )}
          <details className="team-relay" open={!!invite.relay}>
            <summary className="small">{t.team.relayLabel}</summary>
            <p className="muted small">{t.team.relayHint}</p>
            <form
              className="team-link"
              onSubmit={(e) => {
                e.preventDefault()
                act(async () => show(await TeamService.SetRelay(relay)))
              }}
            >
              <input
                value={relay}
                dir="ltr"
                placeholder="/ip4/203.0.113.5/tcp/7447/p2p/12D3KooW…"
                aria-label={t.team.relayLabel}
                onChange={(e) => setRelay(e.target.value)}
              />
              <button className="secondary small" disabled={relay.trim() === invite.relay}>
                {t.team.relaySave}
              </button>
            </form>
          </details>
          <div className="team-row">
            <button className="ghost small" onClick={() => act(async () => show(await TeamService.NewLink()))}>
              {t.team.newLink}
            </button>
            <button
              className="ghost small"
              onClick={() =>
                act(async () => {
                  await TeamService.Stop()
                  setInvite(null)
                  setAsking([])
                })
              }
            >
              {t.team.stop}
            </button>
          </div>
        </>
      )}
      <GitSection project={props.project} news={news} onError={props.onError} />
    </section>
  )
}

// GitSection keeps the work in Git on a computer whose copy is on GitHub, and
// pushes it on the person's OK. A copy without Git shows nothing, unless the
// project's code is on GitHub and this computer can join it there.
function GitSection(props: { project: string; news: string; onError: (error: unknown) => void }) {
  const { t } = useSettings()
  const [view, setView] = useState<GitView | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let wanted = true
    GitService.Saved().then((v) => wanted && setView(v), console.error)
    return () => {
      wanted = false
    }
  }, [props.project, props.news])

  async function run(work: () => Promise<GitView>) {
    setBusy(true)
    try {
      setView(await work())
    } catch (error) {
      props.onError(error)
      GitService.Saved().then(setView, console.error)
    } finally {
      setBusy(false)
    }
  }

  if (!view || (!view.on && !view.canAdopt)) return null
  if (!view.on)
    return (
      <div className="team-git">
        <h3>GitHub</h3>
        <p className="muted small">{t.team.gitAdoptHint}</p>
        <button className="secondary small" disabled={busy} onClick={() => run(() => GitService.Adopt())}>
          {t.team.gitAdopt}
        </button>
      </div>
    )
  const waiting = view.changes + view.ahead
  return (
    <div className="team-git">
      <h3>GitHub</h3>
      <p className="small">{waiting ? t.team.gitWaiting(view.changes, view.ahead) : t.team.gitUpToDate}</p>
      <button className="secondary small" disabled={busy || !waiting} onClick={() => run(() => GitService.Save())}>
        {busy ? t.team.gitSaving : t.team.gitSave}
      </button>
    </div>
  )
}

function count(r: SyncReport) {
  const n = (list: string[] | null) => list?.length ?? 0
  return {
    got: n(r.got),
    sent: n(r.sent),
    merged: n(r.merged),
    copies: n(r.copies),
  }
}
