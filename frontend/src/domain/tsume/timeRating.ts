/** 解いた時間の評価。決まりは docs/tsume-difficulty.md の「解いた時間の評価」 */
import type { TsumeLevel } from './types'

/** 段階ごとの目安の時間（ミリ秒） */
export const TARGET_MS: Readonly<Record<TsumeLevel, number>> = {
  1: 60_000,
  2: 60_000,
  3: 120_000,
  4: 60_000,
  5: 180_000
}

/** 優秀（目安の半分以内）・目安以内・目安超え */
export type TsumeRating = 'excellent' | 'within' | 'over'

export function rateSolvedTime(level: TsumeLevel, ms: number): TsumeRating {
  // 画面に出す 0.1 秒の単位で比べ、同じ表示の時間を違う評価にしない
  const shown = Math.floor(ms / 100) * 100
  if (shown * 2 <= TARGET_MS[level]) return 'excellent'
  return shown <= TARGET_MS[level] ? 'within' : 'over'
}
