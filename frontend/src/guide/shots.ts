import { GUIDE } from './content'
import type { GuideShot } from './types'

/**
 * 撮影する静止画の一覧（ガイドに載る順）。撮影・報告・検査はこの一覧を使う。
 * 戦法のガイドを足したら、その画像もここに含める
 */
export function allGuideShots(): GuideShot[] {
  return GUIDE.sections
    .flatMap((section) => section.steps)
    .flatMap((step) => (step.shot ? [step.shot] : []))
}
