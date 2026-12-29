/** ストーリーの全員に勝った後に挑む「縛り」と、その条件（docs/story-challenges.md） */
import type { Handicap } from '../shogi/handicap'
import type { CpuLevel } from './levels'

/** quick は早指し、handicap は駒落ち。勝つと、その人物のバッジになる */
export type Challenge = 'quick' | 'handicap'

export const CHALLENGES: readonly Challenge[] = ['quick', 'handicap']

export const isChallenge = (value: unknown): value is Challenge =>
  CHALLENGES.some((challenge) => challenge === value)

/** 駒落ちの縛りで、人が落とす駒。相手が弱いほど多い */
export function challengeHandicap(level: CpuLevel): Handicap {
  if (level <= 5) return 'four'
  if (level <= 10) return 'two'
  return level <= 15 ? 'rook' : 'bishop'
}
