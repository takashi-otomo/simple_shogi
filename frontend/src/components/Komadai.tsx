import { HAND_ORDER, handPieceChar, playerName } from '../domain/pieces'
import type { Hand, HandPieceType, Player } from '../domain/types'
import { Piece } from './Piece'
import './Komadai.css'

export interface KomadaiProps {
  owner: Player
  hand: Hand
  selectedType: HandPieceType | null
  selectable: boolean
  onSelect: (type: HandPieceType) => void
}

export function Komadai({ owner, hand, selectedType, selectable, onSelect }: KomadaiProps) {
  const held = HAND_ORDER.filter((type) => hand[type] > 0)

  return (
    <section className="komadai" aria-label={`${playerName(owner)}の持ち駒`}>
      {held.length === 0 ? (
        <p className="komadai__empty">持ち駒はありません</p>
      ) : (
        held.map((type) => (
          <button
            key={type}
            type="button"
            className="komadai__piece"
            aria-label={`${handPieceChar(type)} ${hand[type]}枚`}
            aria-pressed={selectedType === type}
            disabled={!selectable}
            onClick={() => onSelect(type)}
          >
            <Piece piece={{ type, owner, promoted: false }} size="stand" />
            {hand[type] >= 2 && <span className="komadai__count">{hand[type]}</span>}
          </button>
        ))
      )}
    </section>
  )
}
