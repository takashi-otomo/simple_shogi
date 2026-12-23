import { pieceAt } from './board'
import { ALL_SQUARES, isInside, sameSquare } from './square'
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
const GOLD_STEPS: readonly Direction[] = [...ORTHOGONAL, [-1, -1], [-1, 1]]
const SILVER_STEPS: readonly Direction[] = [...DIAGONAL, [-1, 0]]

function movementOf(piece: Piece): Movement {
  switch (piece.type) {
    case 'king':
      return { steps: [...ORTHOGONAL, ...DIAGONAL], slides: [] }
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
        : {
            steps: [
              [-2, -1],
              [-2, 1]
            ],
            slides: []
          }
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

/** sq が player の駒に利かされているか */
export function isSquareAttackedBy(board: Board, sq: Square, player: Player): boolean {
  return board.some((cells, row) =>
    cells.some(
      (piece, col) =>
        piece?.owner === player &&
        attackedSquares(board, { row, col }).some((to) => sameSquare(to, sq))
    )
  )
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
