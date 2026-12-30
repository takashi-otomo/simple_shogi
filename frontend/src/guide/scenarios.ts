/**
 * 撮影用に画面を再現するシナリオ。
 * 対局は手で組み立てず、実際の指し手を順に指して作る。
 */
import {
  createGameSession,
  gameSessionReducer,
  playInSession,
  type GameSession
} from '../application/gameSession'
import { ANALYSIS_VERSION, type GameAnalysis } from '../domain/cpu/analysis'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { parseMoveCode } from '../domain/shogi/moveCode'
import { parseSquare } from '../domain/shogi/square'
import type { EndReason } from '../domain/game/types'
import type { GameRecord } from '../domain/record/types'
import { beatenUpTo, type StoryWins } from '../domain/record/storyProgress'
import { STORIES } from '../domain/cpu/story'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import type { GameSettings } from '../domain/settings/types'
import type { Player } from '../domain/shogi/types'
import { TACTIC_MOVES, type TacticId } from './tactics/sequences'
import type { GuideScenario, ScenarioName } from './types'

/** 1 手の指定（形式は domain/shogi/moveCode.ts）。成りを選べる手には '+' か '=' が要る */
type MoveCode = string

function play(session: GameSession, code: MoveCode): GameSession {
  const result = playInSession(session, parseMoveCode(code))
  // 指し手の指定を間違えたまま撮影しないようにする
  if (!result.ok) throw new Error(`指せない手です: ${code}`)
  return result.session
}

const started = (): GameSession => gameSessionReducer(createGameSession(), { type: 'START' })

const after = (...codes: MoveCode[]): GameSession => codes.reduce(play, started())

/** ▲７六歩 △３四歩 */
const opening = (): GameSession => after('7776', '3334')

const selectBishop = (): GameSession =>
  gameSessionReducer(opening(), { type: 'SELECT_SQUARE', square: parseSquare('88') })

/** ▲７六歩 △３四歩 ▲２二角成 △同銀 まで。先手の駒台に角がある */
const dropReady = (): GameSession => after('7776', '3334', '8822+', '3122')

/** シナリオが作る画面の状態。settings があれば、対局の設定として保存してから表示する */
export interface ScenarioState {
  session: GameSession
  history: readonly GameRecord[]
  settings?: GameSettings
  /** あれば、ストーリーの進みとして保存してから表示する */
  wins?: StoryWins
}

const scene = (session: GameSession): ScenarioState => ({
  session,
  history: []
})

/** 持ち時間 10 分・秒読み 30 秒・考慮時間 10 回、対局者名ありの設定（対局の設定の説明に使う） */
export const TIMED_SETTINGS: GameSettings = {
  ...DEFAULT_SETTINGS,
  players: { sente: '山田', gote: '佐藤' },
  timeControl: { mainSeconds: 600, byoyomiSeconds: 30, considerationCount: 10 }
}

/** CPU と対局する設定 */
const CPU_SETTINGS: GameSettings = {
  ...DEFAULT_SETTINGS,
  opponent: 'cpu',
  cpu: { ...DEFAULT_SETTINGS.cpu, character: 'ginta', humanName: '山田' }
}

/** ▲７六歩 △６二銀 ▲４四角 △５四歩 ▲６二角不成 △５二玉 ▲５三銀打 までの詰み */
const CHECKMATE_MOVES: MoveCode[] = ['7776', '7162', '8844', '5354', '4462=', '5152', 'silver*53']

/** 飛車を往復して初期局面に戻る 4 手 */
const ROOK_SHUFFLE: MoveCode[] = ['2848', '8262', '4828', '6282']

/** CHECKMATE_MOVES の対局の形勢（計算の結果と同じことをテストで確かめる） */
const CHECKMATE_ANALYSIS: GameAnalysis = {
  version: ANALYSIS_VERSION,
  evaluations: [
    { score: 0 },
    { score: 0 },
    { score: 0 },
    { score: -1650 },
    { score: 0 },
    { score: -620 },
    { score: 3000, mate: 'sente' },
    { score: 3000, mate: 'sente' }
  ]
}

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
      ...(day === 12 ? { moves: [...CHECKMATE_MOVES], analysis: CHECKMATE_ANALYSIS } : {})
    }
  })
}

export const SCENARIOS: Record<ScenarioName, () => ScenarioState> = {
  start: () => scene(createGameSession()),
  playing: () => scene(opening()),
  'select-piece': () => scene(selectBishop()),
  // 先手の駒台に角がある局面（まだ選んでいない）
  'drop-ready': () => scene(dropReady()),
  drop: () => scene(gameSessionReducer(dropReady(), { type: 'SELECT_HAND', pieceType: 'bishop' })),
  check: () => scene(after('7776', '3334', '8822+', '3122', '3948', 'bishop*95')),
  promotion: () =>
    scene(gameSessionReducer(selectBishop(), { type: 'SELECT_SQUARE', square: parseSquare('22') })),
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
  history: () => ({ session: started(), history: historyRecords() }),
  // 開始のダイアログに、保存した設定（名前・持ち時間・秒読み）が入っている
  'start-settings': () => ({ ...scene(createGameSession()), settings: TIMED_SETTINGS }),
  // 二枚落ちの対局の始め。上手の番
  handicap: () =>
    scene(gameSessionReducer(createGameSession(), { type: 'START', handicap: 'two' })),
  // 持ち時間と秒読みのある対局の途中
  timed: () => ({ ...scene(opening()), settings: TIMED_SETTINGS }),
  // 先手（山田）が持ち時間を使い切って終局した
  timeout: () => ({
    ...scene(gameSessionReducer(opening(), { type: 'TIMEOUT', loser: 'sente' })),
    settings: TIMED_SETTINGS
  }),
  // ストーリーの設定。レベル 3 までの全員に勝ち、ギンタが次の相手
  'cpu-settings': () => ({
    ...scene(createGameSession()),
    settings: CPU_SETTINGS,
    wins: { komorebi: beatenUpTo(STORIES.komorebi, 3) }
  }),
  // 対 CPU 戦で、勝ったギンタを選んでいる
  'cpu-free': () => ({
    ...scene(createGameSession()),
    settings: {
      ...CPU_SETTINGS,
      mode: 'free',
      cpu: { ...CPU_SETTINGS.cpu, practice: 'ginta' }
    },
    wins: { komorebi: beatenUpTo(STORIES.komorebi, 4) }
  }),
  // 自分が後手の CPU との対局。CPU が初手を指し、自分の番
  'cpu-game': () => ({
    ...scene(
      play(
        gameSessionReducer(createGameSession(), {
          type: 'START',
          cpu: { side: 'sente', level: 4, character: komorebiMember('ginta'), style: 'bougin' }
        }),
        '2726'
      )
    ),
    settings: CPU_SETTINGS
  })
}

/** 戦法の指し手の列の先頭 ply 手を指した局面。手数が範囲外・指せない手があればエラー */
export function tacticGame(moves: readonly string[], ply: number): GameSession {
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
