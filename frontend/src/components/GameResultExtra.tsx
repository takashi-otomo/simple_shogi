import type { NextOpponent } from '../domain/record/nextOpponent'
import type { AchievementId } from '../domain/record/types'
import { nextOpponentText } from '../presentation/achievementText'
import { EarnedAchievements } from './EarnedAchievements'

/** 結果のダイアログに差し込む、新しい達成と次の相手のすすめ */
export function GameResultExtra({
  earned,
  suggestion
}: {
  earned: readonly AchievementId[]
  suggestion: NextOpponent | null
}) {
  return (
    <>
      <EarnedAchievements ids={earned} />
      {suggestion && <p className="next-opponent">{nextOpponentText(suggestion)}</p>}
    </>
  )
}
