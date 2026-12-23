import { squareName } from '../domain/shogi/square'
import { pieceLabel } from '../domain/shogi/pieces'
import type { Piece as PieceData, Square } from '../domain/shogi/types'
import { Piece, type PieceProps } from './Piece'
import './BoardCell.css'

export interface BoardCellProps {
  square: Square
  piece: PieceData | null
  highlight: 'none' | 'hint' | 'selected' | 'check'
  slide?: PieceProps['slide']
  onClick: (square: Square) => void
}

function cellState(highlight: BoardCellProps['highlight'], hasPiece: boolean) {
  if (highlight === 'none') return hasPiece ? 'piece' : 'empty'
  if (highlight === 'hint') return hasPiece ? 'capture' : 'hint'
  return highlight
}

export function BoardCell({ square, piece, highlight, slide, onClick }: BoardCellProps) {
  const state = cellState(highlight, piece !== null)
  const name = squareName(square)

  return (
    <button
      type="button"
      className="board-cell"
      aria-label={piece ? `${name} ${pieceLabel(piece)}` : name}
      data-state={state}
      onClick={() => onClick(square)}
    >
      {piece && <Piece piece={piece} slide={slide} />}
      {state === 'hint' && <span className="board-cell__dot" aria-hidden="true" />}
    </button>
  )
}
