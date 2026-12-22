/** 音の種類: 駒を指した音と、王手の音 */
export type SoundKind = 'move' | 'check'

export interface SoundPlayer {
  /** 音を鳴らす。音が出せない環境でも例外を投げない */
  play(kind: SoundKind): void
}

/** 音を鳴らすかどうかの設定の保存先 */
export interface SoundSettingRepository {
  /** 保存がない・読めないときは true（音あり） */
  load(): boolean
  /** 保存できなくても例外を投げない */
  save(enabled: boolean): void
}
