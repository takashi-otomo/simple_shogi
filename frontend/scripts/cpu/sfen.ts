/** SFEN（USI の局面の書き方）を読む。決まりの説明は docs/usi-protocol.md の 3 */
import { opponent } from '../../src/domain/shogi/pieces'
import { isInCheck } from '../../src/domain/shogi/rules'
import type {
  Cell,
  Hand,
  HandPieceType,
  PieceType,
  Player,
  Position
} from '../../src/domain/shogi/types'

const PIECES: Readonly<Record<string, PieceType>> = {
  K: 'king',
  R: 'rook',
  B: 'bishop',
  G: 'gold',
  S: 'silver',
  N: 'knight',
  L: 'lance',
  P: 'pawn'
}
const SIZE = 9

/** 大文字は先手、小文字は後手の駒 */
const ownerOf = (letter: string): Player => (letter === letter.toUpperCase() ? 'sente' : 'gote')

function readRow(text: string): Cell[] {
  const row: Cell[] = []
  for (const [code] of text.matchAll(/\+?./g)) {
    if (/^[1-9]$/.test(code)) {
      row.push(...Array<null>(Number(code)).fill(null))
      continue
    }
    const letter = code.at(-1)!
    const type = PIECES[letter.toUpperCase()]
    const promoted = code.length === 2
    if (!type || (promoted && (type === 'king' || type === 'gold'))) {
      throw new Error(`読めない駒: ${code}`)
    }
    row.push({ type, owner: ownerOf(letter), promoted })
  }
  if (row.length !== SIZE) throw new Error(`段のマスが 9 つでない: ${text}`)
  return row
}

const emptyHand = (): Record<HandPieceType, number> => ({
  rook: 0,
  bishop: 0,
  gold: 0,
  silver: 0,
  knight: 0,
  lance: 0,
  pawn: 0
})

function readHands(text: string): Record<Player, Hand> {
  const hands = { sente: emptyHand(), gote: emptyHand() }
  if (text === '-') return hands
  if (!/^(\d*[RBGSNLP])+$/i.test(text)) throw new Error(`読めない持ち駒: ${text}`)
  for (const [, count, letter] of text.matchAll(/(\d*)([A-Z])/gi)) {
    const type = PIECES[letter.toUpperCase()] as HandPieceType
    hands[ownerOf(letter)][type] += count ? Number(count) : 1
  }
  return hands
}

/** 「盤 手番 持ち駒 手数」を局面にする。読めなければ理由を投げる。手数は使わない */
export function parseSfen(sfen: string): Position {
  const [boardText, turnText, handsText = ''] = sfen.trim().split(/\s+/)
  const board = boardText.split('/').map(readRow)
  if (board.length !== SIZE) throw new Error(`段が 9 つでない: ${boardText}`)
  if (turnText !== 'b' && turnText !== 'w') throw new Error(`読めない手番: ${turnText}`)
  const turn = turnText === 'b' ? 'sente' : 'gote'

  for (const player of ['sente', 'gote'] as const) {
    const kings = board.flat().filter((cell) => cell?.type === 'king' && cell.owner === player)
    if (kings.length > 1) throw new Error('同じ側の玉が 2 枚ある')
  }
  if (isInCheck(board, opponent(turn))) throw new Error('手番でない側に王手がかかっている')
  return { board, hands: readHands(handsText), turn }
}
