/** 詰将棋を解く操作の状態。駒の選択と成りの確認は、対局の操作（gameSession.ts）をそのまま使う */
import { parseMoveCode } from '../domain/shogi/moveCode'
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
}

export type TsumeSessionAction =
  | Extract<
      GameSessionAction,
      { type: 'SELECT_SQUARE' | 'SELECT_HAND' | 'CLEAR_SELECTION' | 'CHOOSE_PROMOTION' }
    >
  /** 同じ問題の初めに戻る */
  | { type: 'RETRY' }
  /** 問題を開く */
  | { type: 'OPEN'; problem: TsumeProblem }

export function createTsumeSession(problem: TsumeProblem): TsumeSession {
  return { problem, status: 'solving', play: createGameSession(tsumeGame(problem)) }
}

export function tsumeSessionReducer(
  session: TsumeSession,
  action: TsumeSessionAction
): TsumeSession {
  if (action.type === 'RETRY') return createTsumeSession(session.problem)
  if (action.type === 'OPEN') return createTsumeSession(action.problem)
  // 答えが出たあとは、もう一度か別の問題を選ぶまで指せない
  if (session.status !== 'solving') return session
  const { problem } = session
  const play = gameSessionReducer(session.play, action)
  const status = judgeTsume(problem, play.game)
  const moves = play.game.kifu.length
  // 攻方が正解の手順どおりに指したら、玉方もすぐに手順の手で応じる
  if (status === 'solving' && moves % 2 === 1) {
    const reply = playInSession(play, parseMoveCode(problem.solution[moves]))
    if (!reply.ok) throw new Error(`問題の応手が指せません: ${problem.id}`)
    return { ...session, play: reply.session }
  }
  return { ...session, play, status }
}
