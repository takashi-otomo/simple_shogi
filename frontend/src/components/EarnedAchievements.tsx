import type { AchievementId } from '../domain/record/types'
import { achievementName } from '../presentation/achievementText'
import './Achievements.css'

/** 新しい達成の知らせ。無ければ何も描かない */
export function EarnedAchievements({ ids }: { ids: readonly AchievementId[] }) {
  if (ids.length === 0) return null
  return (
    <ul className="earned-achievements">
      {ids.map((id) => (
        <li key={id}>達成: {achievementName(id)}</li>
      ))}
    </ul>
  )
}
