import type { Selection } from '../application/gameSession'
import { pieceAt } from '../domain/shogi/board'
import type { Piece, Position, Square } from '../domain/shogi/types'

type Source = NonNullable<Selection>

/** つかんだ場所の駒 */
export const pieceFrom = ({ board, turn }: Position, source: Source): Piece | null =>
  source.kind === 'square'
    ? pieceAt(board, source.square)
    : { type: source.pieceType, owner: turn, promoted: false }

/** Board に渡す形 */
export const boardDrag = (drag: { source: Source; over: Square | null; touch: boolean }) => ({
  from: drag.source.kind === 'square' ? drag.source.square : null,
  over: drag.over,
  touch: drag.touch
})
