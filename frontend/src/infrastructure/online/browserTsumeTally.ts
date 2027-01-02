/** 詰将棋の、まだ数えていない問題だけをサーバーに送る。つながらなければ残し、次に送る */
import type { TsumeTally } from '../../application/ports/tsumeTally'

export const TSUME_TALLY_STORAGE_KEY = 'shogi_tsume_tally_v1'
const API = '/api/tsume/count'
const TIMEOUT_MS = 10_000

const KINDS = ['started', 'solved', 'unaided'] as const
type Counts = Readonly<Record<(typeof KINDS)[number], readonly string[]>>
interface Saved {
  /** 数え終わった問題 */
  readonly sent: Counts
  /** まだ数えていない問題 */
  readonly waiting: Counts
}

const mapKinds = (pick: (kind: (typeof KINDS)[number]) => readonly string[]): Counts => ({
  started: pick('started'),
  solved: pick('solved'),
  unaided: pick('unaided')
})

function toCounts(value: unknown): Counts {
  const record = (typeof value === 'object' && value !== null ? value : {}) as Partial<
    Record<string, unknown>
  >
  return mapKinds((kind) => {
    const ids = record[kind]
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
  })
}

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])]

export function createBrowserTsumeTally(storage: Storage = window.localStorage): TsumeTally {
  const load = (): Saved => {
    try {
      const value = JSON.parse(storage.getItem(TSUME_TALLY_STORAGE_KEY) ?? 'null') as Record<
        string,
        unknown
      > | null
      return { sent: toCounts(value?.sent), waiting: toCounts(value?.waiting) }
    } catch {
      return { sent: toCounts(null), waiting: toCounts(null) }
    }
  }
  /** 覚えられなければ false。送ると、次の回にまた数えてしまう */
  const save = (saved: Saved): boolean => {
    try {
      storage.setItem(TSUME_TALLY_STORAGE_KEY, JSON.stringify(saved))
      return true
    } catch {
      return false
    }
  }

  const send = async (): Promise<void> => {
    const { sent, waiting } = load()
    if (KINDS.every((kind) => waiting[kind].length === 0)) return
    const { status } = await fetch(API, {
      method: 'POST',
      body: JSON.stringify({ before: sent.solved, ...waiting }),
      // 解いてすぐに画面を閉じても届くように
      keepalive: true,
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    // 400 は壊れた記録。送り直しても変わらないので、数えたことにして捨てる
    if (status !== 200 && status !== 400) return
    // 待つ間に増えた分は残す
    const now = load()
    save({
      sent: mapKinds((kind) => union(now.sent[kind], waiting[kind])),
      waiting: mapKinds((kind) => now.waiting[kind].filter((id) => !waiting[kind].includes(id)))
    })
  }

  // 同じ問題を 2 度送らないように、1 つずつ順に送る
  let queue: Promise<void> = Promise.resolve()
  const add = (more: Counts) => {
    const { sent, waiting } = load()
    const next = mapKinds((kind) =>
      union(waiting[kind], more[kind]).filter((id) => !sent[kind].includes(id))
    )
    if (!save({ sent, waiting: next })) return
    // つながらないときは、次に始めるか解いたときに送る
    queue = queue.then(send).catch(() => {})
  }

  return {
    started: (id) => add({ started: [id], solved: [], unaided: [] }),
    solved: (id, hints, solvedIds) => {
      const solved = union(solvedIds, [id])
      // 数え始める前に解いた問題は、始めた人にも入れる。入れないと、解いた人の方が多くなる
      add({ started: solved, solved, unaided: hints === 0 ? [id] : [] })
    }
  }
}
