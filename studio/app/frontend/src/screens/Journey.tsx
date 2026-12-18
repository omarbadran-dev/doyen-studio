// The ten stages of the project, and the one on screen. A stage's gate opens
// only with the user's approval.
import { useState, type CSSProperties } from 'react'
import type { Project } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/project'
import { useSettings } from '../settings'
import { ForwardArrow, Icon, Lotus } from '../ui/icons'
import { Segmented } from '../ui/Segmented'
import Papers from './Papers'
import River from './River'

type Look = 'line' | 'river'
const LOOK_KEY = 'doyen.journeyLook'
const savedLook = (): Look => (localStorage.getItem(LOOK_KEY) === 'river' ? 'river' : 'line')

const place = (i: number) => ({ '--i': i }) as CSSProperties

export default function Journey(props: {
  project: Project
  viewing: number
  busy: boolean
  onPick: (stage: number) => void
  onApprove: (stage: number) => void
  onShowFolder: () => void
  onObsidian: () => void
  terminals: { id: string; tool: string; name: string; running: boolean }[]
  chats: { id: string; ai: string; name: string; title: string; state: string }[]
  onOpen: (id: string) => void
  run: (job: () => Promise<void>) => void
  onProject: (next: Project) => void
  onError: (error: unknown) => void
}) {
  const { t } = useSettings()
  const { project, viewing } = props
  const total = t.stages.length
  const stage = t.stages[viewing - 1]
  const isCurrent = viewing === project.stage
  const isDone = viewing < project.stage
  const [look, setLook] = useState<Look>(savedLook)
  const pickLook = (next: Look) => {
    setLook(next)
    localStorage.setItem(LOOK_KEY, next)
  }
  const walked = Math.min(Math.max(project.stage - 1, 0), total - 1) / (total - 1)

  return (
    <div className="journey view" role="region" aria-label={t.nav.journey}>
      <Segmented
        label={t.journey.look}
        value={look}
        options={[
          { value: 'line', label: t.journey.line },
          { value: 'river', label: t.journey.river },
        ]}
        onChange={pickLook}
      />
      {look === 'river' ? (
        <River stage={project.stage} viewing={viewing} terminals={props.terminals} chats={props.chats} onPick={props.onPick} onOpen={props.onOpen} />
      ) : (
        <ol className="timeline arrive" style={{ '--walked': walked } as CSSProperties}>
          {t.stages.map((item, index) => {
            const n = index + 1
            const state = n < project.stage ? 'done' : n === project.stage ? 'current' : 'ahead'
            return (
              <li key={n} className={`${state} ${n === viewing ? 'viewing' : ''}`}>
                <button onClick={() => props.onPick(n)} aria-current={state === 'current' ? 'step' : undefined}>
                  <span className="node">{state === 'done' ? <Lotus size={15} /> : n}</span>
                  <span className="node-name">{item.name}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}

      {stage ? (
        <article className="stage-card arrive" key={viewing} style={place(1)}>
          <p className="muted">
            {t.journey.stageOf(viewing, total)}: {stage.name}
          </p>
          <h1>{isCurrent ? stage.next : isDone ? t.journey.done(stage.name) : stage.name}</h1>
          <p className="lead">{stage.about}</p>
          <ul className="facts">
            {stage.file && (
              <li>
                {t.journey.fileAt} <bdi className="path">{stage.file}</bdi>
              </li>
            )}
            {isCurrent && <li>{t.journey.workHint}</li>}
            {!isCurrent && !isDone && (
              <li>
                <Icon name="lock" size={15} /> {t.journey.after(t.stages[viewing - 2].name)}
              </li>
            )}
          </ul>
          {viewing <= project.stage && (
            <Papers project={project} stage={viewing} busy={props.busy} run={props.run} onProject={props.onProject} onOpen={props.onOpen} onError={props.onError} />
          )}
          <div className="actions">
            {isCurrent ? (
              <button className="primary" onClick={() => props.onApprove(viewing)} disabled={props.busy}>
                <Icon name="check" />
                {stage.approve}
              </button>
            ) : (
              <button className="primary" onClick={() => props.onPick(project.stage)}>
                {t.journey.backToCurrent}
                <ForwardArrow />
              </button>
            )}
            <button className="secondary" onClick={props.onShowFolder} disabled={props.busy}>
              <Icon name="folder" />
              {t.journey.showFolder}
            </button>
            <button className="secondary" onClick={props.onObsidian} disabled={props.busy} title={t.journey.obsidianHint}>
              <Icon name="note" />
              {t.journey.obsidian}
            </button>
          </div>
        </article>
      ) : (
        <article className="stage-card arrive finished" style={place(1)}>
          <span className="big-lotus">
            <Lotus size={56} />
          </span>
          <h1>{t.journey.finished}</h1>
          <p className="lead">{t.journey.finishedHint}</p>
          <div className="actions">
            <button className="secondary" onClick={props.onShowFolder} disabled={props.busy}>
              <Icon name="folder" />
              {t.journey.showFolder}
            </button>
          </div>
        </article>
      )}
    </div>
  )
}
