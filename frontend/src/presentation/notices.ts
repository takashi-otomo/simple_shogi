import type { ForcedPromotionNotice } from '../application/gameSession'
import { handPieceChar, promotedName } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'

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
