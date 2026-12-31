/** 口の形。母音の 5 つと、閉じた口 */
export type MouthShape = 'a' | 'i' | 'u' | 'e' | 'o' | 'n'

export interface Viseme {
  shape: MouthShape
  seconds: number
  /** ま・ば・ぱ行の前に、唇を閉じきる */
  lipsShut?: boolean
}

const ROWS: [MouthShape, string][] = [
  ['a', 'あかさたなはまやらわがざだばぱぁゃ'],
  ['i', 'いきしちにひみりぎじぢびぴぃ'],
  ['u', 'うくすつぬふむゆるぐずづぶぷぅゅ'],
  ['e', 'えけせてねへめれげぜでべぺぇ'],
  ['o', 'おこそとのほもよろをごぞどぼぽぉょ']
]
const LIP_SOUNDS = 'まみむめもばびぶべぼぱぴぷぺぽ'
const SMALL = 'ゃゅょぁぃぅぇぉ'

/** 読みがなを、口の形と長さの並びにする */
export function visemes(yomi: string): Viseme[] {
  const out: Viseme[] = []
  for (const kana of yomi) {
    const before = out.at(-1)?.shape
    const vowel = ROWS.find(([, row]) => row.includes(kana))?.[0]
    if (kana === '、') out.push({ shape: 'n', seconds: 0.22 })
    else if (kana === '。') out.push({ shape: 'n', seconds: 0.42 })
    // のばす音: 「どう」の「う」は「お」、「せい」の「い」は「え」の口のまま
    else if (
      kana === 'ー' ||
      (kana === 'う' && before === 'o') ||
      (kana === 'い' && before === 'e')
    )
      out.push({ shape: before ?? 'n', seconds: 0.11 })
    else if (kana === 'ん' || kana === 'っ') out.push({ shape: 'n', seconds: 0.09 })
    else if (vowel) {
      const touchesLips = LIP_SOUNDS.includes(kana)
      if (SMALL.includes(kana)) out.pop()
      if (touchesLips) out.push({ shape: 'n', seconds: 0.06, lipsShut: true })
      out.push({ shape: vowel, seconds: touchesLips ? 0.085 : 0.115 })
    }
  }
  return out
}

export const speechSeconds = (yomi: string): number =>
  visemes(yomi).reduce((sum, v) => sum + v.seconds, 0)
