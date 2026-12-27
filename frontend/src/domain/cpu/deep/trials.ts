/**
 * 遠くまで読む探索で、強くなるかを試している変更。省略すると、どれも使わない。
 * 対局で確かめ、採用したら標準にしてここから消す（計画は docs/cpu-strength-plan.md）
 * - repetition: 対局で 1 度出ただけの局面に戻る手を、千日手とみなさない
 * - history: 良い手が見つかったとき、実際に読んだ手だけを減点する
 * - exchange: 取り合いの損得で、前の駒が動くまで後ろの駒を使わない
 * - checks: 王手の延長を、損をしない王手と、応手が 1 つだけの局面に絞る
 */
export const DEEP_TRIALS = ['repetition', 'history', 'exchange', 'checks'] as const
export type DeepTrial = (typeof DEEP_TRIALS)[number]

export const isDeepTrial = (text: string): text is DeepTrial =>
  DEEP_TRIALS.some((trial) => trial === text)
