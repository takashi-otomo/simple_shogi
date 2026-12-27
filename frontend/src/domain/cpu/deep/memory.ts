/** 読んだ局面の表の大きさ */
export const TABLE_SIZE = 1 << 19

/**
 * 読んだ局面の表。同じ局面を 2 度読まないために使う。
 * 手番をまたいで使うときは、CPU ごと・対局ごとに分ける（ほかの CPU の読みが混ざると、強さが変わる）
 */
export class SearchMemory {
  readonly high = new Int32Array(TABLE_SIZE)
  readonly move = new Int32Array(TABLE_SIZE)
  readonly score = new Int32Array(TABLE_SIZE)
  readonly depth = new Int8Array(TABLE_SIZE)
  /** 点の種類。0 なら空 */
  readonly kind = new Uint8Array(TABLE_SIZE)
  /** 何回目の手番で読んだか */
  readonly age = new Uint16Array(TABLE_SIZE)
  /** 点が千日手で決まったか。それまでの手順で変わるので、次の手番では使わない */
  readonly byCycle = new Uint8Array(TABLE_SIZE)
  now = 1

  clear(): void {
    this.kind.fill(0)
    this.now = 1
  }
}
