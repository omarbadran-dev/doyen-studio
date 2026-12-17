// The merge tree: the project's Git history drawn as branches that split and join.
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { GitService } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app'
import type { Graph } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/gitgraph'
import { useSettings } from '../settings'
import { Eye } from '../ui/Brand'
import { Icon } from '../ui/icons'
import Kept from './Kept'
import { layout, type Edge } from './gitLayout'

const ROW = 46
const GAP = 22
const PAD = 16
const COLORS = ['var(--accent)', 'var(--ink)', '#2b7a8c', '#9a6a2f', '#6b5bb5', '#2e7a4f']
const color = (n: number) => COLORS[n % COLORS.length]

export default function History({ onError }: { onError: (error: unknown) => void }) {
  const { t, lang } = useSettings()
  const [graph, setGraph] = useState<Graph | null>(null)
  const [picked, setPicked] = useState('')
  const [reading, setReading] = useState(true)
  // Which repository: '' is the default (the site's when it has one), 'site' or '.'.
  const [folder, setFolder] = useState('')
  const [version, setVersion] = useState(0)

  function read() {
    setReading(true)
    setVersion((v) => v + 1)
    GitService.Graph(folder)
      .then(setGraph, onError)
      .finally(() => setReading(false))
  }
  useEffect(read, [folder])

  const tree = useMemo(() => layout(graph?.commits ?? []), [graph])
  const width = PAD * 2 + (tree.lanes - 1) * GAP
  // The tree sits where lines start in this language, with the main line at the edge.
  const rtl = lang === 'ar'
  const x = (lane: number) => (rtl ? width - PAD - lane * GAP : PAD + lane * GAP)
  const y = (row: number) => row * ROW + ROW / 2
  const date = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

  function path(edge: Edge): string {
    const [x1, y1, x2, y2] = [x(edge.fromLane), y(edge.from), x(edge.toLane), y(edge.to)]
    if (x1 === x2) return `M${x1} ${y1}V${y2}`
    const bend = ROW
    // A merge turns away at the top; a branch joins back at the bottom.
    return edge.merge
      ? `M${x1} ${y1}C${x1} ${y1 + bend / 2} ${x2} ${y1 + bend / 2} ${x2} ${y1 + bend}V${y2}`
      : `M${x1} ${y1}V${y2 - bend}C${x1} ${y2 - bend / 2} ${x2} ${y2 - bend / 2} ${x2} ${y2}`
  }

  return (
    <div className="history view">
      <div className="history-bar arrive">
        <h1>{t.history.title}</h1>
        {graph?.head && (
          <span className="chip static">
            {t.history.onBranch}: <bdi>{graph.head}</bdi>
          </span>
        )}
        {(graph?.folders?.length ?? 0) > 1 && (
          <div className="chips" role="group" aria-label={t.history.which}>
            {(graph?.folders ?? []).map((f) => (
              <button key={f} className={`chip ${graph?.folder === f ? 'on' : ''}`} aria-pressed={graph?.folder === f} onClick={() => setFolder(f)}>
                {f === '.' ? t.history.project : t.history.site}
              </button>
            ))}
          </div>
        )}
        <span className="grow" />
        <button className="ghost" onClick={read} disabled={reading}>
          <Icon name="refresh" className={reading ? 'spin' : ''} />
          {t.common.refresh}
        </button>
      </div>

      {graph?.found && <Kept version={version} onChanged={read} onError={onError} />}

      {!graph ? (
        <div className="empty">
          <Eye size={56} mood="loading" />
          <p className="muted">{t.history.loading}</p>
        </div>
      ) : !graph.found || tree.rows.length === 0 ? (
        <div className="empty arrive">
          <Eye size={64} mood="alive" />
          <h2>{graph.found ? t.history.empty : t.history.noRepo}</h2>
          {!graph.found && <p className="lead">{t.history.noRepoHint}</p>}
        </div>
      ) : (
        <div className="tree">
          <svg className="tree-lines" width={width} height={tree.rows.length * ROW} aria-hidden="true">
            {tree.edges.map((edge, i) => (
              <path
                key={i}
                d={path(edge)}
                pathLength={1}
                stroke={color(edge.color)}
                style={{ '--i': Math.min(edge.from, 30) } as CSSProperties}
              />
            ))}
            {tree.rows.map((row, i) => (
              <circle
                key={row.commit.hash}
                cx={x(row.lane)}
                cy={y(i)}
                r={row.commit.hash === picked ? 7.5 : 5.5}
                className={(row.commit.parents?.length ?? 0) > 1 ? 'merge-dot' : 'dot-commit'}
                style={{ '--c': color(row.color), '--i': Math.min(i, 30) } as CSSProperties}
              />
            ))}
          </svg>
          <ol className="commits">
            {tree.rows.map((row, i) => {
              const { commit } = row
              const open = commit.hash === picked
              return (
                <li key={commit.hash} className={`arrive ${open ? 'open' : ''}`} style={{ '--i': Math.min(i, 20) } as CSSProperties}>
                  <button onClick={() => setPicked(open ? '' : commit.hash)} aria-pressed={open} title={`${commit.subject}
${commit.hash}`}>
                    <span className="subject" dir="auto">
                      {commit.subject}
                    </span>
                    {(commit.refs ?? []).map((ref) => (
                      <bdi
                        key={ref}
                        className={`ref ${ref.startsWith('tag: ') ? 'tag' : ''} ${ref === graph.head ? 'head' : ''}`}
                        style={{ '--c': color(row.color) } as CSSProperties}
                      >
                        {ref.replace('tag: ', '# ')}
                      </bdi>
                    ))}
                    {(commit.parents?.length ?? 0) > 1 && <span className="merge-tag">{t.history.merge}</span>}
                    <span className="grow" />
                    <span className="muted small who">
                      <bdi>{commit.author}</bdi> · {date.format(new Date(commit.time))}
                    </span>
                    <bdi className="hash muted small">{commit.hash.slice(0, 7)}</bdi>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      )}
      {graph?.more && <p className="muted small history-more">{t.history.more}</p>}
    </div>
  )
}
