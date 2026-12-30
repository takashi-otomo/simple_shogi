import type { StoryId } from '../../domain/cpu/character'
import type { EndReason } from '../../domain/game/types'
import type { Handicap } from '../../domain/shogi/handicap'
import type { PlayMode } from '../../domain/settings/playMode'

/** 対局の種類。名前・棋譜・指し手は入れない */
export interface GameUsage {
  play_mode: PlayMode | 'online'
  story?: StoryId
  /** CPU の人物の id。人の名前ではない */
  character?: string
  level?: number
  handicap: Handicap | 'none'
  time_limit: boolean
}

/** 使われ方の出来事。ここに書いたものだけを送る。足すときは、アプリの中の説明も直す */
export type UsageEvent =
  | { name: 'mode_select'; params: { play_mode: PlayMode | 'tsume' } }
  | { name: 'game_start'; params: GameUsage }
  | {
      name: 'game_end'
      params: GameUsage & {
        outcome: 'win' | 'lose' | 'draw' | 'none'
        reason: EndReason
        moves: number
      }
    }
  /** 終局の前に、対局をやめた */
  | { name: 'game_leave'; params: GameUsage & { moves: number } }
  /** ストーリーで、はじめて届いた段。step の名前は domain/record/storyProgress.ts の reachedSteps */
  | { name: 'story_step'; params: { story: StoryId; step: string } }
  | { name: 'tsume_start'; params: { problem: string; moves: number } }
  | {
      name: 'tsume_solve'
      params: { problem: string; moves: number; hints: number; seconds: number }
    }
  | { name: 'guide_open'; params: Record<string, never> }
  | { name: 'replay_open'; params: Record<string, never> }

/** 使われ方の記録先 */
export interface UsageReporter {
  /** 外へ送るか。アプリの中の説明を、これに合わせる */
  enabled: boolean
  report(event: UsageEvent): void
}
