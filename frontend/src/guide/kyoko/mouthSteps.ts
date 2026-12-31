import { lerp } from '../helper/motion'
import { visemes, type MouthShape } from '../helper/visemes'

export interface MouthStep {
  shape: MouthShape
  seconds: number
  /** 口の開き（0 = 閉じる、1 = 開ききる） */
  open: number
}

/** 子音のときに残る口の開き。唇を合わせる音は 0、舌先の音は狭く、のどの音は広い */
const CONSONANTS: readonly (readonly [string, number])[] = [
  ['まみむめもばびぶべぼぱぴぷぺぽ', 0],
  ['さしすせそざじずぜぞつちふわ', 0.25],
  ['たてとだでど', 0.3],
  ['なにぬねの', 0.35],
  ['らりるれろやゆよ', 0.4],
  ['かきくけこがぎぐげご', 0.5],
  ['はひへほ', 0.6]
]
const TOP = 0.9
const LONG = 0.62

/** 開け閉めを穏やかにする。唇を合わせる音だけは、ほぼ閉じる */
const soften = (open: number) => (open < 0.1 ? 0.12 : lerp(open, 0.8, 0.5))

/** 読みがなを、口の形と開きの並びにする。母音だけでなく、子音のたびに少し閉じる */
export function mouthSteps(yomi: string): MouthStep[] {
  const out: MouthStep[] = []
  let before: MouthShape = 'n'
  for (const { shape, seconds, lipsShut, kana } of visemes(yomi)) {
    if (shape === 'n') {
      // 唇を合わせる音は、次の母音の形のまま、ほぼ閉じる
      if (!lipsShut) before = 'n'
      out.push({ shape, seconds, open: lipsShut ? soften(0) : 1 })
      continue
    }
    const close = CONSONANTS.find(([row]) => row.includes(kana))?.[1]
    if (close === undefined || close === 0) {
      out.push({ shape, seconds, open: soften(shape === before ? LONG : TOP) })
    } else {
      out.push({ shape, seconds: seconds * 0.4, open: soften(close) })
      out.push({ shape, seconds: seconds * 0.6, open: soften(TOP) })
    }
    before = shape
  }
  return out
}
