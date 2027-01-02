/** 口の形。母音の 5 つと、閉じた口 */
export type MouthShape = 'a' | 'i' | 'u' | 'e' | 'o' | 'n'

export interface Viseme {
  shape: MouthShape
  seconds: number
  /** この形のもとになった、読みの 1 字。拗音は、前の大きい字 */
  kana: string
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
    if (kana === '、') out.push({ shape: 'n', seconds: 0.22, kana })
    else if (kana === '。') out.push({ shape: 'n', seconds: 0.42, kana })
    // のばす音: 「どう」の「う」は「お」、「せい」の「い」は「え」の口のまま
    else if (
      kana === 'ー' ||
      (kana === 'う' && before === 'o') ||
      (kana === 'い' && before === 'e')
    )
      out.push({ shape: before ?? 'n', seconds: 0.11, kana: 'ー' })
    else if (kana === 'ん' || kana === 'っ') out.push({ shape: 'n', seconds: 0.09, kana })
    else if (vowel) {
      const touchesLips = LIP_SOUNDS.includes(kana)
      const head = SMALL.includes(kana) ? out.pop()?.kana : undefined
      if (touchesLips) out.push({ shape: 'n', seconds: 0.06, kana, lipsShut: true })
      out.push({ shape: vowel, seconds: touchesLips ? 0.085 : 0.115, kana: head ?? kana })
    }
  }
  return out
}

/** 読みのうち、まだ話していない分。spoken は、話した時間の割合（0〜1） */
export function yomiAfter(yomi: string, spoken: number): string {
  const until = speechSeconds(yomi) * spoken
  let at = 0
  // 拗音と、唇を閉じる分の長さがあるので、先頭からの長さを毎回数え直す。0.001 は、足し算の誤差の分
  while (at < yomi.length && speechSeconds(yomi.slice(0, at)) < until - 0.001) at++
  return yomi.slice(at)
}

export const speechSeconds = (yomi: string): number =>
  visemes(yomi).reduce((sum, v) => sum + v.seconds, 0)
