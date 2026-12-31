/** 読んだ局面の表の大きさ */
export const TABLE_SIZE = 1 << 19

/**
 * 詰み探しで、詰まないと分かった局面を覚える数の上限。これを超えたら、新しくは覚えない。
 * WebAssembly の版が TABLE_SIZE の表に収めるので、それより小さくする。レベル 20 までは、ここまで読まない
 */
export const MAX_SAFE_POSITIONS = 390_000

/**
 * 読んだ局面の表。同じ局面を 2 度読まないために使う。
 * 手番をまたいで使うときは、CPU ごと・対局ごとに分ける（ほかの CPU の読みが混ざると、強さが変わる）
 */
export class SearchMemory {
  readonly high: Int32Array
  readonly move: Int32Array
  readonly score: Int32Array
  readonly depth: Int8Array
  /** 点の種類。0 なら空 */
  readonly kind: Uint8Array
  /** 何回目の手番で読んだか */
  readonly age: Uint16Array
  /** 点が千日手で決まったか。それまでの手順で変わるので、次の手番では使わない */
  readonly byCycle: Uint8Array
  now = 1

  constructor(size = TABLE_SIZE) {
    this.high = new Int32Array(size)
    this.move = new Int32Array(size)
    this.score = new Int32Array(size)
    this.depth = new Int8Array(size)
    this.kind = new Uint8Array(size)
    this.age = new Uint16Array(size)
    this.byCycle = new Uint8Array(size)
  }

  clear(): void {
    this.kind.fill(0)
    this.now = 1
  }
}
