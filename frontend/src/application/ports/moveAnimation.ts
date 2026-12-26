/** 駒を動かして見せるかどうかの設定の保存先 */
export interface MoveAnimationSettingRepository {
  /** 保存がない・読めないときは true（動かす） */
  load(): boolean
  /** 保存できなくても例外を投げない */
  save(enabled: boolean): void
}
