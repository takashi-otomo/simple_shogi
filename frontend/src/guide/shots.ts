import { GUIDE } from './content'
import { GUIDE_TACTICS } from './tactics/content'
import { tacticSceneShot } from './steps'
import type { GuideShot } from './types'

/**
 * 撮影する静止画の一覧（遊び方、続けて戦法の順）。撮影・報告・検査はこの一覧を使う
 */
export function allGuideShots(): GuideShot[] {
  return [
    ...GUIDE.sections
      .flatMap((section) => section.steps)
      .flatMap((step) => (step.shot ? [step.shot] : [])),
    ...GUIDE_TACTICS.flatMap((tactic) =>
      tactic.scenes.map((scene) => tacticSceneShot(tactic, scene))
    )
  ]
}
