import type { GuideHelperId } from '../../application/ports/guideHelper'
import type { AchievementId, AchievementProgress } from '../../domain/record/types'
import { modelFiles } from '../three/models'
import { DEVIL_NAME } from '../three/names'

export type Achieved = AchievementProgress['achieved']

/** 達成すると現れる案内役 */
const REWARDS: readonly { id: GuideHelperId; name: string; needs: AchievementId }[] = [
  { id: 'devil', name: DEVIL_NAME, needs: 'win-level-10' }
]

/** 現れた案内役。モデルを差し込んで有効にしたビルドでなければ、だれも現れない */
export const arrivedHelpers = (achieved: Achieved) =>
  import.meta.env.VITE_GUIDE_3D === 'on'
    ? REWARDS.filter(({ id, needs }) => achieved[needs] !== undefined && modelFiles(id))
    : []
