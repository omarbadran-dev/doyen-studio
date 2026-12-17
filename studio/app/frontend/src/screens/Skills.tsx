// Skill packs from npm: which version is here, what a new one changes, and a
// button to take it. Nothing installs by itself.
import { useEffect, useState } from 'react'
import { SkillsService, type Skill } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import { useSettings } from '../settings'

type OnError = (error: unknown) => void

export default function Skills({ onError }: { onError: OnError }) {
  const { t } = useSettings()
  const [skills, setSkills] = useState<Skill[] | null>(null)

  const load = () =>
    SkillsService.List().then(
      (list) => setSkills(list ?? []),
      (error) => {
        setSkills([])
        onError(error)
      },
    )

  useEffect(() => {
    load()
  }, [])

  return (
    <section className="group" aria-labelledby="skills">
      <h2 id="skills">{t.skills.title}</h2>
      <p className="muted small">{t.skills.hint}</p>
      {!skills && <p className="muted small">{t.skills.loading}</p>}
      <ul className="cards">
        {skills?.map((skill) => (
          <Pack key={`${skill.name}@${skill.installed}`} skill={skill} onChange={load} onError={onError} />
        ))}
        <Ponytail />
      </ul>
    </section>
  )
}

// Ponytail is someone else's Claude Code plugin, so Studio can only turn it on
// once the person has installed it there.
function Ponytail() {
  const { t, settings, change } = useSettings()
  const [installed, setInstalled] = useState<boolean>()

  useEffect(() => {
    SkillsService.PonytailInstalled().then(setInstalled, () => setInstalled(false))
  }, [])

  return (
    <li className="card">
      <div className="card-head">
        <h3>
          <bdi dir="ltr">Ponytail</bdi>
        </h3>
        {installed && (
          <button
            type="button"
            role="switch"
            className="switch"
            aria-checked={settings.ponytail}
            aria-label={t.skills.ponytailUse}
            onClick={() => change({ ponytail: !settings.ponytail })}
          >
            <span />
          </button>
        )}
        {installed === false && <span className="badge">{t.skills.none}</span>}
      </div>
      <p className="muted small">{t.skills.ponytail}</p>
      {installed && <p className="muted small">{t.skills.ponytailWhen}</p>}
      {installed === false && (
        <>
          <p className="small">{t.skills.ponytailInstall}</p>
          <pre className="output" dir="ltr">
            {'/plugin marketplace add DietrichGebert/ponytail\n/plugin install ponytail@ponytail'}
          </pre>
        </>
      )}
    </li>
  )
}

function Pack({ skill, onChange, onError }: { skill: Skill; onChange: () => Promise<void>; onError: OnError }) {
  const { t } = useSettings()
  const versions = skill.versions ?? []
  const [version, setVersion] = useState(skill.latest || versions[0] || '')
  const [changes, setChanges] = useState<string | null>(null)
  const [installing, setInstalling] = useState(false)
  const same = version === skill.installed

  function show() {
    setChanges('…')
    SkillsService.Changes(skill.name, skill.installed, version).then(
      (text) => setChanges(text.trim() || t.skills.noChanges),
      (error) => {
        setChanges(null)
        onError(error)
      },
    )
  }

  async function install() {
    setInstalling(true)
    try {
      await SkillsService.Install(skill.name, version)
      await onChange()
    } catch (error) {
      onError(error)
    } finally {
      setInstalling(false)
    }
  }

  return (
    <li className="card">
      <div className="card-head">
        <h3>
          <bdi dir="ltr">{skill.name}</bdi>
        </h3>
        <span className={`badge ${skill.installed ? 'ready' : ''}`}>
          {skill.installed ? t.skills.installed(skill.installed) : t.skills.none}
        </span>
      </div>
      {skill.about && (
        <p className="muted small" dir="auto">
          {skill.about}
        </p>
      )}
      {versions.length > 0 && (
        <div className="row-form">
          <label className="small">
            {t.skills.version}{' '}
            <select
              dir="ltr"
              value={version}
              onChange={(event) => {
                setVersion(event.target.value)
                setChanges(null)
              }}
            >
              {versions.map((v) => (
                <option key={v} value={v}>
                  {v === skill.latest ? t.skills.latest(v) : v}
                </option>
              ))}
            </select>
          </label>
          {skill.installed && !same && (
            <button className="ghost" onClick={show}>
              {t.skills.changes}
            </button>
          )}
          {!same && (
            <button className="secondary" disabled={installing} onClick={install}>
              {installing ? t.skills.installing : skill.installed ? t.skills.update(version) : t.skills.install(version)}
            </button>
          )}
        </div>
      )}
      {changes !== null && (
        <pre className="output" dir="ltr">
          {changes}
        </pre>
      )}
    </li>
  )
}
