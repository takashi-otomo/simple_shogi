import type { GameRecord } from '../types'

/** 対局履歴の保存先。どの操作も、操作したあとの一覧（新しい順）を返す */
export interface GameRecordRepository {
  load(): GameRecord[]
  /** 先頭に足す。上限を超えた古い記録は捨てる */
  add(record: GameRecord): GameRecord[]
  /** すべて置き換える。上限を超えた古い記録は捨てる */
  replaceAll(records: readonly GameRecord[]): GameRecord[]
  remove(id: string): GameRecord[]
  clear(): GameRecord[]
}
