// Lays the commits out as a tree: one column (lane) per line of work, lines that
// fork where a branch starts and join where it is merged.
import type { Commit } from '../../bindings/github.com/omarbadran-dev/Doyen/studio/app/internal/gitgraph'

export interface Row {
  commit: Commit
  lane: number
  color: number
}

export interface Edge {
  from: number // row of the child
  to: number // row of the parent; the number of rows when it is not shown
  fromLane: number
  toLane: number
  color: number
  merge: boolean // the line a merge brings in
}

/** Commits arrive newest first, with every child before its parents. */
export function layout(commits: Commit[]): { rows: Row[]; edges: Edge[]; lanes: number } {
  const waiting: (string | null)[] = [] // the commit each lane is heading to
  const colors: number[] = []
  let nextColor = 0
  let widest = 1

  const free = () => {
    const i = waiting.indexOf(null)
    return i < 0 ? waiting.length : i
  }

  const rows: Row[] = commits.map((commit) => {
    let lane = waiting.indexOf(commit.hash)
    if (lane < 0) {
      lane = free()
      waiting[lane] = null
      colors[lane] = nextColor++
    }
    // Other lanes heading here end here.
    waiting.forEach((hash, i) => {
      if (i !== lane && hash === commit.hash) waiting[i] = null
    })
    const row = { commit, lane, color: colors[lane] }

    const [first, ...others] = commit.parents ?? []
    waiting[lane] = first ?? null
    for (const parent of others) {
      if (waiting.includes(parent)) continue
      const side = free()
      waiting[side] = parent
      colors[side] = nextColor++
    }
    widest = Math.max(widest, waiting.length)
    return row
  })

  const index = new Map(rows.map((row, i) => [row.commit.hash, i]))
  const edges: Edge[] = rows.flatMap((row, i) =>
    (row.commit.parents ?? []).map((parent, n) => {
      const j = index.get(parent)
      const target = j === undefined ? undefined : rows[j]
      return {
        from: i,
        to: j ?? rows.length,
        fromLane: row.lane,
        toLane: target?.lane ?? row.lane,
        color: n > 0 ? (target?.color ?? row.color) : row.color,
        merge: n > 0,
      }
    }),
  )
  return { rows, edges, lanes: widest }
}
