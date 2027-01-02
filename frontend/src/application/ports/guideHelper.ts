export const GUIDE_HELPER_IDS = ['itoha', 'kyoko', 'naru', 'witch', 'devil'] as const

/** 「遊び方」の案内役 */
export type GuideHelperId = (typeof GUIDE_HELPER_IDS)[number]

export const GUIDE_SPEEDS = ['slow', 'normal', 'fast', 'instant'] as const

/** 案内役の文字が流れる速さ。instant は、流さずに一度に出す */
export type GuideSpeed = (typeof GUIDE_SPEEDS)[number]

/** 選んだ案内役と、その設定の保存先 */
export interface GuideHelperRepository {
  /** 保存がない・読めないときは、イトハ */
  load(): GuideHelperId
  /** 保存できなくても例外を投げない */
  save(id: GuideHelperId): void
  /** 案内役を休ませているか。保存がない・読めないときは false */
  loadResting(): boolean
  /** 保存できなくても例外を投げない */
  saveResting(resting: boolean): void
  /** 文字の速さ。保存がない・読めないときは normal */
  loadSpeed(): GuideSpeed
  /** 保存できなくても例外を投げない */
  saveSpeed(speed: GuideSpeed): void
}
