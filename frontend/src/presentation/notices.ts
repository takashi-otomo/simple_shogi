import { WATCH_MOVE_LIMIT } from '../application/cpuWatch'
import type { ForcedPromotionNotice, Notice } from '../application/gameSession'
import { handPieceChar, playerName, promotedName } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'

/** 行き所がなくなる段の言い方 */
const DEAD_RANKS: Record<ForcedPromotionNotice['pieceType'], Record<Player, string>> = {
  pawn: { sente: '一段目', gote: '九段目' },
  lance: { sente: '一段目', gote: '九段目' },
  knight: { sente: '一・二段目', gote: '八・九段目' }
}

interface NoticeMessage {
  title: string
  body: string
}

export function noticeMessage(notice: Notice): NoticeMessage {
  if (notice.kind === 'forcedPromotion') return forcedPromotionMessage(notice)
  if (notice.kind === 'furigoma') {
    const first =
      notice.humanSide === 'sente'
        ? 'あなたから指します'
        : `${notice.online ? '相手' : 'CPU '}から指します`
    return {
      title: '振り駒の結果',
      body: `あなたは${playerName(notice.humanSide)}です。${first}。`
    }
  }
  if (notice.kind === 'watchLimit') {
    return {
      title: '観戦を終えました',
      body: `${WATCH_MOVE_LIMIT}手に達したので観戦を終えました。`
    }
  }
  return {
    title: 'CPU が簡単な読みで指しました',
    body: 'CPU の思考を動かせなかったため、いつもより弱い手になることがあります。ページを読み込み直すと直ることがあります。'
  }
}

export function forcedPromotionMessage(notice: ForcedPromotionNotice): NoticeMessage {
  const { owner, pieceType, notation } = notice
  return {
    title: '自動で成りました',
    body: `${handPieceChar(pieceType)}は${DEAD_RANKS[pieceType][owner]}では動けないため、成りを選ばずに「${promotedName(pieceType)}」になりました（${notation}）。`
  }
}
