/**
 * 読み上げの読みの辞書。字幕の文を、読み上げ用の文に置き換える。
 * 置き換えは配列の順に行うので、長い語を先に置く
 */
export const PRONUNCIATION: readonly (readonly [string, string])[] = [
  // 手番の記号は読まない
  ['▲', ''],
  ['△', ''],
  ['成ります', 'なります'],
  ['成る', 'なる']
]

/** 字幕の文を、読み上げ用の文に置き換える */

export function applyPronunciation(text: string): string {
  return PRONUNCIATION.reduce((acc, [from, to]) => acc.split(from).join(to), text)
}
