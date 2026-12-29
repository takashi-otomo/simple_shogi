/**
 * 棋譜を KIF 形式（UTF-8）の文字列にする。
 * 盤の座標は domain/shogi/square.ts の冒頭を参照（col 0 = ９筋、row 0 = 一段目）。
 */
import { handicapName, sideTitle, type Handicap } from '../../domain/shogi/handicap'
import { handPieceChar, kifuPieceName } from '../../domain/shogi/pieces'
import { canPromote } from '../../domain/shogi/promotion'
import { sameSquare, squareCode, squareName } from '../../domain/shogi/square'
import type { EndReason } from '../../domain/game/types'
import type { Move, Player } from '../../domain/shogi/types'

export interface KifInput {
  /** 指した順 */
  moves: readonly Move[]
  /** ISO 8601 */
  startedAt?: string
  endedAt?: string
  /** 駒落ち。null や省略なら平手 */
  handicap?: Handicap | null
  /** 省略時は「先手」「後手」（駒落ちでは「下手」「上手」） */
  players?: { sente: string; gote: string }
  /** 対局中なら省略 */
  result?: { winner: Player | null; endReason: EndReason }
}

const pad = (n: number, width = 2): string => String(n).padStart(width, '0')

/** ISO 8601 をローカル時刻の「2026/12/19 10:00:00」にする。読めなければ null */
function formatDateTime(iso: string): string | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const date = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`
  return `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** 駒の名前。KIF では王将は先手・後手とも「玉」 */
function pieceName(move: Extract<Move, { kind: 'move' }>): string {
  return move.piece.type === 'king' ? '玉' : kifuPieceName(move.piece)
}

function moveText(move: Move, prev: Move | null): string {
  const same = prev && sameSquare(prev.to, move.to)
  const dest = same ? '同　' : squareName(move.to)
  if (move.kind === 'drop') return `${dest}${handPieceChar(move.pieceType)}打`
  const suffix = move.promote ? '成' : canPromote(move.piece, move.from, move.to) ? '不成' : ''
  const from = `(${squareCode(move.from)})`
  return `${dest}${pieceName(move)}${suffix}${from}`
}

const line = (n: number, text: string): string => `${String(n).padStart(4, ' ')} ${text}`

/** 勝者のない終わり方の、KIF での書き方 */
const WINNERLESS: Partial<Record<EndReason, string>> = {
  repetition: '千日手',
  moveLimit: '持将棋',
  stopped: '中断'
}

export function toKif(input: KifInput): string {
  const { moves, startedAt, endedAt, handicap = null, players, result } = input
  const title = (player: Player) => sideTitle(player, handicap)
  const lines = ['# ---- シンプル将棋 棋譜ファイル ----']
  const start = startedAt ? formatDateTime(startedAt) : null
  const end = endedAt ? formatDateTime(endedAt) : null
  if (start) lines.push(`開始日時：${start}`)
  if (end) lines.push(`終了日時：${end}`)
  lines.push(`手合割：${handicap ? handicapName(handicap) : '平手'}`)
  for (const player of ['sente', 'gote'] as const) {
    lines.push(`${title(player)}：${players?.[player] ?? title(player)}`)
  }
  lines.push('手数----指手---------消費時間--')

  moves.forEach((move, i) => lines.push(line(i + 1, moveText(move, moves[i - 1] ?? null))))

  if (result) {
    const next = moves.length + 1
    // 次に指す側（平手は先手から、駒落ちは上手から交互）
    const sentesTurn = (moves.length % 2 === 0) === (handicap === null)
    const mover: Player = sentesTurn ? 'sente' : 'gote'
    switch (result.endReason) {
      case 'resign':
        lines.push(line(next, '投了'))
        break
      // 指せる手がない負けは KIF に決まった書き方がないので、同じく手番の側が負ける「詰み」で書く
      case 'checkmate':
      case 'noMoves':
        lines.push(line(next, '詰み'))
        break
      case 'repetition':
        lines.push(line(next, '千日手'))
        break
      case 'perpetualCheck':
        // 王手をかけ続けた側が負け。その行を指す側から見て、負けなら反則負け、勝ちなら反則勝ち
        lines.push(line(next, result.winner === mover ? '反則勝ち' : '反則負け'))
        break
      case 'stopped':
        lines.push(line(next, '中断'))
        break
      case 'moveLimit':
        // KIF に手数の上限の書き方がないので、同じく引き分けの「持将棋」で書く
        lines.push(line(next, '持将棋'))
        break
      // 時間切れは手番の側が負ける。通信切れは KIF に決まった書き方がないので、同じに書く
      case 'timeout':
      case 'abandoned':
        lines.push(line(next, '切れ負け'))
        break
    }
    lines.push(
      result.winner
        ? `まで${moves.length}手で${title(result.winner)}の勝ち`
        : `まで${moves.length}手で${WINNERLESS[result.endReason]}`
    )
  }
  return lines.join('\n')
}

/**
 * 書き出すファイルの名前。開始日時（ローカル時刻）から作る。例: shogi_20261219_1000.kifu
 * @param fallback 開始日時を読めないときに使う時刻
 */
export function kifFileName(startedAt: string, fallback: Date): string {
  const parsed = new Date(startedAt)
  const d = Number.isNaN(parsed.getTime()) ? fallback : parsed
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
  return `shogi_${date}_${pad(d.getHours())}${pad(d.getMinutes())}.kifu`
}
