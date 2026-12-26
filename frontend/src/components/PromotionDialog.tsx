import { squareName } from '../domain/shogi/square'
import { handPieceChar, promotedName } from '../domain/shogi/pieces'
import { isInPromotionZone } from '../domain/shogi/promotion'
import type { HandPieceType, Piece as PieceData, Player, Square } from '../domain/shogi/types'
import { Dialog } from './Dialog'
import { Piece } from './Piece'
import './PromotionDialog.css'

export interface PromotionDialogProps {
  open: boolean
  /** 動かす前の駒 */
  piece: PieceData
  /** 動かす元のマス。敵陣から出る移動の文言に使う */
  from?: Square
  to: Square
  /** 手前（下側）に置く側。この側の駒が上を向く */
  viewer?: Player
  onChoose: (promote: boolean) => void
}

type PromotableType = Exclude<HandPieceType, 'gold'>

export function PromotionDialog({ open, piece, from, to, viewer, onChoose }: PromotionDialogProps) {
  if (!open) return null

  // このダイアログは成れる駒（王・金以外）に対してだけ開かれる
  const type = piece.type as PromotableType
  const name = handPieceChar(type)
  const promoted = promotedName(type)
  // 成れるのは「敵陣に入る」か「敵陣から出る」移動。移動先が敵陣でなければ出る移動
  const movement =
    from && !isInPromotionZone(piece.owner, to)
      ? `敵陣（${squareName(from)}）から出ます`
      : `敵陣（${squareName(to)}）に入ります`

  const choices = [
    { label: '成らない', detail: `${name}のまま`, promote: false },
    { label: '成る', detail: promoted, promote: true }
  ]

  return (
    <Dialog
      open
      title="成りますか？"
      message={`${name}が${movement}。成ると「${promoted}」になります。`}
      className="promotion-dialog"
      // 駒のカードそのものがボタン。最後の「成る」に初めのフォーカスが当たる
      actions={choices.map(({ label, detail, promote }) => (
        <button
          key={label}
          type="button"
          className="promotion-choice"
          data-promote={promote}
          aria-label={label}
          onClick={() => onChoose(promote)}
        >
          <Piece piece={{ ...piece, promoted: promote }} viewer={viewer} />
          <span className="promotion-choice__text">
            <span className="promotion-choice__label">{label}</span>
            <span className="promotion-choice__detail">{detail}</span>
          </span>
        </button>
      ))}
    />
  )
}
