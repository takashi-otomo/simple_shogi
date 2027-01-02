import type { RefObject } from 'react'
import type { Piece as PieceData, Player } from '../domain/shogi/types'
import type { PieceDrag } from '../hooks/usePieceDrag'
import { Piece } from './Piece'
import './DragPiece.css'

export interface DragPieceProps {
  drag: PieceDrag
  piece: PieceData
  viewer?: Player
  /** 位置（--x・--y）は、usePieceDrag が直接書きかえる */
  ref: RefObject<HTMLSpanElement | null>
}

/** つかんで運んでいる駒。元の場所の駒は、盤か駒台に薄く残る */
export function DragPiece({ drag, piece, viewer, ref }: DragPieceProps) {
  return (
    <span
      ref={ref}
      className="drag-piece"
      data-phase={drag.phase}
      data-from={drag.source.kind}
      data-touch={drag.touch ? 'true' : undefined}
      aria-hidden="true"
    >
      <span className="drag-piece__lift">
        <Piece piece={piece} viewer={viewer} />
      </span>
    </span>
  )
}
