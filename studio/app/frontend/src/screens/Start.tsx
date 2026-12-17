// A new project starts here: one box and one next step.
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { Events } from '@wailsio/runtime'
import { InviteService, TeamService, type Recent } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { useSettings } from '../settings'
import { numberLocale } from '../i18n'
import { Wordmark } from '../ui/Brand'
import { randomDua } from '../ui/duas'
import { Falcon } from '../ui/Falcon'
import { Flag } from '../ui/Flag'
import { ForwardArrow, Icon, Lotus, Pyramids } from '../ui/icons'

/** When a project was last opened, in words: "yesterday", "3 days ago". */
function ago(opened: string, lang: string): string {
  const then = Date.parse(opened)
  if (!Number.isFinite(then)) return ''
  const words = new Intl.RelativeTimeFormat(numberLocale(lang), { numeric: 'auto' })
  const minutes = Math.round((then - Date.now()) / 60000)
  if (Math.abs(minutes) < 60) return words.format(minutes, 'minute')
  if (Math.abs(minutes) < 60 * 24) return words.format(Math.round(minutes / 60), 'hour')
  return words.format(Math.round(minutes / 60 / 24), 'day')
}

/** Arrives after the things before it: --i is its place in line. */
const place = (i: number) => ({ '--i': i }) as CSSProperties

export default function Start(props: {
  recent: Recent[]
  busy: boolean
  browser: boolean
  onCreate: (name: string, parent: string) => void
  onOpen: (path: string) => void
  onOpenRecent: (dir: string) => void
  onJoin: (link: string, parent: string) => void
  onPage: (page: 'settings' | 'about') => void
}) {
  const { t, lang, settings, change } = useSettings()
  const [name, setName] = useState('')
  const [parent, setParent] = useState('')
  const [path, setPath] = useState('')
  const [typing, setTyping] = useState(false) // the path box, in a browser
  const [joining, setJoining] = useState(false) // the invite link box
  const [link, setLink] = useState('')
  const [joinParent, setJoinParent] = useState('')
  const [pictureProblem, setPictureProblem] = useState('') // why a QR picture gave no invite
  const [waiting, setWaiting] = useState<string | null>(null) // for this owner to let us in
  useEffect(() => Events.On('team:waiting', (event) => setWaiting(event.data ?? '')), [])
  // A doyen:// invite clicked in a browser or a chat opens here, filled in.
  useEffect(() => {
    const take = () =>
      InviteService.Pending().then((invite) => {
        if (!invite) return
        setLink(invite)
        setJoining(true)
      }, console.error)
    take()
    return Events.On('team:invite', take)
  }, [])
  useEffect(() => {
    if (!props.busy) setWaiting(null)
  }, [props.busy])
  const [dua] = useState(randomDua)
  const greeting = new Date().getHours() < 12 ? t.start.morning : t.start.evening
  const ready = name.trim() && (!props.browser || parent.trim())

  function create(event: FormEvent) {
    event.preventDefault()
    if (ready) props.onCreate(name.trim(), parent.trim())
  }

  return (
    <div className="start">
      <div className="lattice-fade top" aria-hidden="true">
        <div className="lattice" />
      </div>
      <header className="start-bar">
        <Wordmark width={100} />
        <div className="start-tools">
          <button className="ghost" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => change({ language: lang === 'ar' ? 'en' : 'ar' })}>
            {lang === 'ar' ? 'English' : 'العربية'}
          </button>
          <button className="icon-button" aria-label={t.nav.settings} title={t.nav.settings} onClick={() => props.onPage('settings')}>
            <Icon name="settings" />
          </button>
          <button className="icon-button" aria-label={t.nav.about} title={t.nav.about} onClick={() => props.onPage('about')}>
            <Icon name="about" />
          </button>
        </div>
      </header>

      <div className="start-body">
      {props.recent.length > 0 && (
        <aside className="recent-rail" aria-label={t.start.recent}>
          <h2>{t.start.recent}</h2>
          <ul>
            {props.recent.slice(0, 8).map((project, i) => (
              <li key={project.dir} className="arrive" style={place(i + 1)}>
                <button className="recent-card" title={project.dir} disabled={props.busy} onClick={() => props.onOpenRecent(project.dir)}>
                  <span className="recent-mark" aria-hidden="true">
                    {[...project.name][0]?.toUpperCase()}
                  </span>
                  <span className="recent-text">
                    <bdi>{project.name}</bdi>
                    <small className="muted">{ago(project.opened, lang)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}
      <main className="start-main">
        <div className="arrive" style={place(0)}>
          <Falcon size={84} label={t.start.assistant} />
        </div>
        <h1 className="start-title arrive" style={place(1)}>
          {greeting}
        </h1>

        <form className="ask arrive" style={place(2)} onSubmit={create}>
          <input
            className="ask-input"
            aria-label={t.start.nameLabel}
            placeholder={t.start.placeholder}
            value={name}
            onChange={(event) => setName(event.target.value)}
            dir="auto"
            autoFocus
          />
          {props.browser && name.trim() && (
            <label className="field arrive">
              {t.start.parentLabel}
              <input value={parent} onChange={(event) => setParent(event.target.value)} dir="ltr" placeholder="C:\Projects" />
            </label>
          )}
          <div className="ask-row">
            <button
              type="button"
              className="chip"
              disabled={props.busy}
              onClick={() => (props.browser ? setTyping(!typing) : props.onOpen(''))}
            >
              <Icon name="folder" />
              {t.start.open}
            </button>
            <span className="muted small grow">{props.browser ? t.start.browserNote : t.start.hint}</span>
            <button className="primary" disabled={props.busy || !ready}>
              {t.start.start}
              <ForwardArrow />
            </button>
          </div>
        </form>

        {typing && (
          <form
            className="path-form arrive"
            onSubmit={(event) => {
              event.preventDefault()
              if (path.trim()) props.onOpen(path.trim())
            }}
          >
            <label className="field">
              {t.start.openLabel}
              <input value={path} onChange={(event) => setPath(event.target.value)} dir="ltr" autoFocus />
            </label>
            <button className="secondary" disabled={props.busy || !path.trim()}>
              {t.start.openPath}
            </button>
          </form>
        )}

        {!joining ? (
          <button type="button" className="chip arrive" style={place(3)} disabled={props.busy} onClick={() => setJoining(true)}>
            <Icon name="team" />
            {t.team.join}
          </button>
        ) : (
          <form
            className="join-form arrive"
            onSubmit={(event) => {
              event.preventDefault()
              if (link.trim()) props.onJoin(link.trim(), joinParent.trim())
            }}
          >
            <label className="field">
              {t.team.joinLabel}
              <input value={link} onChange={(event) => setLink(event.target.value)} dir="ltr" placeholder="doyen://join#…" autoFocus />
            </label>
            <label className="ghost join-picture">
              {t.team.fromPicture}
              <input
                type="file"
                accept="image/png,image/jpeg,image/gif"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  setPictureProblem('')
                  const reader = new FileReader()
                  reader.onload = () =>
                    TeamService.InviteFromPicture(String(reader.result)).then(setLink, (error) => setPictureProblem(String(error?.message ?? error)))
                  reader.readAsDataURL(file)
                }}
              />
            </label>
            {pictureProblem && (
              <span className="muted small" role="alert">
                {pictureProblem}
              </span>
            )}
            {props.browser && (
              <label className="field">
                {t.team.parentLabel}
                <input value={joinParent} onChange={(event) => setJoinParent(event.target.value)} dir="ltr" placeholder="C:\Projects" />
              </label>
            )}
            {waiting !== null ? (
              <div className="ask-row">
                <span className="muted small grow" role="status">
                  {t.team.waiting(waiting)}
                </span>
                <button type="button" className="secondary" onClick={() => TeamService.CancelJoin()}>
                  {t.team.cancel}
                </button>
              </div>
            ) : (
              <button className="secondary" disabled={props.busy || !link.trim() || (props.browser && !joinParent.trim())}>
                {t.team.joinGo}
              </button>
            )}
          </form>
        )}

        {settings.palestine && (
          <p className="dua-pill arrive" style={place(4)}>
            <Lotus />
            <span className="dua-text" lang="ar" dir="rtl">
              {dua.ar}
            </span>
          </p>
        )}
      </main>
      </div>

      <footer className="start-foot muted small">
        {settings.palestine && (
          <span className="with-flag">
            <Flag width={30} label={t.palestine.flag} />
            {t.palestine.note}
          </span>
        )}
        <span className="with-flag">
          <Pyramids size={24} />
          {t.about.made}
        </span>
      </footer>
    </div>
  )
}
