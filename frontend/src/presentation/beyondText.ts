/** レベル 20 の先の相手の、画面の文（docs/story-challenges.md の 5 章） */
import { WINS_NEEDED } from '../domain/record/beyond'
import type { Mission } from './challengeText'

export const UNKNOWN_NAME = '？？？'

const TOSS = '振り駒で先手と後手を決めます。'

/** 平手で挑むときのミッション。縛りのミッションは、町の相手と同じ */
export const BEYOND_MISSION: Mission = {
  title: '平手で勝つ',
  lines: [`時間制限はありません。使った時間を記録します。${TOSS}`, '待ったは使えません。']
}

export const LAST_MISSION: Mission = {
  title: `平手で、続けて ${WINS_NEEDED} 回勝つ`,
  lines: [
    `毎局、${TOSS}時間制限はなく、待ったは使えません。`,
    '負けると、連勝は 0 に戻ります。途中でやめた対局も負けになります。引き分けでは変わりません。',
    '続きは、別の日にも指せます。'
  ]
}

/** 設定の画面の、いまの連勝。まだなら、何も書かない */
export const streakText = (streak: number): readonly [string, string] | null =>
  streak <= 0
    ? null
    : streak < WINS_NEEDED
      ? [`${streak} 連勝中`, `あと ${WINS_NEEDED - streak} 勝`]
      : [`続けて ${WINS_NEEDED} 回勝ちました`, '名人になりました。']

/** まだ話が残っていることだけを伝える。いくつあるか、どう聞くかは書かない */
export const MORE_TO_HEAR = 'まだ、聞いていない話があるようです。'

export const heardText = (name: string): string =>
  `${name}の話が増えました。「遊び方」の「人物」で読めます。`

export type Outcome = 'win' | 'draw' | 'lose'

export function streakResultText(
  streak: number,
  outcome: Outcome
): readonly [title: string, detail: string] {
  if (outcome === 'lose') {
    return ['連勝は 0 に戻りました', `続けて ${WINS_NEEDED} 回勝つと、達成です。`]
  }
  if (streak >= WINS_NEEDED) return [`続けて ${WINS_NEEDED} 回勝ちました`, '名人になりました。']
  const rest = `あと ${WINS_NEEDED - streak} 勝です。`
  if (streak === 0) return ['連勝は 0 のままです', rest]
  return [outcome === 'draw' ? `${streak} 連勝のままです` : `${streak} 連勝中`, rest]
}

/** 最後の相手に、続けて挑むボタン */
export const nextGameText = (streak: number, outcome: Outcome): string =>
  outcome === 'win' ? `${streak + 1} 局目を始める` : 'もう一度挑む'
