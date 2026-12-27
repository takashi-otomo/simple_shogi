/** 達成の読み込みと、対局や詰将棋の結果を加えて保存する流れ */
import type { AchievementRepository } from '../domain/record/achievementRepository'
import {
  addGame,
  addTsumeSolved,
  emptyProgress,
  progressFromHistory,
  type AchievementResult
} from '../domain/record/achievements'
import type { AchievementId, AchievementProgress, GameRecord } from '../domain/record/types'
import type { TsumeBestTimes } from '../domain/tsume/bestTimes'
import type { Clock } from './ports/clock'

/**
 * 保存してある達成を返す。まだ保存が無ければ、対局履歴と詰将棋の記録から一度だけさかのぼって保存する。
 * いま終わった対局を履歴に足す前に、一度呼んでおく（先に足すと、知らせずに達成になる）
 */
export function loadAchievements({
  achievements,
  records,
  tsumeBestTimes,
  clock
}: {
  achievements: AchievementRepository
  records: { load(): readonly GameRecord[] }
  tsumeBestTimes: { load(): TsumeBestTimes }
  clock: Clock
}): AchievementProgress {
  const stored = achievements.load()
  if (stored) return stored
  const progress = progressFromHistory(
    records.load(),
    Object.keys(tsumeBestTimes.load()).length,
    clock.now().toISOString()
  )
  achievements.save(progress)
  return progress
}

function award(
  achievements: AchievementRepository,
  add: (progress: AchievementProgress) => AchievementResult
): readonly AchievementId[] {
  const { progress, earned } = add(achievements.load() ?? emptyProgress)
  achievements.save(progress)
  return earned
}

/** 終局した対局を加え、今回はじめて達成したものを返す */
export const awardGame = (
  achievements: AchievementRepository,
  record: GameRecord
): readonly AchievementId[] => award(achievements, (progress) => addGame(progress, record))

/** 解いた詰将棋の数を反映し、今回はじめて達成したものを返す */
export const awardTsume = (
  achievements: AchievementRepository,
  solvedCount: number,
  now: Date
): readonly AchievementId[] =>
  award(achievements, (progress) => addTsumeSolved(progress, solvedCount, now.toISOString()))
