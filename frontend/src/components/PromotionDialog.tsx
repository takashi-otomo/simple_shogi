import { squareName } from '../domain/shogi/square'
import { handPieceChar, promotedName } from '../domain/shogi/pieces'
import { isInPromotionZone } from '../domain/shogi/promotion'
import type { HandPieceType, Piece as PieceData, Square } from '../domain/shogi/types'
import { Button } from './Button'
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
  onChoose: (promote: boolean) => void
}

type PromotableType = Exclude<HandPieceType, 'gold'>

export function PromotionDialog({ open, piece, from, to, onChoose }: PromotionDialogProps) {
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

  return (
    <Dialog
      open
      title="成りますか？"
      message={`${name}が${movement}。成ると「${promoted}」になります。`}
      actions={
        <>
          <Button onClick={() => onChoose(false)}>成らない</Button>
          <Button kind="primary" onClick={() => onChoose(true)}>
            成る
          </Button>
        </>
      }
    >
      <div className="promotion-choices">
        <figure className="promotion-choices__item">
          <Piece piece={piece} />
          <figcaption>{`${name}のまま`}</figcaption>
        </figure>
        <figure className="promotion-choices__item">
          <Piece piece={{ ...piece, promoted: true }} />
          <figcaption>{promoted}</figcaption>
        </figure>
      </div>
    </Dialog>
  )
}
