import { Piece } from '../components/Piece'
import { pieceMoveRows } from './pieceMoves'
import type { GuidePieceMove } from './types'
import './PieceMoveFigures.css'

/** 駒ごとの動き方の図。小さな盤に、駒と行けるマスの印を置く */
export function PieceMoveFigures({ moves }: { moves: GuidePieceMove[] }) {
  return (
    <ul className="piece-moves">
      {moves.map(({ type, promoted = false, name, caption }) => (
        <li key={name} className="piece-moves__item">
          <div
            className="piece-moves__board"
            role="img"
            aria-label={`${name}の動き方の図: ${caption}`}
          >
            {pieceMoveRows({ type, promoted }).flatMap((row, r) =>
              row.map((cell, c) => (
                <span key={`${r}-${c}`} className="piece-moves__cell" aria-hidden="true">
                  {cell === 'piece' && <Piece piece={{ type, promoted, owner: 'sente' }} />}
                  {cell === 'target' && <span className="piece-moves__dot" />}
                </span>
              ))
            )}
          </div>
          <p className="piece-moves__text">
            <strong>{name}</strong>
            <span>{caption}</span>
          </p>
        </li>
      ))}
    </ul>
  )
}
