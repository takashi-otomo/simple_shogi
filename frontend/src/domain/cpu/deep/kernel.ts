/**
 * 遠くまで読む探索の、時間のかかる部分を WebAssembly で動かす口（ソースは wasm/deep_search.rs）。
 * 答えは TypeScript の版と同じで、速さだけが違う。組み込まれていなければ、TypeScript の版で動く。
 * 用意は infrastructure/cpu/deepKernel.ts が行う
 */
import { LimitReached, type SearchLimits } from '../search'
import {
  HAND_HIGH,
  HAND_LOW,
  LINE,
  PIECE_HIGH,
  PIECE_LOW,
  SLIDES,
  STEPS,
  TURN_HIGH,
  TURN_LOW,
  type DeepBoard
} from './board'
import {
  ATTACK_NEAR_KING,
  BOARD_VALUES,
  EXCHANGE,
  GOLD_NEAR_KING,
  GUARD_NEAR_KING,
  HAND_VALUES,
  KING_PLACE,
  MOBILITY,
  OPEN_SQUARE,
  PROMOTION_GAIN,
  TEMPO,
  WEAK_SQUARE
} from './evaluate'
import { REDUCTIONS } from './search'

/** WebAssembly の側が出している関数 */
export interface KernelExports {
  readonly memory: { readonly buffer: ArrayBufferLike }
  input(): number
  load_tables(): number
  begin_search(maxNodes: number): void
  set_depth(depth: number): void
  allow_stop(): void
  make(move: number): void
  unmake(move: number): void
  read(depth: number, alpha: number, beta: number, inCheck: number): number
  nodes(): number
  is_late(): number
  is_stopped(): number
  find_mate(plies: number, maxNodes: number, hint: number): number
  mate_line(): number
}

/** これまでの局面の、見分ける値と王手の有無。rootIndex 個 */
interface PastKeys {
  readonly lows: readonly number[]
  readonly highs: readonly number[]
  readonly checks: readonly boolean[]
  readonly rootIndex: number
}

type Limits = Pick<SearchLimits, 'maxNodes' | 'isTimeUp'>

/** 最初の手の先を読む部分。上限か時間切れでやめたら LimitReached を投げる */
export interface KernelSearch {
  make(move: number): void
  unmake(move: number): void
  setDepth(depth: number): void
  /** ここからは、上限か時間切れで読むのをやめてよい */
  allowStop(): void
  read(depth: number, alpha: number, beta: number, inCheck: boolean): number
  isLate(): boolean
  nodes(): number
}

type MateAnswer =
  | { readonly kind: 'mate'; readonly moves: readonly number[]; readonly nodes: number }
  | { readonly kind: 'none' | 'unknown'; readonly nodes: number }

export interface DeepKernel {
  search(board: DeepBoard, past: PastKeys, limits: Limits): KernelSearch
  /** hint は先に試す手。なければ 0 */
  findMate(
    board: DeepBoard,
    limits: {
      readonly plies: number
      readonly maxNodes: number
      readonly isTimeUp?: () => boolean
    },
    hint: number
  ): MateAnswer
}

/** 詰みの読みで、WebAssembly の側の表（2 の 19 乗）があふれない局面の数 */
const MAX_MATE_NODES = 400_000
const MAX_INT = 0x7fffffff

/** 2 つの表を、交互に並べる */
const pairs = (low: Int32Array, high: Int32Array): number[] =>
  Array.from(low, (value, i) => [value, high[i]]).flat()

/** deep_search.rs の load_tables が読む順に並べた表 */
const tables = (): number[] => [
  ...STEPS,
  ...SLIDES,
  ...LINE,
  ...pairs(PIECE_LOW, PIECE_HIGH),
  ...pairs(HAND_LOW, HAND_HIGH),
  TURN_LOW,
  TURN_HIGH,
  ...REDUCTIONS.flat(),
  ...EXCHANGE,
  ...PROMOTION_GAIN,
  ...BOARD_VALUES,
  ...HAND_VALUES,
  ...KING_PLACE,
  ...ATTACK_NEAR_KING,
  ...GUARD_NEAR_KING,
  ...GOLD_NEAR_KING,
  MOBILITY,
  WEAK_SQUARE,
  OPEN_SQUARE,
  TEMPO
]

/**
 * WebAssembly を動かして、口を作る
 * @param instantiate 時間切れかを答える関数を渡すと、WebAssembly の側の関数を返す
 */
export function createDeepKernel(
  instantiate: (isTimeUp: () => number) => KernelExports
): DeepKernel {
  let isTimeUp: (() => boolean) | undefined
  const wasm = instantiate(() => (isTimeUp?.() ? 1 : 0))
  const write = (values: readonly number[]) =>
    new Int32Array(wasm.memory.buffer, wasm.input(), values.length).set(values)
  const boardOf = ({ cells, hands, kings, turn, low, high }: DeepBoard): number[] => [
    ...cells,
    ...hands,
    ...kings,
    turn,
    low,
    high
  ]

  const values = tables()
  write(values)
  if (wasm.load_tables() !== values.length) throw new Error('読みの核の版が合いません')

  return {
    search(board, { lows, highs, checks, rootIndex }, limits) {
      isTimeUp = limits.isTimeUp
      const past = Array.from({ length: rootIndex }, (_, i) => [
        lows[i],
        highs[i],
        checks[i] ? 1 : 0
      ])
      write([...boardOf(board), rootIndex, ...past.flat()])
      wasm.begin_search(Math.min(limits.maxNodes ?? MAX_INT, MAX_INT))
      return {
        make: (move) => wasm.make(move),
        unmake: (move) => wasm.unmake(move),
        setDepth: (depth) => wasm.set_depth(depth),
        allowStop: () => wasm.allow_stop(),
        read: (depth, alpha, beta, inCheck) => {
          const score = wasm.read(depth, alpha, beta, inCheck ? 1 : 0)
          if (wasm.is_stopped()) throw new LimitReached()
          return score
        },
        isLate: () => wasm.is_late() !== 0,
        nodes: () => wasm.nodes()
      }
    },
    findMate(board, limits, hint) {
      isTimeUp = limits.isTimeUp
      write(boardOf(board))
      const length = wasm.find_mate(limits.plies, limits.maxNodes, hint)
      const nodes = wasm.nodes()
      if (length <= 0) return { kind: length === 0 ? 'none' : 'unknown', nodes }
      const moves = Array.from(new Int32Array(wasm.memory.buffer, wasm.mate_line(), length))
      return { kind: 'mate', moves, nodes }
    }
  }
}

let current: DeepKernel | null = null

/** 使う口を替える。null なら、TypeScript の版で動かす */
export function setDeepKernel(kernel: DeepKernel | null): void {
  current = kernel
}

/** この条件の探索を任せられるなら、その口。試している変更は、TypeScript の版にだけある */
export const kernelFor = ({ trials, margin = 0 }: SearchLimits): DeepKernel | null =>
  trials?.length || !Number.isInteger(margin) ? null : current

export const mateKernelFor = (maxNodes: number): DeepKernel | null =>
  maxNodes <= MAX_MATE_NODES ? current : null
