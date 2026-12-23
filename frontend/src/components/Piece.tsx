import type { CSSProperties } from 'react'
import { pieceChar, pieceLabel } from '../domain/shogi/pieces'
import type { Piece as PieceData } from '../domain/shogi/types'
import './Piece.css'

export interface PieceProps {
  piece: PieceData
  size?: 'board' | 'stand'
  /** 盤の上を滑らせて動かすマスの数。右と下が正 */
  slide?: { cols: number; rows: number }
}

export function Piece({ piece, size = 'board', slide }: PieceProps) {
  return (
    <span
      className={`piece piece--${size}`}
      role="img"
      aria-label={pieceLabel(piece)}
      data-owner={piece.owner}
      data-promoted={piece.promoted}
      data-sliding={slide ? 'true' : undefined}
      style={slide && ({ '--slide-cols': slide.cols, '--slide-rows': slide.rows } as CSSProperties)}
    >
      <span className="piece__face">{pieceChar(piece)}</span>
    </span>
  )
}
