// The journey drawn as a river: the stages along the water, the open sessions
// as boats on the stretch the project is on now. A second way to look at the
// journey, beside the line of stages; the work itself stays in Work.
import type { KeyboardEvent } from 'react'
import { HEIGHT, WIDTH, boatsOn, riverPath, stagePoints, type Boat } from '../river'
import { useSettings } from '../settings'
import { Lotus } from '../ui/icons'

interface Terminal {
  id: string
  tool: string
  name: string
  running: boolean
}

interface Chat {
  id: string
  ai: string
  name: string
  title: string
  state: string
}

const press = (action: () => void) => (event: KeyboardEvent) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    action()
  }
}

export default function River(props: {
  stage: number
  viewing: number
  terminals: Terminal[]
  chats: Chat[]
  onPick: (stage: number) => void
  onOpen: (id: string) => void
}) {
  const { t, settings } = useSettings()
  const rtl = settings.language !== 'en'
  const total = t.stages.length
  const points = stagePoints(total, rtl)
  const here = Math.min(Math.max(props.stage - 1, 0), total - 1)
  const finished = props.stage > total
  const whole = riverPath(points)
  const walked = riverPath(points.slice(0, finished ? total : here + 1))
  const { boats, crew } = boatsOn(points, props.stage, props.terminals, props.chats)
  const current = t.stages[here]

  return (
    <section className="river arrive" aria-label={t.journey.river}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label={finished ? t.journey.finished : t.journey.riverAt(current.name)}>
        <path className="river-water" d={whole} />
        {walked.includes('C') && <path className="river-walked" d={walked} />}
        <path className="river-flow" d={whole} />

        {points.map((point, index) => {
          const n = index + 1
          const state = n < props.stage ? 'done' : n === props.stage ? 'current' : 'ahead'
          const above = point.y < HEIGHT / 2
          return (
            <g
              key={n}
              className={`river-stage ${state} ${n === props.viewing ? 'viewing' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={`${t.journey.stageOf(n, total)}: ${t.stages[index].name}`}
              aria-current={state === 'current' ? 'step' : undefined}
              onClick={() => props.onPick(n)}
              onKeyDown={press(() => props.onPick(n))}
            >
              {state === 'current' && <circle className="river-ripple" cx={point.x} cy={point.y} r={18} />}
              <circle className="river-node" cx={point.x} cy={point.y} r={state === 'current' ? 16 : 12} />
              {state === 'current' && <circle className="river-pupil" cx={point.x} cy={point.y} r={6} />}
              <text x={point.x} y={above ? point.y - 30 : point.y + 44} textAnchor="middle">
                {t.stages[index].name}
              </text>
            </g>
          )
        })}

        {boats.map((boat, k) => (
          <BoatShape key={boat.id} boat={boat} delay={k * 0.6} label={`${boat.name}: ${t.journey.boat[boat.state]}`} onOpen={() => props.onOpen(boat.id)} />
        ))}
      </svg>

      <div className="river-crew">
        <h2>{t.journey.onTheWater}</h2>
        {crew.length ? (
          <ul>
            {crew.map((boat) => (
              <li key={boat.id}>
                <button onClick={() => props.onOpen(boat.id)}>
                  <span className={`river-dot ${boat.state}`} style={{ background: boat.color }} />
                  <bdi className="river-name">{boat.name}</bdi>
                  <span className="muted">{t.journey.boat[boat.state]}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            {finished ? <Lotus size={15} /> : null} {t.journey.calmWater}
          </p>
        )}
      </div>
    </section>
  )
}

function BoatShape(props: { boat: Boat; delay: number; label: string; onOpen: () => void }) {
  const { boat } = props
  return (
    <g
      className={`river-boat ${boat.state}`}
      transform={`translate(${boat.at.x} ${boat.at.y - 5}) scale(1.3)`}
      role="button"
      tabIndex={0}
      aria-label={props.label}
      onClick={props.onOpen}
      onKeyDown={press(props.onOpen)}
    >
      <title>{props.label}</title>
      <g className="river-bob" style={{ animationDelay: `${props.delay}s` }}>
        <path className="river-mast" d="M0 0V-30" />
        <path d="M1.5-30C13-22 18-11 17-3H1.5Z" fill={boat.color} />
        <path className="river-hull" d="M-15-1H17Q11 8 0 8Q-11 8-15-1Z" />
      </g>
    </g>
  )
}
