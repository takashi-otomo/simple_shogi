/** 対局の型 */

export type GameStatus = 'idle' | 'playing' | 'finished'

/**
 * 終局理由
 * - checkmate: 詰み / resign: 投了
 * - repetition: 千日手（同一局面 4 回）で引き分け。winner は null
 * - perpetualCheck: 連続王手の千日手。王手をかけ続けた側の反則負け
 * - noMoves: 王手ではないが、指せる手がない（駒落ちの上手で起きる）。指せない側の負け
 * - timeout: 時間切れ。持ち時間（と秒読み）を使い切った側の負け
 * - abandoned: オンラインの対局で、手番の側の通信が切れたままなので、相手が勝ちにした
 * - moveLimit: オンラインの対局で、手数の上限までに決着がつかず引き分け。winner は null
 * - stopped: オンラインの対局を、運営が終わらせた。勝敗なし。winner は null
 */
export type EndReason =
  | 'checkmate'
  | 'noMoves'
  | 'resign'
  | 'repetition'
  | 'perpetualCheck'
  | 'timeout'
  | 'abandoned'
  | 'moveLimit'
  | 'stopped'
