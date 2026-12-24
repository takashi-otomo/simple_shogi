/** 盤に利きの数を表示するかどうかの設定の保存先 */
export interface AttackDisplaySettingRepository {
  /** 保存がない・読めないときは false（表示しない） */
  load(): boolean
  /** 保存できなくても例外を投げない */
  save(shown: boolean): void
}
