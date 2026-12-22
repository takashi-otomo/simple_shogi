/**
 * 対局と、画面で操作している途中の状態（駒の選択・成りの選択待ち・通知）。
 * 対局の決まりは domain/game が守り、ここでは操作を指し手に組み立てる
 */
import { pieceAt } from '../domain/shogi/board'
import { sameSquare } from '../domain/shogi/square'
import {
  canUndoMove,
  createGame,
  playMove,
  resign,
  startGame,
  timeout,
  undoMove,
  type Game,
  type PlayResult
} from '../domain/game/game'
import { getLegalDropTargets, getLegalMoveTargets } from '../domain/shogi/rules'
import type { MoveCommand } from '../domain/shogi/moveCommand'
import type { HandPieceType, KifuEntry, Player, Square } from '../domain/shogi/types'

export type Selection =
  { kind: 'square'; square: Square } | { kind: 'hand'; pieceType: HandPieceType } | null

export interface PendingPromotion {
  from: Square
  to: Square
}

/** 強制成りの通知 */
export interface ForcedPromotionNotice {
  kind: 'forcedPromotion'
  owner: Player
  pieceType: 'pawn' | 'lance' | 'knight'
  notation: string
}

export type Notice = ForcedPromotionNotice

export interface GameSession {
  game: Game
  selection: Selection
  /** 選択中の駒（または持ち駒）で動ける／打てるマス */
  legalTargets: readonly Square[]
  pendingPromotion: PendingPromotion | null
  notice: Notice | null
}

export type GameSessionAction =
  | { type: 'START' }
  | { type: 'SELECT_SQUARE'; square: Square }
  | { type: 'SELECT_HAND'; pieceType: HandPieceType }
  | { type: 'CLEAR_SELECTION' }
  | { type: 'CHOOSE_PROMOTION'; promote: boolean }
  | { type: 'RESIGN' }
  | { type: 'RESET' }
  /** 待った: 直前の 1 手を取り消す（対局中で 1 手以上指しているときだけ有効） */
  | { type: 'UNDO' }
  /** 時間切れ: loser の負けで終局する（対局中で、loser が手番のときだけ有効） */
  | { type: 'TIMEOUT'; loser: Player }
  | { type: 'DISMISS_NOTICE' }

/** 何も選んでいない状態で、対局を操作し始める */
export function createGameSession(game: Game = createGame()): GameSession {
  return { game, selection: null, legalTargets: [], pendingPromotion: null, notice: null }
}

function clearSelection(session: GameSession): GameSession {
  return { ...session, selection: null, legalTargets: [] }
}

function noticeOf({ move, notation, forcedPromotion }: KifuEntry): Notice | null {
  if (!forcedPromotion || move.kind !== 'move') return null
  // 行き所がなくなるのは歩・香・桂だけ
  const pieceType = move.piece.type as ForcedPromotionNotice['pieceType']
  return { kind: 'forcedPromotion', owner: move.player, pieceType, notation }
}

/** 1 手を指す。指せたら選択と成りの選択待ちを消し、強制成りなら通知を出す */
export function playInSession(
  session: GameSession,
  command: MoveCommand
): { ok: true; session: GameSession } | Extract<PlayResult, { ok: false }> {
  const result = playMove(session.game, command)
  if (!result.ok) return result
  return {
    ok: true,
    session: { ...createGameSession(result.game), notice: noticeOf(result.entry) }
  }
}

/** 選んだマスへ指す。成るかどうかを選べる手は、選択を待つ */
function tryPlay(session: GameSession, command: MoveCommand): GameSession {
  const result = playInSession(session, command)
  if (result.ok) return result.session
  if (result.reason === 'promotionChoiceRequired' && command.kind === 'move') {
    return { ...session, pendingPromotion: { from: command.from, to: command.to } }
  }
  return session
}

function selectSquare(session: GameSession, square: Square): GameSession {
  const { selection, legalTargets } = session
  const { position } = session.game
  if (selection && legalTargets.some((target) => sameSquare(target, square))) {
    return tryPlay(
      session,
      selection.kind === 'square'
        ? { kind: 'move', from: selection.square, to: square }
        : { kind: 'drop', pieceType: selection.pieceType, to: square }
    )
  }
  const reselected = selection?.kind === 'square' && sameSquare(selection.square, square)
  if (!reselected && pieceAt(position.board, square)?.owner === position.turn) {
    return {
      ...session,
      selection: { kind: 'square', square },
      legalTargets: getLegalMoveTargets(position, square)
    }
  }
  return clearSelection(session)
}

function selectHand(session: GameSession, pieceType: HandPieceType): GameSession {
  const { selection } = session
  const { position } = session.game
  if (position.hands[position.turn][pieceType] < 1) return session
  if (selection?.kind === 'hand' && selection.pieceType === pieceType) {
    return clearSelection(session)
  }
  return {
    ...session,
    selection: { kind: 'hand', pieceType },
    legalTargets: getLegalDropTargets(position, pieceType)
  }
}

/** 待ったができるか（成りの選択待ちの間はできない） */
export function canUndo(session: GameSession): boolean {
  return canUndoMove(session.game) && session.pendingPromotion === null
}

/** 対局の操作の結果を反映する。対局が変わらなければ、途中の状態もそのまま残す */
function withGame(session: GameSession, game: Game): GameSession {
  return game === session.game ? session : createGameSession(game)
}

export function gameSessionReducer(session: GameSession, action: GameSessionAction): GameSession {
  const { game, pendingPromotion } = session
  const selectable = game.status === 'playing' && pendingPromotion === null
  switch (action.type) {
    case 'START':
      return withGame(session, startGame(game))
    case 'SELECT_SQUARE':
      return selectable ? selectSquare(session, action.square) : session
    case 'SELECT_HAND':
      return selectable ? selectHand(session, action.pieceType) : session
    case 'CLEAR_SELECTION':
      return pendingPromotion ? session : clearSelection(session)
    case 'CHOOSE_PROMOTION':
      if (!pendingPromotion) return session
      return tryPlay(session, { kind: 'move', ...pendingPromotion, promote: action.promote })
    case 'RESIGN':
      return withGame(session, resign(game))
    case 'TIMEOUT':
      return withGame(session, timeout(game, action.loser))
    case 'RESET':
      return createGameSession()
    case 'UNDO':
      return canUndo(session) ? withGame(session, undoMove(game)) : session
    case 'DISMISS_NOTICE':
      return { ...session, notice: null }
  }
}
