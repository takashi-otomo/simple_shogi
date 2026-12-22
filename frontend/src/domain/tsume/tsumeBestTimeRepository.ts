import type { TsumeBestTimes } from './bestTimes'

/** 詰将棋の最短の時間の保存先 */
export interface TsumeBestTimeRepository {
  /** 保存がない・読めないときは空 */
  load(): TsumeBestTimes
  /** 保存できなくても例外を投げない */
  save(best: TsumeBestTimes): void
}
