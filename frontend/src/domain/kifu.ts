import { pieceAt, sameSquare, squareName } from './board'
import { handPieceChar, kifuPieceName, playerMark, promotedName } from './pieces'
import { canPromote } from './promotion'
import { getLegalMoveTargets } from './rules'
import type { BoardMove, ForcedPromotionNotice, Move, Player, Position, Square } from './types'

/** 成り・不成・打の表記 */
function suffix(move: Move): string {
  if (move.kind === 'drop') return '打'
  if (move.promote) return '成'
  return canPromote(move.piece, move.from, move.to) ? '不成' : ''
}

type Action = '上' | '引' | '寄'
type Side = '右' | '左' | '直' | ''

/** 指す側から見て、from が to より右なら正、左なら負、同じ筋なら 0（先手は筋の数が小さい側が右） */
function rightness(player: Player, from: Square, to: Square): number {
  return (from.col - to.col) * (player === 'sente' ? 1 : -1)
}

function actionOf(player: Player, from: Square, to: Square): Action {
  const forward = (from.row - to.row) * (player === 'sente' ? 1 : -1)
  return forward > 0 ? '上' : forward < 0 ? '引' : '寄'
}

/**
 * 同じ種類の駒が 2 枚以上、同じマスへ合法に動けるときの「右・左・直・上・引・寄」。
 * まず動作（上・引・寄）で区別できる駒は動作だけを書く。
 * 動作が同じ駒どうしは左・右（金・銀・成駒は真っ直ぐ上がる駒に直）、
 * 位置でも 1 枚に絞れないときだけ位置と動作を並べる（左上・右引 など）。
 * 竜・馬は直を使わず、左・右は 2 枚の駒の筋を比べて決める。
 */
function disambiguation(move: BoardMove, before: Position): string {
  const player = move.player
  // 指す前の局面の手番に関わらず、指した側の駒で調べる
  const position: Position = { ...before, turn: player }
  const isLongRange = move.piece.type === 'rook' || move.piece.type === 'bishop'
  const others: Square[] = []
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const from = { row, col }
      if (sameSquare(from, move.from)) continue
      const piece = pieceAt(position.board, from)
      if (
        !piece ||
        piece.owner !== player ||
        piece.type !== move.piece.type ||
        piece.promoted !== move.piece.promoted
      ) {
        continue
      }
      if (getLegalMoveTargets(position, from).some((target) => sameSquare(target, move.to))) {
        others.push(from)
      }
    }
  }
  if (others.length === 0) return ''

  const action = actionOf(player, move.from, move.to)
  const side = (from: Square, others: Square[]): Side => {
    if (isLongRange) {
      // 竜・馬: 他の駒と筋を比べる
      const rel = others.map((o) => (from.col - o.col) * (player === 'sente' ? 1 : -1))
      if (rel.every((r) => r > 0)) return '右'
      if (rel.every((r) => r < 0)) return '左'
      return ''
    }
    const r = rightness(player, from, move.to)
    if (r > 0) return '右'
    if (r < 0) return '左'
    return actionOf(player, from, move.to) === '上' ? '直' : ''
  }

  if (others.every((o) => actionOf(player, o, move.to) !== action)) return action
  const mine = side(move.from, others)
  const sameSide = others.some(
    (o, i) => side(o, [move.from, ...others.filter((_, j) => j !== i)]) === mine
  )
  if (mine !== '' && !sameSide) return mine
  return mine === '直' ? mine : `${mine}${action}`
}

/** 例: ▲７六歩 / △同銀 / ▲２二角成 / ▲９三歩不成 / △９五角打 */
/**
 * before は指す前の局面。同じ種類の駒が 2 枚以上同じマスへ動けるとき、
 * 「右・左・上・引・寄・直」を付けるのに使う（省略すると付けない）
 */
export function formatMove(move: Move, previous: Move | null, before?: Position): string {
  const destination = previous && sameSquare(previous.to, move.to) ? '同' : squareName(move.to)
  const name = move.kind === 'drop' ? handPieceChar(move.pieceType) : kifuPieceName(move.piece)
  const hint = move.kind === 'move' && before ? disambiguation(move, before) : ''
  return `${playerMark(move.player)}${destination}${name}${hint}${suffix(move)}`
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
