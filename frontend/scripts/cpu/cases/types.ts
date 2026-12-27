/** CPU の対局テストの型。考え方と使い方は docs/cpu-test-cases.md */
import type { TimeControl } from '../../../src/domain/clock/types'
import type { CpuLevel } from '../../../src/domain/cpu/levels'
import type { CpuStyle } from '../../../src/domain/cpu/style'
import type { Handicap } from '../../../src/domain/shogi/handicap'

/** 段階の番号か、遠くまで読む考え方の候補（deep-<調べる局面の数>+<試す変更>。まだ画面からは選べない） */
export type Contender = CpuLevel | `deep-${number}` | `deep-${number}+${string}`

/** 1 つのケースの前提。A の勝率を測る */
export interface Conditions {
  readonly a: Contender
  readonly b: Contender
  /** 駒落ち。A が上手になり、手番は入れ替えない。省略すると平手で、先手と後手を入れ替えて指す */
  readonly handicap?: Handicap
  /** 持ち時間。省略すると時間制限なし。段階どうしのときだけ使える */
  readonly time?: TimeControl
  /** 持ち時間を付ける側。省略すると両方 */
  readonly timeFor?: 'a'
  /** A だけに付ける戦法のクセ */
  readonly styleA?: CpuStyle
}

/** 合否の基準。空のケースは「観測」として、数字だけを残す */
export type Expectation =
  /** A の勝率（0〜1）がこの範囲に入る */
  | { readonly kind: 'rate'; readonly min?: number; readonly max?: number }
  /** 時間切れが 1 局もない */
  | { readonly kind: 'noTimeout' }

export interface TestCase {
  /** 保存するファイルの名前にも使う。英数字とハイフンだけ */
  readonly id: string
  readonly label: string
  readonly conditions: Conditions
  readonly games: number
  /** 対局する 2 つの段階（案を含む）。範囲を選んで手分けするのに使う */
  readonly levels?: readonly [low: number, high: number]
  readonly expect: readonly Expectation[]
}

export interface Suite {
  readonly id: string
  readonly title: string
  /** 何を確かめるか */
  readonly purpose: string
  /** 何を前提にしているか、結果をどう使うか */
  readonly premise: string
  readonly cases: readonly TestCase[]
  /** ケースの並びの順に A の勝率が下がるはずの、ケースの id のまとまり */
  readonly descending?: readonly (readonly string[])[]
}

export type GameEnd =
  'checkmate' | 'noMoves' | 'repetition' | 'perpetualCheck' | 'timeout' | 'maxPlies' | 'error'

export interface GameOutcome {
  /** 引き分けと、手数の上限・失敗は null */
  readonly winner: 'a' | 'b' | null
  readonly end: GameEnd
  readonly plies: number
  /** 1 手にかかった最大の時間（ミリ秒） */
  readonly slowestMs: Record<'a' | 'b', number>
  /** 失敗したときの、理由と指し手 */
  readonly error?: string
}

/** pass: 合格、fail: 不合格、undecided: 誤差が大きく判定できない、observed: 基準のない観測 */
export type Verdict = 'pass' | 'fail' | 'undecided' | 'observed'
