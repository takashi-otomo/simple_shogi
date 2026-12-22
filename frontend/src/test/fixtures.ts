/**
 * テスト専用のヘルパー。実装コードに依存しない（domain の実装より先に使えるようにするため）。
 *
 * 盤面は 9 行の文字列で書く。各行は空白区切りの 9 トークンで、左から ９筋→１筋。
 *   '・' = 空き / '^歩' = 先手の歩 / 'v歩' = 後手の歩
 *   成り駒は成った字で書く: と 杏 圭 全 馬 龍
 *   王は先手・後手とも '王'（'玉' も受け付ける）
 */
import type {
  Cell,
  Hand,
  HandPieceType,
  Piece,
  PieceType,
  Player,
  Position,
  Square
} from '../domain/shogi/types'

const CHAR_TO_PIECE: Record<string, { type: PieceType; promoted: boolean }> = {
  王: { type: 'king', promoted: false },
  玉: { type: 'king', promoted: false },
  飛: { type: 'rook', promoted: false },
  龍: { type: 'rook', promoted: true },
  竜: { type: 'rook', promoted: true },
  角: { type: 'bishop', promoted: false },
  馬: { type: 'bishop', promoted: true },
  金: { type: 'gold', promoted: false },
  銀: { type: 'silver', promoted: false },
  全: { type: 'silver', promoted: true },
  桂: { type: 'knight', promoted: false },
  圭: { type: 'knight', promoted: true },
  香: { type: 'lance', promoted: false },
  杏: { type: 'lance', promoted: true },
  歩: { type: 'pawn', promoted: false },
  と: { type: 'pawn', promoted: true }
}

export function parseBoard(rows: string[]): Cell[][] {
  if (rows.length !== 9) throw new Error(`盤面は 9 行必要です（${rows.length} 行）`)
  return rows.map((line, r) => {
    const tokens = line.trim().split(/\s+/)
    if (tokens.length !== 9)
      throw new Error(`${r + 1} 行目のトークンが 9 個ではありません: ${line}`)
    return tokens.map((t): Piece | null => {
      if (t === '・') return null
      const mark = t[0]
      const def = CHAR_TO_PIECE[t.slice(1)]
      if ((mark !== '^' && mark !== 'v') || !def) throw new Error(`不正なトークン: ${t}`)
      return { type: def.type, owner: mark === '^' ? 'sente' : 'gote', promoted: def.promoted }
    })
  })
}

export function hand(partial: Partial<Hand> = {}): Hand {
  return { rook: 0, bishop: 0, gold: 0, silver: 0, knight: 0, lance: 0, pawn: 0, ...partial }
}

export function makePosition(opts: {
  rows: string[]
  turn?: Player
  senteHand?: Partial<Record<HandPieceType, number>>
  goteHand?: Partial<Record<HandPieceType, number>>
}): Position {
  return {
    board: parseBoard(opts.rows),
    hands: { sente: hand(opts.senteHand), gote: hand(opts.goteHand) },
    turn: opts.turn ?? 'sente'
  }
}

const FILE_CHARS = '１２３４５６７８９'
const RANK_CHARS = '一二三四五六七八九'

/**
 * 符号からマスを得る。'７六' / '76' のどちらも可。
 * 筋 f（1〜9）→ col = 9 - f、段 r（1〜9）→ row = r - 1
 */
export function sq(notation: string): Square {
  const chars = [...notation]
  if (chars.length !== 2) throw new Error(`不正な符号: ${notation}`)
  const toNum = (ch: string, kanji: string): number => {
    if (/[1-9]/.test(ch)) return Number(ch)
    const i = FILE_CHARS.indexOf(ch)
    if (i >= 0) return i + 1
    const k = kanji.indexOf(ch)
    if (k >= 0) return k + 1
    throw new Error(`不正な符号: ${notation}`)
  }
  const file = toNum(chars[0], '')
  const rank = toNum(chars[1], RANK_CHARS)
  return { row: rank - 1, col: 9 - file }
}

/** マスの配列を比較しやすいように '76' 形式の昇順文字列配列にする */
export function squaresToCodes(squares: readonly Square[]): string[] {
  return squares.map((s) => `${9 - s.col}${s.row + 1}`).sort()
}

/** 平手の初期局面（行文字列） */
export const INITIAL_ROWS = [
  'v香 v桂 v銀 v金 v王 v金 v銀 v桂 v香',
  '・ v飛 ・ ・ ・ ・ ・ v角 ・',
  'v歩 v歩 v歩 v歩 v歩 v歩 v歩 v歩 v歩',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '^歩 ^歩 ^歩 ^歩 ^歩 ^歩 ^歩 ^歩 ^歩',
  '・ ^角 ・ ・ ・ ・ ・ ^飛 ・',
  '^香 ^桂 ^銀 ^金 ^王 ^金 ^銀 ^桂 ^香'
]
