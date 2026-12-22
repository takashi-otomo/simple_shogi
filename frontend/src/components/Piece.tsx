import { pieceChar, pieceLabel } from '../domain/shogi/pieces'
import type { Piece as PieceData } from '../domain/shogi/types'
import './Piece.css'

export interface PieceProps {
  piece: PieceData
  size?: 'board' | 'stand'
}

export function Piece({ piece, size = 'board' }: PieceProps) {
  return (
    <span
      className={`piece piece--${size}`}
      role="img"
      aria-label={pieceLabel(piece)}
      data-owner={piece.owner}
      data-promoted={piece.promoted}
    >
      <span className="piece__face">{pieceChar(piece)}</span>
    </span>
  )
}
