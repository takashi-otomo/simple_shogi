/** 詰将棋を解く操作の状態。駒の選択と成りの確認は、対局の操作（gameSession.ts）をそのまま使う */
import { parseMoveCode } from '../domain/shogi/moveCode'
import type { MoveCommand } from '../domain/shogi/moveCommand'
import { refutationOf } from '../domain/tsume/refutation'
import { judgeTsume, tsumeGame } from '../domain/tsume/tsume'
import { sameSquare } from '../domain/shogi/square'
import type { Square } from '../domain/shogi/types'
import type { TsumeProblem, TsumeStatus } from '../domain/tsume/types'
import {
  createGameSession,
  gameSessionReducer,
  playInSession,
  type GameSession,
  type GameSessionAction
} from './gameSession'

export interface TsumeSession {
  readonly problem: TsumeProblem
  readonly status: TsumeStatus
  /** 盤の操作の状態 */
  readonly play: GameSession
  /** 「始める」を押した時刻（ミリ秒）。null なら、まだ始めていない */
  readonly startedAt: number | null
  /** 始めてから詰むまでの時間（ミリ秒）。詰むまでは null */
  readonly solvedMs: number | null
  /** いまの手で出しているヒントの段階。0 は出していない */
  readonly hintStage: 0 | HintStage
  /** 自分が指す手ごとの、見たヒントの段階（1 手目、3 手目、… の順） */
  readonly hintsSeen: readonly number[]
}

/** 1 は動かす駒、2 は行き先まで */
export type HintStage = 1 | 2

export type TsumeSessionAction =
  | Extract<
      GameSessionAction,
      { type: 'SELECT_SQUARE' | 'SELECT_HAND' | 'CLEAR_SELECTION' | 'CHOOSE_PROMOTION' }
    >
  /** 時間を計り始め、指せるようにする */
  | { type: 'START' }
  /** 玉方が手順の手で応じる。応じる番でなければ何もしない */
  | { type: 'REPLY' }
  /** 次の手のヒントを 1 段階進める */
  | { type: 'HINT' }
  /** 同じ問題の初めに戻る。時計は止めず、初めに始めた時から計り続ける */
  | { type: 'RETRY' }
  /** 問題を開く。始めるまでは指せない */
  | { type: 'OPEN'; problem: TsumeProblem }

export function createTsumeSession(problem: TsumeProblem): TsumeSession {
  return {
    problem,
    status: 'solving',
    play: createGameSession(tsumeGame(problem)),
    startedAt: null,
    solvedMs: null,
    hintStage: 0,
    hintsSeen: []
  }
}

/** 攻方が指したあとの、玉方が応じる手。正解の手順なら次の手、詰まない王手なら受け。応じる番でなければ null */
export function pendingReply({ problem, status, play }: TsumeSession): MoveCommand | null {
  const moves = play.game.kifu.length
  if (moves % 2 === 0 || status === 'correct') return null
  const code = status === 'solving' ? problem.solution[moves] : refutationOf(problem, play.game)
  return code === null ? null : parseMoveCode(code)
}

export interface TsumeRefutation {
  /** 王手した駒を取った・玉が逃げた・合駒した */
  readonly kind: 'capture' | 'escape' | 'block'
  readonly to: Square
  /** 例: △１二玉 */
  readonly notation: string
}

/** 詰まない王手に、玉方が受けた手。まだ受けていないか、不正解でなければ null */
export function shownRefutation({ status, play }: TsumeSession): TsumeRefutation | null {
  const { kifu } = play.game
  if (status !== 'incorrect' || kifu.length % 2 === 1) return null
  const [check, { move, notation }] = kifu.slice(-2)
  const { to } = move
  if (move.kind === 'move' && sameSquare(to, check.move.to))
    return { kind: 'capture', to, notation }
  const escaped = move.kind === 'move' && move.piece.type === 'king'
  return { kind: escaped ? 'escape' : 'block', to, notation }
}

export interface TsumeHint {
  readonly stage: HintStage
  /** 正解の手順の、次に指す手 */
  readonly command: MoveCommand
  /** 例: ▲２二金打 */
  readonly notation: string
}

/** いま出しているヒント。出していなければ null */
export function currentHint({ problem, play, hintStage }: TsumeSession): TsumeHint | null {
  if (hintStage === 0) return null
  const command = parseMoveCode(problem.solution[play.game.kifu.length])
  const result = playInSession(play, command)
  if (!result.ok) throw new Error(`問題の正解の手が指せません: ${problem.id}`)
  return { stage: hintStage, command, notation: result.session.game.kifu.at(-1)!.notation }
}

/** 使ったヒントの数。同じヒントを見直しても増えない */
export function countHints({ hintsSeen }: TsumeSession): number {
  return hintsSeen.reduce((sum, stage) => sum + stage, 0)
}

/** 問題にあるヒントの数。自分が指す手ごとに 2 つある */
export function totalHints({ solution }: TsumeProblem): number {
  return Math.ceil(solution.length / 2) * 2
}

/** 次の手のヒントを 1 段階進める */
function showHint(session: TsumeSession): TsumeSession {
  if (session.hintStage === 2) return session
  const hintStage = session.hintStage === 0 ? 1 : 2
  const index = session.play.game.kifu.length / 2
  const hintsSeen = Array.from({ length: Math.max(session.hintsSeen.length, index + 1) }, (_, i) =>
    Math.max(session.hintsSeen[i] ?? 0, i === index ? hintStage : 0)
  )
  return { ...session, hintStage, hintsSeen }
}

/** now は操作した時刻（ミリ秒） */
export function tsumeSessionReducer(
  session: TsumeSession,
  action: TsumeSessionAction,
  now: number
): TsumeSession {
  if (action.type === 'OPEN') return createTsumeSession(action.problem)
  if (action.type === 'START') {
    return session.startedAt === null ? { ...session, startedAt: now } : session
  }
  const { startedAt } = session
  if (startedAt === null) return session
  if (action.type === 'RETRY') {
    return { ...createTsumeSession(session.problem), startedAt, hintsSeen: session.hintsSeen }
  }
  const { problem } = session
  const reply = pendingReply(session)
  if (action.type === 'REPLY') {
    if (!reply) return session
    const result = playInSession(session.play, reply)
    if (!result.ok) throw new Error(`問題の応手が指せません: ${problem.id}`)
    return { ...session, play: result.session }
  }
  // 玉方が応じるまでは、どちらの駒も動かせない。答えが出たあとは、もう一度か別の問題を選ぶまで指せない
  if (reply || session.status !== 'solving') return session
  if (action.type === 'HINT') return showHint(session)
  const play = gameSessionReducer(session.play, action)
  const status = judgeTsume(problem, play.game)
  // 途中で PC の時計が戻されても、負の時間にしない
  const solvedMs = status === 'correct' ? Math.max(0, now - startedAt) : null
  // 指したら、その手のヒントは消す
  const moved = play.game !== session.play.game
  return { ...session, play, status, solvedMs, hintStage: moved ? 0 : session.hintStage }
}
