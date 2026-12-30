/** 目標の達成の決まり。CPU との対局と、解いた詰将棋の数から決める */
import { CPU_LEVELS } from '../cpu/levels'
import { CPU_STYLES } from '../cpu/style'
import type { AchievementId, AchievementProgress, GameRecord } from './types'

export const TSUME_GOALS = [10, 30, 100] as const

export const ACHIEVEMENT_IDS: readonly AchievementId[] = [
  ...CPU_LEVELS.map((level) => `win-level-${level}` as const),
  'win-handicap-giver',
  'win-handicap-receiver',
  'win-all-styles',
  ...TSUME_GOALS.map((count) => `tsume-${count}` as const)
]

export const emptyProgress: AchievementProgress = { achieved: {}, styleWins: {} }

export interface AchievementResult {
  readonly progress: AchievementProgress
  /** 今回はじめて達成したもの */
  readonly earned: readonly AchievementId[]
}

/** 達成にする。達成済みなら時刻はそのままで、待ったなしで達成し直したときだけ待ったの印を外す */
function earn(
  { progress, earned }: AchievementResult,
  id: AchievementId,
  achievedAt: string,
  usedUndo: boolean
): AchievementResult {
  const previous = progress.achieved[id]
  if (previous && (usedUndo || !previous.usedUndo)) return { progress, earned }
  const next = previous ? { ...previous, usedUndo } : { achievedAt, usedUndo }
  return {
    progress: { ...progress, achieved: { ...progress.achieved, [id]: next } },
    earned: previous ? earned : [...earned, id]
  }
}

/** 終局した対局を加える。数えるのは、CPU との対局で人が勝ったときだけ */
export function addGame(progress: AchievementProgress, record: GameRecord): AchievementResult {
  const { cpu, winner, handicap, endedAt } = record
  let result: AchievementResult = { progress, earned: [] }
  if (!cpu || winner === null || winner === cpu.side) return result
  const usedUndo = record.usedUndo === true

  if (!handicap) {
    const level = CPU_LEVELS.find((each) => each === cpu.level)
    if (level) result = earn(result, `win-level-${level}`, endedAt, usedUndo)
  }
  // 駒を落とすのは上手（後手の側）。CPU が先手の側なら、人が上手
  else {
    const id = cpu.side === 'sente' ? 'win-handicap-giver' : 'win-handicap-receiver'
    result = earn(result, id, endedAt, usedUndo)
  }

  if (!cpu.style) return result
  const styleUsedUndo = usedUndo && (progress.styleWins[cpu.style]?.usedUndo ?? true)
  const styleWins = { ...progress.styleWins, [cpu.style]: { usedUndo: styleUsedUndo } }
  result = { ...result, progress: { ...result.progress, styleWins } }
  if (!CPU_STYLES.every((style) => styleWins[style])) return result
  return earn(
    result,
    'win-all-styles',
    endedAt,
    CPU_STYLES.some((style) => styleWins[style]?.usedUndo)
  )
}

/** 解いた詰将棋の問題の数を反映する */
export function addTsumeSolved(
  progress: AchievementProgress,
  solvedCount: number,
  achievedAt: string
): AchievementResult {
  return TSUME_GOALS.filter((goal) => solvedCount >= goal).reduce<AchievementResult>(
    (result, goal) => earn(result, `tsume-${goal}`, achievedAt, false),
    { progress, earned: [] }
  )
}

/**
 * これまでの記録から、さかのぼって達成にする。records は新しい順。
 * 詰将棋は解いた時刻が残っていないので、now を達成した時刻にする
 */
export function progressFromHistory(
  records: readonly GameRecord[],
  solvedCount: number,
  now: string
): AchievementProgress {
  const fromGames = records.reduceRight(
    (progress, record) => addGame(progress, record).progress,
    emptyProgress
  )
  return addTsumeSolved(fromGames, solvedCount, now).progress
}
