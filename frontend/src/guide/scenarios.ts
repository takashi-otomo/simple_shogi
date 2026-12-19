/**
 * 撮影用に画面を再現するシナリオ。
 * GameState は手で組み立てず、実際の指し手を gameReducer に通して作る。
 */
import { createInitialGameState, gameReducer } from '../domain/game'
import type {
  EndReason,
  GameAction,
  GameRecord,
  GameSettings,
  GameState,
  HandPieceType,
  Player,
  Square
} from '../domain/types'
import { TACTIC_MOVES, type TacticId } from './tactics/sequences'
import type { GuideScenario, ScenarioName } from './types'

/** 符号の筋と段（例: '76' = ７六）をマスにする */
function square(code: string): Square {
  return { row: Number(code[1]) - 1, col: 9 - Number(code[0]) }
}

/**
 * 1 手の指定。
 * '7776' = ７七から７六へ、末尾の '+' は成る、'=' は成らない、'bishop*95' は持ち駒を打つ
 */
type MoveCode = string

function apply(state: GameState, actions: GameAction[], code: MoveCode): GameState {
  const next = actions.reduce(gameReducer, state)
  // 指し手の指定を間違えたまま撮影しないようにする
  if (next === state || next.kifu.length === state.kifu.length) {
    throw new Error(`指せない手です: ${code}`)
  }
  return next
}

function play(state: GameState, code: MoveCode): GameState {
  const drop = code.split('*')
  if (drop.length === 2) {
    return apply(
      state,
      [
        { type: 'SELECT_HAND', pieceType: drop[0] as HandPieceType },
        { type: 'SELECT_SQUARE', square: square(drop[1]) }
      ],
      code
    )
  }
  const actions: GameAction[] = [
    { type: 'SELECT_SQUARE', square: square(code.slice(0, 2)) },
    { type: 'SELECT_SQUARE', square: square(code.slice(2, 4)) }
  ]
  if (code.length === 5) actions.push({ type: 'CHOOSE_PROMOTION', promote: code[4] === '+' })
  return apply(state, actions, code)
}

const started = (): GameState => gameReducer(createInitialGameState(), { type: 'START' })

const after = (...codes: MoveCode[]): GameState => codes.reduce(play, started())

/** ▲７六歩 △３四歩 */
const opening = (): GameState => after('7776', '3334')

const selectBishop = (): GameState =>
  gameReducer(opening(), { type: 'SELECT_SQUARE', square: square('88') })

/** ▲７六歩 △３四歩 ▲２二角成 △同銀 まで。先手の駒台に角がある */
const dropReady = (): GameState => after('7776', '3334', '8822+', '3122')

/** シナリオが作る画面の状態。settings があれば、対局の設定として保存してから表示する */
export interface ScenarioState {
  game: GameState
  history: GameRecord[]
  settings?: GameSettings
}

const scene = (game: GameState): ScenarioState => ({
  game,
  history: []
})

/** 持ち時間 10 分・秒読み 30 秒、対局者名ありの設定（対局の設定の説明に使う） */
export const TIMED_SETTINGS: GameSettings = {
  players: { sente: '山田', gote: '佐藤' },
  timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }
}

/** ▲７六歩 △６二銀 ▲４四角 △５四歩 ▲６二角不成 △５二玉 ▲５三銀打 までの詰み */
const CHECKMATE_MOVES: MoveCode[] = ['7776', '7162', '8844', '5354', '4462=', '5152', 'silver*53']

/** 飛車を往復して初期局面に戻る 4 手 */
const ROOK_SHUFFLE: MoveCode[] = ['2848', '8262', '4828', '6282']

type RecordRow = [day: number, Player | null, EndReason, moves: number, sente: number, gote: number]

/** 新しい順 */
const HISTORY_ROWS: RecordRow[] = [
  // 最新の 1 局だけ指し手を持つ（再生と棋譜の書き出しの撮影に使う）。checkmate のシナリオと同じ手順
  [12, 'sente', 'checkmate', 7, 45, 38],
  [11, 'gote', 'resign', 64, 280, 311],
  [10, null, 'repetition', 96, 512, 498],
  [9, 'sente', 'resign', 53, 221, 246],
  [8, 'gote', 'checkmate', 102, 633, 587],
  [7, 'sente', 'perpetualCheck', 78, 390, 441],
  [6, 'sente', 'checkmate', 71, 345, 298],
  [5, 'gote', 'resign', 48, 190, 205],
  [4, 'sente', 'checkmate', 93, 476, 520],
  [3, 'gote', 'checkmate', 110, 702, 655],
  [2, 'sente', 'resign', 39, 150, 162],
  [1, 'gote', 'resign', 58, 260, 274]
]

function historyRecords(): GameRecord[] {
  return HISTORY_ROWS.map(([day, winner, endReason, totalMoves, senteSeconds, goteSeconds]) => {
    const elapsedSeconds = senteSeconds + goteSeconds
    const start = Date.UTC(2026, 11, day, 11, 0, 0)
    return {
      id: `guide_${day}`,
      startedAt: new Date(start).toISOString(),
      endedAt: new Date(start + elapsedSeconds * 1000).toISOString(),
      winner,
      endReason,
      totalMoves,
      elapsedSeconds,
      senteSeconds,
      goteSeconds,
      ...(day === 12 ? { moves: [...CHECKMATE_MOVES] } : {})
    }
  })
}

export const SCENARIOS: Record<ScenarioName, () => ScenarioState> = {
  start: () => scene(createInitialGameState()),
  playing: () => scene(opening()),
  'select-piece': () => scene(selectBishop()),
  // 先手の駒台に角がある局面（まだ選んでいない）
  'drop-ready': () => scene(dropReady()),
  drop: () => scene(gameReducer(dropReady(), { type: 'SELECT_HAND', pieceType: 'bishop' })),
  check: () => scene(after('7776', '3334', '8822+', '3122', '3948', 'bishop*95')),
  promotion: () =>
    scene(gameReducer(selectBishop(), { type: 'SELECT_SQUARE', square: square('22') })),
  'forced-promotion': () =>
    scene(
      after(
        '2726',
        '9394',
        '2625',
        '9495',
        '2524',
        '6364',
        '2423=',
        '1314',
        '2322=',
        '7374',
        '2221'
      )
    ),
  // ▲７六歩 △６二銀 ▲４四角 △５四歩 ▲６二角不成 △５二玉 ▲５三銀打 までの詰み
  checkmate: () => scene(after(...CHECKMATE_MOVES)),
  'resign-confirm': () => scene(opening()),
  // 同じ手順を 3 回繰り返すと、開始局面が 4 回現れる
  repetition: () => scene(after(...ROOK_SHUFFLE, ...ROOK_SHUFFLE, ...ROOK_SHUFFLE)),
  history: () => ({ game: started(), history: historyRecords() }),
  // 開始のダイアログに、保存した設定（名前・持ち時間・秒読み）が入っている
  'start-settings': () => ({ ...scene(createInitialGameState()), settings: TIMED_SETTINGS }),
  // 持ち時間と秒読みのある対局の途中
  timed: () => ({ ...scene(opening()), settings: TIMED_SETTINGS }),
  // 先手（山田）が持ち時間を使い切って終局した
  timeout: () => ({
    ...scene(gameReducer(opening(), { type: 'TIMEOUT', loser: 'sente' })),
    settings: TIMED_SETTINGS
  })
}

/** 戦法の指し手の列の先頭 ply 手を指した局面。手数が範囲外・指せない手があればエラー */
export function tacticGame(moves: readonly string[], ply: number): GameState {
  // 0 手目は初期配置（戦法の動画の開始の局面）
  if (!Number.isInteger(ply) || ply < 0 || ply > moves.length) {
    throw new Error(`手数が範囲外です: ${ply}（0〜${moves.length}）`)
  }
  return moves.slice(0, ply).reduce(play, started())
}

/** 'tactic:<id>:<ply>' を分ける。戦法の名前でなければ null（手数の範囲は見ない） */
export function parseTacticScenario(name: string): { id: TacticId; ply: number } | null {
  const match = /^tactic:([a-z-]+):(\d+)$/.exec(name)
  if (!match || !Object.hasOwn(TACTIC_MOVES, match[1])) return null
  return { id: match[1] as TacticId, ply: Number(match[2]) }
}

/** シナリオの名前から、撮影・表示する画面の状態を作る */
export function buildScenario(name: GuideScenario): ScenarioState {
  const tactic = parseTacticScenario(name)
  if (tactic) return scene(tacticGame(TACTIC_MOVES[tactic.id], tactic.ply))
  if (!Object.hasOwn(SCENARIOS, name)) throw new Error(`不明なシナリオです: ${name}`)
  return SCENARIOS[name as ScenarioName]()
}
