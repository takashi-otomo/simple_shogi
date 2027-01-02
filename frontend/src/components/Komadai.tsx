import { sideTitle, type Handicap } from '../domain/shogi/handicap'
import { HAND_ORDER, handPieceChar } from '../domain/shogi/pieces'
import type { Hand, HandPieceType, Player } from '../domain/shogi/types'
import { Piece } from './Piece'
import './Komadai.css'

/** 後ろに重ねて見せる駒の上限。これより多い分は、数字だけで伝える */
const MAX_STACK = 3

export interface KomadaiProps {
  owner: Player
  /** 駒落ち。読み上げの呼び方に使う */
  handicap?: Handicap | null
  hand: Hand
  /** 手前（下側）に置く側。この側の駒が上を向く */
  viewer?: Player
  selectedType: HandPieceType | null
  selectable: boolean
  /** ヒントで示す駒 */
  hintedType?: HandPieceType | null
  /** つかんで、盤へ運んでいる駒。1 枚減らして見せる */
  draggedType?: HandPieceType | null
  onSelect: (type: HandPieceType) => void
}

/**
 * 持ち駒の欄。飛・角・金・銀・桂・香・歩の 7 つの枠を固定の位置に置き、駒の形で見せる（#588、CX-102）。
 * 2 枚からは、後ろに重ねて数字を添える。0 枚の駒は薄く残す。
 * 持ち駒の数が変わっても枠の位置は動かない。0 枚の枠は押せない。
 */
export function Komadai({
  owner,
  handicap,
  hand,
  viewer = 'sente',
  selectedType,
  selectable,
  hintedType = null,
  draggedType = null,
  onSelect
}: KomadaiProps) {
  const empty = HAND_ORDER.every((type) => hand[type] === 0)
  const status = empty ? 'なし' : selectedType && hand[selectedType] > 0 ? '選択中' : ''

  return (
    <section
      className="komadai"
      data-owner={owner}
      aria-label={`${sideTitle(owner, handicap)}の持ち駒`}
    >
      <p className="komadai__label">
        持ち駒
        <span className="komadai__status">{status}</span>
      </p>
      {HAND_ORDER.map((type) => {
        const count = hand[type]
        const shown = draggedType === type ? Math.max(0, count - 1) : count
        return (
          <button
            key={type}
            type="button"
            className="komadai__piece"
            data-piece-type={type}
            aria-label={`${handPieceChar(type)} ${count}枚`}
            aria-pressed={selectedType === type}
            data-hinted={hintedType === type ? 'true' : undefined}
            data-held={shown > 0 ? 'true' : undefined}
            data-grabbable={selectable && count > 0 ? 'true' : undefined}
            disabled={!selectable || count === 0}
            onClick={() => onSelect(type)}
          >
            <span className="komadai__stack" aria-hidden="true">
              {Array.from({ length: Math.min(Math.max(shown, 1), MAX_STACK) }, (_, i) => (
                <Piece
                  key={i}
                  piece={{ type, owner, promoted: false }}
                  size="stand"
                  viewer={viewer}
                />
              ))}
            </span>
            {shown > 1 && <span className="komadai__count">{shown}</span>}
          </button>
        )
      })}
    </section>
  )
}
