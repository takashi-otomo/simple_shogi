import type { GameRecord, HistoryStats } from './types'

export const HISTORY_STORAGE_KEY = 'shogi_game_history_v2'
export const MAX_RECORDS = 100
export const PAGE_SIZE = 10

/** 保存データの要素が GameRecord の全フィールドを正しい型で持つか */
function isGameRecord(value: unknown): value is GameRecord {
  if (typeof value !== 'object' || value === null) return false
  const r = value as Record<string, unknown>
  return (
    [r.id, r.startedAt, r.endedAt].every((v) => typeof v === 'string') &&
    (r.winner === 'sente' || r.winner === 'gote') &&
    (r.endReason === 'checkmate' || r.endReason === 'resign') &&
    [r.totalMoves, r.elapsedSeconds, r.senteSeconds, r.goteSeconds].every((v) => Number.isFinite(v))
  )
}

export function loadHistory(storage: Storage = window.localStorage): GameRecord[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(HISTORY_STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isGameRecord) : []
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
  const goteWins = total - senteWins
  const checkmates = records.filter((r) => r.endReason === 'checkmate').length
  const perGame = (sum: number): number => (total === 0 ? 0 : Math.round(sum / total))
  return {
    total,
    senteWins,
    goteWins,
    senteWinRate: perGame(senteWins * 100),
    goteWinRate: perGame(goteWins * 100),
    checkmates,
    resigns: total - checkmates,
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

export function resultLabel(record: GameRecord): string {
  const winner = record.winner === 'sente' ? '先手' : '後手'
  const reason = record.endReason === 'checkmate' ? '詰み' : '投了'
  return `${winner}の勝ち（${reason}）`
}

export function createRecordId(now: Date): string {
  return `game_${now.getTime()}`
}
