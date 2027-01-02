import type { GuideSpeed } from '../../application/ports/guideHelper'

/** ふつうの速さに対する、話す時間の倍率 */
export const SPEED_RATES: Record<Exclude<GuideSpeed, 'instant'>, number> = {
  slow: 1.6,
  normal: 1,
  fast: 0.5
}

export const SPEED_LABELS: Record<GuideSpeed, string> = {
  slow: 'ゆっくり',
  normal: 'ふつう',
  fast: 'はやい',
  instant: '一度に出す'
}
