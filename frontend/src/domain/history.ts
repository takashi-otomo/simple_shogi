import { playerName } from './pieces'
import type { EndReason, GameRecord, HistoryStats } from './types'

export const HISTORY_STORAGE_KEY = 'shogi_game_history_v2'
/** 旧 Vue 版の保存キー（読み込むだけで、消さない） */
const LEGACY_STORAGE_KEY = 'shogi_game_history'
export const MAX_RECORDS = 100
export const PAGE_SIZE = 10

/** 勝者がないのは千日手の引き分けのときだけ */
function isResult(winner: unknown, endReason: unknown): boolean {
  if (endReason === 'repetition') return winner === null
  return (
    (winner === 'sente' || winner === 'gote') &&
    (endReason === 'checkmate' ||
      endReason === 'resign' ||
      endReason === 'perpetualCheck' ||
      endReason === 'timeout')
  )
}

function isPlayerNames(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  const p = value as Record<string, unknown>
  return typeof p.sente === 'string' && typeof p.gote === 'string'
}

function isTimeControl(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  const t = value as Record<string, unknown>
  return [t.mainSeconds, t.byoyomiSeconds].every(
    (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0
  )
}

/** 保存データの要素が GameRecord の全フィールドを正しい型で持つか */
function isGameRecord(value: unknown): value is GameRecord {
  if (typeof value !== 'object' || value === null) return false
  const r = value as Record<string, unknown>
  return (
    [r.id, r.startedAt, r.endedAt].every((v) => typeof v === 'string') &&
    isResult(r.winner, r.endReason) &&
    [r.totalMoves, r.elapsedSeconds, r.senteSeconds, r.goteSeconds].every((v) =>
      Number.isFinite(v)
    ) &&
    (r.moves === undefined ||
      (Array.isArray(r.moves) && r.moves.every((m) => typeof m === 'string'))) &&
    (r.players === undefined || isPlayerNames(r.players)) &&
    (r.timeControl === undefined || isTimeControl(r.timeControl))
  )
}

/** 旧 Vue 版の 1 件を GameRecord の形にする。欠けや型の不一致は isGameRecord で除く */
function fromLegacy(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return null
  const r = value as Record<string, unknown>
  // 旧版の終局理由は詰みと投了だけ
  if (r.gameEndReason !== 'checkmate' && r.gameEndReason !== 'resign') return null
  return {
    id: r.id,
    startedAt: r.startTime,
    endedAt: r.endTime,
    winner: r.winner,
    endReason: r.gameEndReason,
    totalMoves: r.totalMoves,
    elapsedSeconds: r.gameElapsedTime,
    senteSeconds: r.senteTotalTime,
    goteSeconds: r.goteTotalTime
  }
}

function parseArray(raw: string): unknown[] {
  const parsed: unknown = JSON.parse(raw)
  return Array.isArray(parsed) ? parsed : []
}

export function loadHistory(storage: Storage = window.localStorage): GameRecord[] {
  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY)
    if (raw !== null) return parseArray(raw).filter(isGameRecord)

    // 新しいキーがまだ無ければ、旧 Vue 版の履歴を引き継ぐ
    const legacy = storage.getItem(LEGACY_STORAGE_KEY)
    if (legacy === null) return []
    const records = parseArray(legacy).map(fromLegacy).filter(isGameRecord).slice(0, MAX_RECORDS)
    return writeHistory(records, storage)
  } catch {
    return []
  }
}

function writeHistory(records: GameRecord[], storage: Storage): GameRecord[] {
  try {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(records))
  } catch (error) {
    // 容量超過などで保存できなくても、対局は続けられるようにする
    console.error('対局履歴を保存できませんでした', error)
  }
  return records
}

export function saveRecord(
  record: GameRecord,
  storage: Storage = window.localStorage
): GameRecord[] {
  return writeHistory([record, ...loadHistory(storage)].slice(0, MAX_RECORDS), storage)
}

export function removeRecord(id: string, storage: Storage = window.localStorage): GameRecord[] {
  return writeHistory(
    loadHistory(storage).filter((r) => r.id !== id),
    storage
  )
}

export function clearHistory(storage: Storage = window.localStorage): GameRecord[] {
  return writeHistory([], storage)
}

export function calculateStats(records: GameRecord[]): HistoryStats {
  const total = records.length
  const senteWins = records.filter((r) => r.winner === 'sente').length
  const goteWins = records.filter((r) => r.winner === 'gote').length
  const countBy = (reason: EndReason): number =>
    records.filter((r) => r.endReason === reason).length
  const perGame = (sum: number): number => (total === 0 ? 0 : Math.round(sum / total))
  return {
    total,
    senteWins,
    goteWins,
    senteWinRate: perGame(senteWins * 100),
    goteWinRate: perGame(goteWins * 100),
    draws: countBy('repetition'),
    checkmates: countBy('checkmate'),
    resigns: countBy('resign'),
    perpetualChecks: countBy('perpetualCheck'),
    timeouts: countBy('timeout'),
    averageMoves: perGame(records.reduce((sum, r) => sum + r.totalMoves, 0)),
    averageSeconds: perGame(records.reduce((sum, r) => sum + r.elapsedSeconds, 0))
  }
}

export function paginate<T>(
  items: T[],
  page: number,
  pageSize: number = PAGE_SIZE
): { items: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const current = Math.min(Math.max(page, 1), totalPages)
  const start = (current - 1) * pageSize
  return { items: items.slice(start, start + pageSize), page: current, totalPages }
}

const REASON_LABELS: Record<EndReason, string> = {
  checkmate: '詰み',
  resign: '投了',
  repetition: '千日手',
  perpetualCheck: '連続王手の千日手',
  timeout: '時間切れ'
}

/** 対局結果を「勝敗」と「終局理由」の文言に分ける */
export function resultParts({ winner, endReason }: GameRecord): {
  outcome: string
  reason: string
} {
  const outcome = winner === null ? '引き分け' : `${playerName(winner)}の勝ち`
  return { outcome, reason: REASON_LABELS[endReason] }
}

export function resultLabel(record: GameRecord): string {
  const { outcome, reason } = resultParts(record)
  return `${outcome}（${reason}）`
}

export function createRecordId(now: Date): string {
  return `game_${now.getTime()}`
}
