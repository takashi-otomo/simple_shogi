import { squareName } from '../domain/board'
import { handPieceChar, promotedName } from '../domain/pieces'
import type { HandPieceType, Piece as PieceData, Square } from '../domain/types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Piece } from './Piece'
import './PromotionDialog.css'

export interface PromotionDialogProps {
  open: boolean
  /** 動かす前の駒 */
  piece: PieceData
  to: Square
  onChoose: (promote: boolean) => void
}

type PromotableType = Exclude<HandPieceType, 'gold'>

export function PromotionDialog({ open, piece, to, onChoose }: PromotionDialogProps) {
  if (!open) return null

  // このダイアログは成れる駒（王・金以外）に対してだけ開かれる
  const type = piece.type as PromotableType
  const name = handPieceChar(type)
  const promoted = promotedName(type)

  return (
    <Dialog
      open
      title="成りますか？"
      message={`${name}が敵陣（${squareName(to)}）に入ります。成ると「${promoted}」になります。`}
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
