import { GUIDE_BADGE_POSITIONS, type GuideAnnotationAdjust } from './types'
import { GUIDE_PAD_MAX, GUIDE_PAD_MIN } from './config'

/** 注釈の手動調整（adjust）の値の誤りを、直し方が分かる文で返す（誤りがなければ空） */
export function adjustProblems(adjust: GuideAnnotationAdjust): string[] {
  const problems: string[] = []
  if (adjust.badge === undefined && adjust.pad === undefined) {
    return ['adjust に badge も pad もありません']
  }
  if (adjust.badge !== undefined && !GUIDE_BADGE_POSITIONS.includes(adjust.badge)) {
    problems.push(
      `adjust.badge '${adjust.badge}' は使えません（${GUIDE_BADGE_POSITIONS.join(', ')}）`
    )
  }
  if (adjust.pad !== undefined) {
    const sides = Object.entries(adjust.pad)
    if (sides.length === 0) problems.push('adjust.pad に辺がありません')
    for (const [side, value] of sides) {
      if (!Number.isInteger(value) || value < GUIDE_PAD_MIN || value > GUIDE_PAD_MAX) {
        problems.push(
          `adjust.pad.${side} は ${GUIDE_PAD_MIN}〜${GUIDE_PAD_MAX} の整数にしてください（${value}）`
        )
      }
    }
  }
  return problems
}
