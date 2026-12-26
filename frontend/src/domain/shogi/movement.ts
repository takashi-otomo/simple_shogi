import { pieceAt } from './board'
import { ALL_SQUARES, isInside } from './square'
import type { Board, Piece, Player, Square } from './types'

/** [行の増分, 列の増分]。先手から見た向き（前 = 行が減る） */
type Direction = readonly [number, number]

interface Movement {
  /** 1 回だけ進む */
  readonly steps: readonly Direction[]
  /** 駒に当たるまで進む */
  readonly slides: readonly Direction[]
}

const ORTHOGONAL: readonly Direction[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1]
]
const DIAGONAL: readonly Direction[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1]
]
const ALL_DIRECTIONS: readonly Direction[] = [...ORTHOGONAL, ...DIAGONAL]
const GOLD_STEPS: readonly Direction[] = [...ORTHOGONAL, [-1, -1], [-1, 1]]
const SILVER_STEPS: readonly Direction[] = [...DIAGONAL, [-1, 0]]
const KNIGHT_STEPS: readonly Direction[] = [
  [-2, -1],
  [-2, 1]
]

function movementOf(piece: Piece): Movement {
  switch (piece.type) {
    case 'king':
      return { steps: ALL_DIRECTIONS, slides: [] }
    case 'rook':
      return { steps: piece.promoted ? DIAGONAL : [], slides: ORTHOGONAL }
    case 'bishop':
      return { steps: piece.promoted ? ORTHOGONAL : [], slides: DIAGONAL }
    case 'gold':
      return { steps: GOLD_STEPS, slides: [] }
    case 'silver':
      return { steps: piece.promoted ? GOLD_STEPS : SILVER_STEPS, slides: [] }
    case 'knight':
      return piece.promoted
        ? { steps: GOLD_STEPS, slides: [] }
        : { steps: KNIGHT_STEPS, slides: [] }
    case 'lance':
      return piece.promoted ? { steps: GOLD_STEPS, slides: [] } : { steps: [], slides: [[-1, 0]] }
    case 'pawn':
      return { steps: piece.promoted ? GOLD_STEPS : [[-1, 0]], slides: [] }
  }
}

/** 利いているマス。味方の駒があるマス（ひも付き）も含む */
function attackedSquares(board: Board, from: Square): readonly Square[] {
  const piece = pieceAt(board, from)
  if (!piece) return []

  // 後手は上下反転（左右の動きは全駒で対称）
  const forward = piece.owner === 'sente' ? 1 : -1
  const { steps, slides } = movementOf(piece)
  const result: Square[] = []

  for (const [dr, dc] of steps) {
    const to = { row: from.row + dr * forward, col: from.col + dc }
    if (isInside(to)) result.push(to)
  }

  for (const [dr, dc] of slides) {
    let to = { row: from.row + dr * forward, col: from.col + dc }
    while (isInside(to)) {
      result.push(to)
      if (pieceAt(board, to)) break
      to = { row: to.row + dr * forward, col: to.col + dc }
    }
  }

  return result
}

/** 駒の利き（自玉の王手放置は考えない）。味方の駒があるマスは含めない */
export function getPseudoMoveTargets(board: Board, from: Square): readonly Square[] {
  const owner = pieceAt(board, from)?.owner
  return attackedSquares(board, from).filter((to) => pieceAt(board, to)?.owner !== owner)
}

const includesDirection = (directions: readonly Direction[], [dr, dc]: Direction): boolean =>
  directions.some(([r, c]) => r === dr && c === dc)

/**
 * sq が player の駒に利かされているか。
 * 王手の判定で何度も呼ぶので、すべての駒の利きを作らず、sq から逆向きにたどって最初に当たる駒だけを調べる
 */
export function isSquareAttackedBy(board: Board, sq: Square, player: Player): boolean {
  const forward = player === 'sente' ? 1 : -1
  const isAttackedAlong = (direction: Direction): boolean => {
    const dr = direction[0] * forward
    const dc = direction[1]
    let row = sq.row - dr
    let col = sq.col - dc
    for (let distance = 1; board[row]?.[col] !== undefined; distance += 1) {
      const piece = board[row][col]
      if (piece) {
        if (piece.owner !== player) return false
        const { steps, slides } = movementOf(piece)
        return (
          includesDirection(slides, direction) ||
          (distance === 1 && includesDirection(steps, direction))
        )
      }
      row -= dr
      col -= dc
    }
    return false
  }
  const isAttackedByKnight = ([dr, dc]: Direction): boolean => {
    const piece = board[sq.row - dr * forward]?.[sq.col - dc]
    return piece?.type === 'knight' && piece.owner === player && !piece.promoted
  }
  return ALL_DIRECTIONS.some(isAttackedAlong) || KNIGHT_STEPS.some(isAttackedByKnight)
}

/** 1 マスに利いている駒の数 */
export type AttackCount = Readonly<Record<Player, number>>

/**
 * 盤のマスごとの利きの数（[row][col]）。味方の駒があるマス（ひも付き）も数え、飛び駒は駒に当たって止まる。
 * 動かすと自玉が王手になる駒の利きも数える
 */
export function countAttacks(board: Board): readonly (readonly AttackCount[])[] {
  const counts = board.map((cells) => cells.map(() => ({ sente: 0, gote: 0 })))
  for (const from of ALL_SQUARES) {
    const piece = pieceAt(board, from)
    if (!piece) continue
    for (const to of attackedSquares(board, from)) counts[to.row][to.col][piece.owner] += 1
  }
  return counts
}
