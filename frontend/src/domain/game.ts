import { createInitialPosition, pieceAt, sameSquare } from './board'
import { formatMove } from './kifu'
import { opponent, playerName } from './pieces'
import { canPromote, mustPromote } from './promotion'
import { judgeRepetition, positionKey } from './repetition'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isCheckmate,
  isInCheck
} from './rules'
import { revertMove } from './undo'
import type {
  ForcedPromotionNotice,
  GameAction,
  GameState,
  HandPieceType,
  KifuEntry,
  Move,
  Player,
  Position,
  Square
} from './types'

export function createInitialGameState(): GameState {
  const position = createInitialPosition()
  return {
    status: 'idle',
    position,
    selection: null,
    legalTargets: [],
    inCheck: false,
    pendingPromotion: null,
    kifu: [],
    positionHistory: [positionKey(position)],
    winner: null,
    endReason: null,
    notice: null
  }
}

function clearSelection(state: GameState): GameState {
  return { ...state, selection: null, legalTargets: [] }
}

/** 指した後の局面から終局かどうかを判定する。詰みは千日手より優先する */
function judgeEnd(
  position: Position,
  mover: Player,
  positionHistory: string[],
  kifu: KifuEntry[]
): Pick<GameState, 'winner' | 'endReason'> {
  if (isCheckmate(position)) return { winner: mover, endReason: 'checkmate' }
  const repetition = judgeRepetition(positionHistory, kifu)
  switch (repetition.kind) {
    case 'none':
      return { winner: null, endReason: null }
    case 'draw':
      return { winner: null, endReason: 'repetition' }
    case 'perpetualCheck':
      return { winner: opponent(repetition.loser), endReason: 'perpetualCheck' }
  }
}

/** 指した後の局面を反映し、棋譜の追加と王手・終局の判定を行う */
function commitMove(
  state: GameState,
  position: Position,
  move: Move,
  forcedType: ForcedPromotionNotice['pieceType'] | null = null
): GameState {
  // 表記（右・左など）は指す前の局面で決まる
  const notation = formatMove(move, state.kifu.at(-1)?.move ?? null, state.position)
  const check = isInCheck(position.board, position.turn)
  const kifu = [...state.kifu, { move, notation, forcedPromotion: forcedType !== null, check }]
  const positionHistory = [...state.positionHistory, positionKey(position)]
  const end = judgeEnd(position, move.player, positionHistory, kifu)
  return {
    ...state,
    status: end.endReason ? 'finished' : state.status,
    position,
    selection: null,
    legalTargets: [],
    inCheck: check,
    pendingPromotion: null,
    kifu,
    positionHistory,
    ...end,
    notice: forcedType
      ? { kind: 'forcedPromotion', owner: move.player, pieceType: forcedType, notation }
      : null
  }
}

function moveOnBoard(state: GameState, from: Square, to: Square, promote: boolean): GameState {
  const { position, move } = applyBoardMove(state.position, from, to, promote)
  return commitMove(state, position, move)
}

/** 盤上の駒を動かす。強制成りは自動で成り、任意の成りは選択を待つ */
function tryMove(state: GameState, from: Square, to: Square): GameState {
  const piece = pieceAt(state.position.board, from)
  if (!piece) return state
  if (mustPromote(piece, to)) {
    const { position, move } = applyBoardMove(state.position, from, to, true)
    // mustPromote が true になるのは歩・香・桂だけ
    return commitMove(state, position, move, piece.type as ForcedPromotionNotice['pieceType'])
  }
  if (canPromote(piece, from, to)) return { ...state, pendingPromotion: { from, to } }
  return moveOnBoard(state, from, to, false)
}

function selectSquare(state: GameState, square: Square): GameState {
  const { selection, position } = state
  if (selection && state.legalTargets.some((target) => sameSquare(target, square))) {
    if (selection.kind === 'square') return tryMove(state, selection.square, square)
    const dropped = applyDrop(position, selection.pieceType, square)
    return commitMove(state, dropped.position, dropped.move)
  }
  const reselected = selection?.kind === 'square' && sameSquare(selection.square, square)
  if (!reselected && pieceAt(position.board, square)?.owner === position.turn) {
    return {
      ...state,
      selection: { kind: 'square', square },
      legalTargets: getLegalMoveTargets(position, square)
    }
  }
  return clearSelection(state)
}

function selectHand(state: GameState, pieceType: HandPieceType): GameState {
  const { selection, position } = state
  if (position.hands[position.turn][pieceType] < 1) return state
  if (selection?.kind === 'hand' && selection.pieceType === pieceType) return clearSelection(state)
  return {
    ...state,
    selection: { kind: 'hand', pieceType },
    legalTargets: getLegalDropTargets(position, pieceType)
  }
}

/** 待ったができるか（対局中で 1 手以上指していて、成りの確認待ちでない） */
export function canUndo(state: GameState): boolean {
  return state.status === 'playing' && state.kifu.length > 0 && state.pendingPromotion === null
}

/** 直前の 1 手を取り消す */
function undo(state: GameState): GameState {
  const last = state.kifu.at(-1)
  if (!last || !canUndo(state)) return state
  const position = revertMove(state.position, last.move)
  return {
    ...clearSelection(state),
    position,
    inCheck: isInCheck(position.board, position.turn),
    kifu: state.kifu.slice(0, -1),
    positionHistory: state.positionHistory.slice(0, -1),
    notice: null
  }
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  const playing = state.status === 'playing'
  const choosing = state.pendingPromotion !== null
  switch (action.type) {
    case 'START':
      return state.status === 'idle' ? { ...state, status: 'playing' } : state
    case 'SELECT_SQUARE':
      return playing && !choosing ? selectSquare(state, action.square) : state
    case 'SELECT_HAND':
      return playing && !choosing ? selectHand(state, action.pieceType) : state
    case 'CLEAR_SELECTION':
      return choosing ? state : clearSelection(state)
    case 'CHOOSE_PROMOTION': {
      if (!playing || !state.pendingPromotion) return state
      const { from, to } = state.pendingPromotion
      return moveOnBoard(state, from, to, action.promote)
    }
    case 'RESIGN':
      if (!playing) return state
      return {
        ...clearSelection(state),
        status: 'finished',
        winner: opponent(state.position.turn),
        endReason: 'resign',
        pendingPromotion: null,
        notice: null
      }
    case 'TIMEOUT':
      if (!playing) return state
      return {
        ...clearSelection(state),
        status: 'finished',
        winner: opponent(action.loser),
        endReason: 'timeout',
        pendingPromotion: null,
        notice: null
      }
    case 'RESET':
      return createInitialGameState()
    case 'UNDO':
      return undo(state)
    case 'DISMISS_NOTICE':
      return { ...state, notice: null }
  }
}

/** 画面上部の手番表示 */
export function turnIndicator(state: GameState): {
  state: 'idle' | 'turn' | 'check' | 'finished'
  label: string
  detail: string | null
} {
  if (state.status === 'idle') return { state: 'idle', label: '対局前です', detail: null }
  if (state.status === 'finished' && state.winner) {
    const label = `${playerName(state.winner)}の勝ちで終わりました`
    return { state: 'finished', label, detail: null }
  }
  if (state.endReason === 'repetition') {
    return { state: 'finished', label: '千日手で引き分けになりました', detail: null }
  }
  const detail = `${state.kifu.length + 1}手目`
  if (state.inCheck) return { state: 'check', label: '王手されています', detail }
  return { state: 'turn', label: `${playerName(state.position.turn)}の番です`, detail }
}
