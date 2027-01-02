/** 遊び方の名前と、選ぶ画面の短い説明 */
import type { PlayMode } from '../domain/settings/playMode'

export const PLAY_MODE_NAMES: Readonly<Record<PlayMode | 'tsume', string>> = {
  story: 'ストーリー',
  cpu: '対 CPU 戦',
  human: '対人戦',
  watch: '観戦',
  tsume: '詰将棋'
}

/**
 * @param beatenCount いまのストーリーで勝った人数
 * @param playsOnline 離れた人と指せる版か
 */
export function playModeGuide(
  mode: Exclude<PlayMode, 'story'> | 'tsume',
  beatenCount: number,
  playsOnline: boolean
): string {
  switch (mode) {
    case 'cpu':
      return beatenCount > 0
        ? `勝った相手 ${beatenCount} 人から選んで対局`
        : 'ストーリーで勝つと、その相手と指せる'
    case 'human':
      return playsOnline ? '近くの人とも、離れた人とも指せる' : 'この 1 台で 2 人で指す'
    case 'watch':
      return beatenCount > 0 ? 'CPU どうしの対局を見る' : 'ストーリーで 1 人に勝つと見られる'
    case 'tsume':
      return '何手で詰ませるか考えよう'
  }
}

/** ストーリーのボタンに出す進み具合。next は、まだ勝っていない次の相手の名前 */
export function storyGuide(beatenCount: number, next: string | null): string {
  if (next === null) return '全員に勝利・もう一度対局できます'
  return beatenCount === 0 ? `最初の相手：${next}` : `${beatenCount} 人に勝利・次の相手：${next}`
}
