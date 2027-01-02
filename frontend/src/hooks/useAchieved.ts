import { useMemo, useState } from 'react'
import type { AchievementRepository } from '../domain/record/achievementRepository'
import { emptyProgress } from '../domain/record/achievements'

/** 保存してある達成。返した achievements に保存すると、画面にもすぐに伝わる */
export function useAchieved(repository: AchievementRepository) {
  const [progress, setProgress] = useState(() => repository.load() ?? emptyProgress)
  const achievements = useMemo(
    (): AchievementRepository => ({
      load: () => repository.load(),
      save: (next) => {
        repository.save(next)
        setProgress(next)
      }
    }),
    [repository]
  )
  return { achieved: progress.achieved, achievements }
}
