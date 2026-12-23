/** 詰将棋を解く操作の状態。駒の選択と成りの確認は、対局の操作（gameSession.ts）をそのまま使う */
import { parseMoveCode } from '../domain/shogi/moveCode'
import type { MoveCommand } from '../domain/shogi/moveCommand'
import { judgeTsume, tsumeGame } from '../domain/tsume/tsume'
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
}

export type TsumeSessionAction =
  | Extract<
      GameSessionAction,
      { type: 'SELECT_SQUARE' | 'SELECT_HAND' | 'CLEAR_SELECTION' | 'CHOOSE_PROMOTION' }
    >
  /** 時間を計り始め、指せるようにする */
  | { type: 'START' }
  /** 玉方が手順の手で応じる。応じる番でなければ何もしない */
  | { type: 'REPLY' }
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
    solvedMs: null
  }
}

/** 攻方が正解の手順どおりに指したあとの、玉方が応じる手。応じる番でなければ null */
export function pendingReply({ problem, status, play }: TsumeSession): MoveCommand | null {
  const moves = play.game.kifu.length
  return status === 'solving' && moves % 2 === 1 ? parseMoveCode(problem.solution[moves]) : null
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
  if (action.type === 'RETRY') return { ...createTsumeSession(session.problem), startedAt }
  // 答えが出たあとは、もう一度か別の問題を選ぶまで指せない
  if (session.status !== 'solving') return session
  const { problem } = session
  const reply = pendingReply(session)
  if (action.type === 'REPLY') {
    if (!reply) return session
    const result = playInSession(session.play, reply)
    if (!result.ok) throw new Error(`問題の応手が指せません: ${problem.id}`)
    return { ...session, play: result.session }
  }
  // 玉方が応じるまでは、どちらの駒も動かせない
  if (reply) return session
  const play = gameSessionReducer(session.play, action)
  const status = judgeTsume(problem, play.game)
  // 途中で PC の時計が戻されても、負の時間にしない
  const solvedMs = status === 'correct' ? Math.max(0, now - startedAt) : null
  return { ...session, play, status, solvedMs }
}
