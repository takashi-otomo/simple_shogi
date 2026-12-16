/**
 * 駒の読みの検査（#70）。駒の名前を文の中に置いて読み上げエンジンに読ませ、返ってきた読みが期待どおりかを確かめる。
 * 文字の置き換え（src/guide/pronunciation.ts）の単体テストだけでは、エンジンがどう読むかは分からないため。
 */

/** 駒の名前と、期待する読み（エンジンが返すカタカナ。記号なし）。成り駒と 1 字の成り駒（全・圭・杏）を含む */
export const PIECE_READINGS: readonly (readonly [string, string])[] = [
  ['王', 'オウ'],
  ['玉', 'ギョク'],
  ['王将', 'オウショウ'],
  ['玉将', 'ギョクショウ'],
  ['飛', 'ヒ'],
  ['飛車', 'ヒシャ'],
  ['角', 'カク'],
  ['角行', 'カクギョウ'],
  ['金', 'キン'],
  ['金将', 'キンショウ'],
  ['銀', 'ギン'],
  ['銀将', 'ギンショウ'],
  ['桂', 'ケイ'],
  ['桂馬', 'ケイマ'],
  ['香', 'キョウ'],
  ['香車', 'キョウシャ'],
  ['歩', 'フ'],
  ['歩兵', 'フヒョウ'],
  // 成り駒
  ['龍', 'リュウ'],
  ['竜', 'リュウ'],
  ['龍王', 'リュウオウ'],
  ['竜王', 'リュウオウ'],
  ['馬', 'ウマ'],
  ['龍馬', 'リュウマ'],
  ['竜馬', 'リュウマ'],
  ['成銀', 'ナリギン'],
  ['成桂', 'ナリケイ'],
  ['成香', 'ナリキョウ'],
  ['と', 'ト'],
  ['と金', 'トキン'],
  // 盤に 1 字で出す成り駒（「全」は辞書で置き換えられないので除く。ガイドの文では「成銀」と書く）
  ['圭', 'ナリケイ'],
  ['杏', 'ナリキョウ']
]

/** エンジンの読み（AquesTalk 風の記法）から、アクセント・句の区切り・無声化・読点を除く */
export function toPlainKana(kana: string): string {
  return kana.replace(/['/_、]/g, '')
}

export interface ReadingFrame {
  /** 読ませる文（字幕の文。読み上げのときは読みの辞書で置き換える） */
  text: string
  /** 期待する読み（記号なしのカタカナ） */
  expected: string
}

/** 駒の名前を 2 通りの文に置く（文の頭と、「の」のあと。前後の語で読みが変わることがあるため） */
export function readingFrames(term: string, kana: string): ReadingFrame[] {
  return [
    { text: `${term}を動かします。`, expected: `${kana}オウゴカシマス` },
    { text: `２六の先手の${term}です。`, expected: `ニイロクノセンテノ${kana}デス` }
  ]
}

const O_ROW = 'オコソトノホモヨロヲゴゾドボポョォ'
const E_ROW = 'エケセテネヘメレゲゼデベペェ'

/**
 * 伸ばす音を発音どおりの形にそろえる（エンジンは「オウ」を「オオ」、「ケイ」を「ケエ」と返す）。
 * オ段の後の「ウ」を「オ」に、エ段の後の「イ」を「エ」にする
 */
export function toPhonetic(kana: string): string {
  return [...kana]
    .map((c, i, all) => {
      const prev = all[i - 1] ?? ''
      if (c === 'ウ' && O_ROW.includes(prev)) return 'オ'
      if (c === 'イ' && E_ROW.includes(prev)) return 'エ'
      return c
    })
    .join('')
}

/** エンジンの読みが期待どおりなら null、違えば理由 */
export function readingProblem(frame: ReadingFrame, engineKana: string): string | null {
  const actual = toPlainKana(engineKana)
  return toPhonetic(actual) === toPhonetic(frame.expected)
    ? null
    : `「${frame.text}」の読みが違います（期待: ${frame.expected}、エンジン: ${actual}）`
}

const KANA_DIGITS = ['イチ', 'ニ', 'サン', 'ヨン', 'ゴ', 'ロク', 'ナナ', 'ハチ', 'キュウ']

/** 81 マスを「<マス>の歩です。」に置く。筋の 1 音の数字（２・５）は伸ばして読む（「ニイゴ」） */
export function squareFrames(): ReadingFrame[] {
  return [...'１２３４５６７８９'].flatMap((file, f) =>
    [...'一二三四五六七八九'].map((rank, r) => {
      const fileKana =
        KANA_DIGITS[f].length === 1 ? `${KANA_DIGITS[f]}${f === 1 ? 'イ' : 'オ'}` : KANA_DIGITS[f]
      return { text: `${file}${rank}の歩です。`, expected: `${fileKana}${KANA_DIGITS[r]}ノフデス` }
    })
  )
}

/** 数字を含む言い回しと、期待する読み（「N筋」の 9 つと、数え方の音の変わり） */
const TERM_READINGS: readonly (readonly [string, string])[] = [
  ...[...'１２３４５６７８９'].map((file, f) => [`${file}筋`, `${KANA_DIGITS[f]}スジ`] as const),
  ['1 手', 'イッテ'],
  ['1 件', 'イッケン'],
  ['10 件', 'ジュッケン'],
  ['100 件', 'ヒャッケン'],
  ['3 段', 'サンダン'],
  ['4 回', 'ヨンカイ']
]

/** 数字を含む言い回しを「<言い回し>です。」に置く */
export function termFrames(): ReadingFrame[] {
  return TERM_READINGS.map(([term, kana]) => ({ text: `${term}です。`, expected: `${kana}デス` }))
}
