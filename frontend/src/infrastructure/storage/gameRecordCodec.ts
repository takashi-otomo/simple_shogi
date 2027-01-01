/**
 * 保存データ（JSON の文字列）と GameRecord の変換。
 * 形の違う要素は捨てる。保存の形式の互換は、このファイルで守る
 */
import { ANALYSIS_VERSION, EVALUATION_LIMIT } from '../../domain/cpu/analysis'
import { ALL_LEVELS, LAST_LEVEL } from '../../domain/cpu/levels'
import { CPU_STYLES } from '../../domain/cpu/style'
import { isHandicap } from '../../domain/shogi/handicap'
import type { GameRecord } from '../../domain/record/types'

/** 勝者がないのは、引き分けと、運営が終わらせた対局だけ */
function isResult(winner: unknown, endReason: unknown): boolean {
  if (endReason === 'repetition' || endReason === 'moveLimit' || endReason === 'stopped') {
    return winner === null
  }
  return (
    (winner === 'sente' || winner === 'gote') &&
    (endReason === 'checkmate' ||
      endReason === 'noMoves' ||
      endReason === 'resign' ||
      endReason === 'perpetualCheck' ||
      endReason === 'timeout' ||
      endReason === 'abandoned')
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
  return (
    [t.mainSeconds, t.byoyomiSeconds, t.considerationCount ?? 0].every(
      (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0
    ) &&
    (t.counting === undefined || t.counting === 'stopwatch')
  )
}

function isCpuOpponent(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  const c = value as Record<string, unknown>
  return (
    (c.side === 'sente' || c.side === 'gote') &&
    [...ALL_LEVELS, LAST_LEVEL].some((level) => level === c.level) &&
    (c.style === null || CPU_STYLES.some((style) => style === c.style))
  )
}

/** いまの版の結果で、局面の数と合っているか */
function isAnalysis(value: unknown, moves: GameRecord['moves']): boolean {
  if (typeof value !== 'object' || value === null) return false
  const { version, evaluations } = value as Record<string, unknown>
  return (
    version === ANALYSIS_VERSION &&
    Array.isArray(evaluations) &&
    evaluations.length === (moves?.length ?? 0) + 1 &&
    evaluations.every(
      (e: unknown) =>
        typeof e === 'object' &&
        e !== null &&
        'score' in e &&
        typeof e.score === 'number' &&
        Math.abs(e.score) <= EVALUATION_LIMIT &&
        (!('mate' in e) || e.mate === 'sente' || e.mate === 'gote')
    )
  )
}

/** 形勢の結果は調べ直せるので、使えないときは記録ごと捨てずに、結果だけを外す */
function dropInvalidAnalysis(record: GameRecord): GameRecord {
  if (record.analysis === undefined || isAnalysis(record.analysis, record.moves)) return record
  return { ...record, analysis: undefined }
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
    (r.timeControl === undefined || isTimeControl(r.timeControl)) &&
    (r.handicap === undefined || isHandicap(r.handicap)) &&
    (r.cpu === undefined || isCpuOpponent(r.cpu)) &&
    (r.usedUndo === undefined || typeof r.usedUndo === 'boolean')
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

/** 保存データを読む。壊れた JSON はエラー、配列でない値は [] */
export function decodeRecords(raw: string): GameRecord[] {
  return parseArray(raw).filter(isGameRecord).map(dropInvalidAnalysis)
}

/** 旧 Vue 版の保存データを読む */
export function decodeLegacyRecords(raw: string): GameRecord[] {
  return parseArray(raw).map(fromLegacy).filter(isGameRecord)
}

export function encodeRecords(records: readonly GameRecord[]): string {
  return JSON.stringify(records)
}
