import type { ClockCue } from '../../domain/clock/clockCue'

/** 音の種類: 駒を指した音、王手の音、口上の文字の音、時間切れが近いことを知らせる音 */
export type SoundKind = 'move' | 'check' | 'letter' | ClockCue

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
