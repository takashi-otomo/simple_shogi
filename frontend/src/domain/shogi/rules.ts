import { cloneBoard, pieceAt } from './board'
import { getPseudoMoveTargets, isSquareAttackedBy } from './movement'
import { HAND_ORDER, opponent } from './pieces'
import { demote, mustPromote, promote as promotePiece } from './promotion'
import { ALL_SQUARES } from './square'
import type {
  Board,
  BoardMove,
  DropMove,
  HandPieceType,
  Piece,
  Player,
  Position,
  Square
} from './types'

export function findKing(board: Board, player: Player): Square | null {
  const square = ALL_SQUARES.find((sq) => {
    const piece = pieceAt(board, sq)
    return piece?.type === 'king' && piece.owner === player
  })
  return square ? { ...square } : null
}

export function isInCheck(board: Board, player: Player): boolean {
  const king = findKing(board, player)
  return king !== null && isSquareAttackedBy(board, king, opponent(player))
}

/** from の駒を動かした結果の局面（promote 指定）。取った駒は成りを戻して手番側の持ち駒へ */
export function applyBoardMove(
  position: Position,
  from: Square,
  to: Square,
  promote: boolean
): { readonly position: Position; readonly move: BoardMove } {
  const player = position.turn
  const piece = pieceAt(position.board, from)
  if (!piece) throw new Error('移動元に駒がありません')
  const captured = pieceAt(position.board, to)

  const board = cloneBoard(position.board)
  board[from.row][from.col] = null
  board[to.row][to.col] = promote ? promotePiece(piece) : piece

  let hands = position.hands
  if (captured) {
    const { type } = demote(captured)
    // 王を取る局面は合法手だけを指していれば現れない
    if (type !== 'king') {
      hands = { ...hands, [player]: { ...hands[player], [type]: hands[player][type] + 1 } }
    }
  }

  return {
    position: { board, hands, turn: opponent(player) },
    move: { kind: 'move', player, from, to, piece, promote, captured }
  }
}

/** 持ち駒を打った結果の局面。持っていない駒ならエラー */
export function applyDrop(
  position: Position,
  pieceType: HandPieceType,
  to: Square
): { readonly position: Position; readonly move: DropMove } {
  const player = position.turn
  if (position.hands[player][pieceType] < 1) throw new Error('持っていない駒は打てません')
  const board = cloneBoard(position.board)
  board[to.row][to.col] = { type: pieceType, owner: player, promoted: false }
  const hand = position.hands[player]

  return {
    position: {
      board,
      hands: { ...position.hands, [player]: { ...hand, [pieceType]: hand[pieceType] - 1 } },
      turn: opponent(player)
    },
    move: { kind: 'drop', player, pieceType, to }
  }
}

/** 手番側の from の駒の合法な移動先（自玉が王手になる手を除く） */
export function getLegalMoveTargets(position: Position, from: Square): readonly Square[] {
  const { board, turn } = position
  if (pieceAt(board, from)?.owner !== turn) return []
  return getPseudoMoveTargets(board, from).filter(
    (to) => !isInCheck(applyBoardMove(position, from, to, false).position.board, turn)
  )
}

function hasLegalBoardMove(position: Position): boolean {
  return ALL_SQUARES.some((from) => getLegalMoveTargets(position, from).length > 0)
}

/** 同じ筋に手番側の成っていない歩があるか */
function hasPawnOnFile(board: Board, player: Player, col: number): boolean {
  return board.some((cells) => {
    const piece = cells[col]
    return piece?.type === 'pawn' && piece.owner === player && !piece.promoted
  })
}

/** inCheck: 打つ前に手番側が王手されているか */
function isLegalDrop(
  position: Position,
  pieceType: HandPieceType,
  to: Square,
  inCheck: boolean
): boolean {
  const { board, turn } = position
  if (pieceAt(board, to)) return false

  const piece: Piece = { type: pieceType, owner: turn, promoted: false }
  if (mustPromote(piece, to)) return false
  if (pieceType === 'pawn' && hasPawnOnFile(board, turn, to.col)) return false

  // 駒を打っても自玉への利きは増えないので、王手されていなければ、歩のほかは調べなくてよい
  if (!inCheck && pieceType !== 'pawn') return true
  const next = applyDrop(position, pieceType, to).position
  if (inCheck && isInCheck(next.board, turn)) return false

  // 打ち歩詰め: 歩の王手は隣接していて合駒できないので、盤上の駒の応手だけを調べればよい
  if (pieceType === 'pawn' && isInCheck(next.board, next.turn)) {
    return hasLegalBoardMove(next)
  }
  return true
}

/** 手番側が pieceType を打てるマス */
export function getLegalDropTargets(
  position: Position,
  pieceType: HandPieceType
): readonly Square[] {
  if (position.hands[position.turn][pieceType] <= 0) return []
  const inCheck = isInCheck(position.board, position.turn)
  return ALL_SQUARES.filter((to) => isLegalDrop(position, pieceType, to, inCheck)).map((to) => ({
    ...to
  }))
}

/** 手番側に合法手（移動・駒打ち）が 1 つでもあるか */
export function hasAnyLegalMove(position: Position): boolean {
  return (
    hasLegalBoardMove(position) ||
    HAND_ORDER.some((type) => getLegalDropTargets(position, type).length > 0)
  )
}

/** 手番側が詰んでいるか */
export function isCheckmate(position: Position): boolean {
  return isInCheck(position.board, position.turn) && !hasAnyLegalMove(position)
}
