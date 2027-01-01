export const GUIDE_HELPER_IDS = ['itoha', 'kyoko', 'fullbody'] as const

/** 「遊び方」の案内役 */
export type GuideHelperId = (typeof GUIDE_HELPER_IDS)[number]

/** 選んだ案内役の保存先 */
export interface GuideHelperRepository {
  /** 保存がない・読めないときは、イトハ */
  load(): GuideHelperId
  /** 保存できなくても例外を投げない */
  save(id: GuideHelperId): void
  /** 案内役を休ませているか。保存がない・読めないときは false */
  loadResting(): boolean
  /** 保存できなくても例外を投げない */
  saveResting(resting: boolean): void
}
