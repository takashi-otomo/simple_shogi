/**
 * 遠くまで読む探索で、強くなるかを試している変更。省略すると、どれも使わない。
 * 対局で確かめ、採用したら標準にしてここから消す（計画は docs/cpu-strength-plan.md）
 *
 * 誤りの修正
 * - repetition: 対局で 1 度出ただけの局面に戻る手を、千日手とみなさない
 * - history: 良い手が見つかったとき、実際に読んだ手だけを減点する
 * - exchange: 取り合いの損得で、前の駒が動くまで後ろの駒を使わない
 *
 * 読んだ局面の表の使い回し
 * - retry: 詰まされる手を外して読み直すとき、直前の読みの表を使う
 * - carry: 次の手番にも表を引き継ぐ（retry を含む）
 *
 * 点の付け方
 * - hands: 玉の危なさを、攻める側の持ち駒が多いほど増やす
 * - generals: 自玉から遠い銀と成駒を減点しない
 * - escape: 攻められている玉の、逃げられるマスが少ないほど減点する
 * - place: 駒ごとに、よい位置とわるい位置の点を足す
 * - phase: 序盤は玉の位置を、終盤は玉の危なさを重くみる
 */
export const DEEP_TRIALS = [
  'repetition',
  'history',
  'exchange',
  'retry',
  'carry',
  'hands',
  'generals',
  'escape',
  'place',
  'phase'
] as const
export type DeepTrial = (typeof DEEP_TRIALS)[number]

export const isDeepTrial = (text: string): text is DeepTrial =>
  DEEP_TRIALS.some((trial) => trial === text)
