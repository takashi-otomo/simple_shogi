/**
 * 撮影の計測の要約（戦法ガイドの検証 #40）。撮影の最後にログへ 1 行で出す。
 * 時間は撮影のたびに変わるので、ファイルには書き出さない（bot のコミットを増やさない）
 */
import type { Level as CheckLevel } from './checks'

export interface MetricsInput {
  shots: number
  failed: number
  elapsedMs: number
  /** 撮影した画像のファイルの大きさ（バイト） */
  imageBytes: number[]
  /** 画像ごとの指摘の段階 */
  findings: { level: CheckLevel }[][]
  /** 内容定義の手動調整（adjust）の件数 */
  adjustCount: number
}

export interface Metrics {
  shots: number
  failed: number
  seconds: number
  secondsPerShot: number
  totalMB: number
  averageKB: number
  flagged: number
  errors: number
  warnings: number
  recommends: number
  adjustCount: number
}

export function summarizeMetrics(input: MetricsInput): Metrics {
  const total = input.imageBytes.reduce((sum, bytes) => sum + bytes, 0)
  const all = input.findings.flat()
  const count = (level: CheckLevel) => all.filter((f) => f.level === level).length
  return {
    shots: input.shots,
    failed: input.failed,
    seconds: input.elapsedMs / 1000,
    secondsPerShot: input.shots > 0 ? input.elapsedMs / 1000 / input.shots : 0,
    totalMB: total / 1_000_000,
    averageKB: input.imageBytes.length > 0 ? total / 1000 / input.imageBytes.length : 0,
    flagged: input.findings.filter((f) => f.length > 0).length,
    errors: count('error'),
    warnings: count('warning'),
    recommends: count('recommend'),
    adjustCount: input.adjustCount
  }
}

export function formatMetrics(m: Metrics): string {
  return (
    `計測: ${m.shots} 枚（失敗 ${m.failed}）・撮影 ${m.seconds.toFixed(1)} 秒` +
    `（1 枚あたり ${m.secondsPerShot.toFixed(1)} 秒）・画像 ${m.totalMB.toFixed(1)} MB` +
    `（1 枚あたり ${Math.round(m.averageKB)} KB）・要確認 ${m.flagged} 枚` +
    `（エラー ${m.errors}・警告 ${m.warnings}・推奨 ${m.recommends}）・手動調整 ${m.adjustCount} 件`
  )
}
