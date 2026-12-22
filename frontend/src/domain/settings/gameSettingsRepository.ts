import type { GameSettings } from '../types'

/** 対局の設定の保存先 */
export interface GameSettingsRepository {
  /** 保存がない・読めないときは既定の設定 */
  load(): GameSettings
  /** 保存できなくても例外を投げない */
  save(settings: GameSettings): void
}
