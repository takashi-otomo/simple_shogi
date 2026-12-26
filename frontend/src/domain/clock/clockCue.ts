/** 時間切れが近いことを知らせる決まり。前の残りと今の残りから、鳴らす音を決める */
import type { PlayerClockLimit } from './types'

/** 残りがこの秒数以下なら警告する */
export const WARNING_SECONDS = 10
/** 残りがこの秒数以下なら、1 秒ごとに知らせる */
export const COUNTDOWN_SECONDS = 5

export type ClockCue = 'tenSeconds' | 'countdown' | 'consideration'

/**
 * 時間切れまでの残り秒。まだ時間切れにならないとき（考慮時間が残っている、
 * 秒読みがある設定で持ち時間が残っている）は null
 */
export function secondsLeft({
  mainLeft,
  byoyomiLeft,
  inByoyomi,
  consideration
}: PlayerClockLimit): number | null {
  if (!inByoyomi) return byoyomiLeft === null ? mainLeft : null
  return consideration?.left ? null : (byoyomiLeft ?? 0)
}

/**
 * 鳴らす音。秒が飛んでも、今の秒の音だけを返す。
 * @param before 同じ手番で前に読んだ残り。手番で最初に読むときは null
 */
export function clockCue(
  before: PlayerClockLimit | null,
  after: PlayerClockLimit
): ClockCue | null {
  const started = after.consideration?.active ? before?.consideration : undefined
  if (started && after.consideration!.left < started.left) return 'consideration'

  const left = secondsLeft(after)
  if (left === null || (before && left === secondsLeft(before))) return null
  // 秒読み 10 秒の設定で、手番が来るたびに鳴らさない
  if (left === WARNING_SECONDS) return before && 'tenSeconds'
  return left > 0 && left <= COUNTDOWN_SECONDS ? 'countdown' : null
}
