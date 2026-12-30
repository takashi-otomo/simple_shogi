/** 対局の遊び方。設定の「相手」と「対局のしかた」の組から決まる（#496） */
import type { GameSettings } from './types'

/** story は人物に順に勝ち進む。cpu と watch は、ストーリーで勝った相手だけを選ぶ */
export type PlayMode = 'story' | 'cpu' | 'human' | 'watch'

export const playModeOf = ({
  opponent,
  mode
}: Pick<GameSettings, 'opponent' | 'mode'>): PlayMode =>
  opponent !== 'cpu' ? opponent : mode === 'story' ? 'story' : 'cpu'

/** 遊び方だけを変える。ほかの遊び方で選んだ内容は残す */
export function withPlayMode(settings: GameSettings, play: PlayMode): GameSettings {
  if (play === 'story') return { ...settings, opponent: 'cpu', mode: 'story' }
  if (play === 'cpu') return { ...settings, opponent: 'cpu', mode: 'free' }
  return { ...settings, opponent: play }
}

/** ストーリーで 1 人以上に勝つまで始められない遊び方か */
export const needsWin = (play: PlayMode): boolean => play === 'cpu' || play === 'watch'
