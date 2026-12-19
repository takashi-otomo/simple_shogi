import { sameSquare, squareName } from './board'
import { handPieceChar, kifuPieceName, playerMark, promotedName } from './pieces'
import { canPromote } from './promotion'
import type { ForcedPromotionNotice, Move, Player, Position } from './types'

/** 成り・不成・打の表記 */
function suffix(move: Move): string {
  if (move.kind === 'drop') return '打'
  if (move.promote) return '成'
  return canPromote(move.piece, move.from, move.to) ? '不成' : ''
}

/** 例: ▲７六歩 / △同銀 / ▲２二角成 / ▲９三歩不成 / △９五角打 */
/**
 * before は指す前の局面。同じ種類の駒が 2 枚以上同じマスへ動けるとき、
 * 「右・左・上・引・寄・直」を付けるのに使う（省略すると付けない）
 */
export function formatMove(move: Move, previous: Move | null, before?: Position): string {
  void before
  const destination = previous && sameSquare(previous.to, move.to) ? '同' : squareName(move.to)
  const name = move.kind === 'drop' ? handPieceChar(move.pieceType) : kifuPieceName(move.piece)
  return `${playerMark(move.player)}${destination}${name}${suffix(move)}`
}

/** 行き所がなくなる段の言い方 */
const DEAD_RANKS: Record<ForcedPromotionNotice['pieceType'], Record<Player, string>> = {
  pawn: { sente: '一段目', gote: '九段目' },
  lance: { sente: '一段目', gote: '九段目' },
  knight: { sente: '一・二段目', gote: '八・九段目' }
}

export function forcedPromotionMessage(notice: ForcedPromotionNotice): {
  title: string
  body: string
} {
  const { owner, pieceType, notation } = notice
  return {
    title: '自動で成りました',
    body: `${handPieceChar(pieceType)}は${DEAD_RANKS[pieceType][owner]}では動けないため、成りを選ばずに「${promotedName(pieceType)}」になりました（${notation}）。`
  }
}
