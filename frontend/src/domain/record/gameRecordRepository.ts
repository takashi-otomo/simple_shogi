import type { GameRecord } from './types'

/** 対局履歴の保存先。どの操作も、操作したあとの一覧（新しい順）を返す */
export interface GameRecordRepository {
  load(): readonly GameRecord[]
  /** 先頭に足す。上限を超えた古い記録は捨てる */
  add(record: GameRecord): readonly GameRecord[]
  /** 同じ id の記録を置き換える。無ければ何も変えない */
  update(record: GameRecord): readonly GameRecord[]
  /** すべて置き換える。上限を超えた古い記録は捨てる */
  replaceAll(records: readonly GameRecord[]): readonly GameRecord[]
  remove(id: string): readonly GameRecord[]
  clear(): readonly GameRecord[]
}
