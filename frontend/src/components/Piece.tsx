import type { CSSProperties } from 'react'
import { pieceChar, pieceLabel } from '../domain/shogi/pieces'
import type { Piece as PieceData, Player } from '../domain/shogi/types'
import './Piece.css'

export interface PieceProps {
  piece: PieceData
  size?: 'board' | 'stand'
  /** 手前（下側）に置く側。この側の駒が上を向く */
  viewer?: Player
  /** 盤の上を滑らせて動かすマスの数。右と下が正 */
  slide?: { cols: number; rows: number }
  /** 指し終わった手の駒を、来た所から動かす。盤の上から来たときは、来た所までのマスの数（右と下が正） */
  arrival?: { kind: 'move'; cols: number; rows: number } | { kind: 'drop' }
  /** 成って裏返す駒の、成る前の姿と、裏返し始めるまでの時間 */
  flip?: { before: PieceData; delayMs: number }
}

export function Piece({
  piece,
  size = 'board',
  viewer = 'sente',
  slide,
  arrival,
  flip
}: PieceProps) {
  const style = {
    ...(arrival?.kind === 'move' && { '--from-cols': arrival.cols, '--from-rows': arrival.rows }),
    ...(slide && { '--slide-cols': slide.cols, '--slide-rows': slide.rows }),
    ...(flip && { '--flip-delay': `${flip.delayMs}ms` })
  }
  return (
    <span
      className={`piece piece--${size}`}
      role="img"
      aria-label={pieceLabel(piece)}
      data-owner={piece.owner}
      data-facing={piece.owner === viewer ? 'up' : 'down'}
      data-promoted={piece.promoted}
      data-sliding={slide ? 'true' : undefined}
      data-arriving={arrival?.kind}
      data-flipping={flip ? 'true' : undefined}
      style={style as CSSProperties}
    >
      <span className="piece__face" data-before={flip && pieceChar(flip.before)}>
        {pieceChar(piece)}
      </span>
    </span>
  )
}
