import { describe, expect, it } from 'vitest'
import { createGame, playMove, startGame, type Game } from '../../src/domain/game/game'
import { listLegalMoves } from '../../src/domain/cpu/legalMoves'
import { HANDICAPS, handicapPosition } from '../../src/domain/shogi/handicap'
import type { Hand, HandPieceType, Piece, Position } from '../../src/domain/shogi/types'
import { parseSfen } from './sfen'

const LETTERS = {
  king: 'K',
  rook: 'R',
  bishop: 'B',
  gold: 'G',
  silver: 'S',
  knight: 'N',
  lance: 'L',
  pawn: 'P'
}

/** 読んだ局面を確かめるための、書く側 */
function toSfen({ board, hands, turn }: Position): string {
  const cased = (letter: string, isSente: boolean) => (isSente ? letter : letter.toLowerCase())
  const piece = ({ type, owner, promoted }: Piece) =>
    (promoted ? '+' : '') + cased(LETTERS[type], owner === 'sente')
  const rows = board.map((row) =>
    row
      .map((cell) => (cell ? piece(cell) : ' '))
      .join('')
      .replace(/ +/g, (blank) => String(blank.length))
  )
  const hand = (pieces: Hand, isSente: boolean) =>
    (Object.keys(pieces) as HandPieceType[])
      .filter((type) => pieces[type] > 0)
      .map((type) => `${pieces[type] > 1 ? pieces[type] : ''}${cased(LETTERS[type], isSente)}`)
      .join('')
  const held = hand(hands.sente, true) + hand(hands.gote, false)
  return `${rows.join('/')} ${turn === 'sente' ? 'b' : 'w'} ${held || '-'} 1`
}

const START = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL'

describe('SFEN の局面を読む', () => {
  it('平手と二枚落ちの始め', () => {
    expect(parseSfen(`${START} b - 1`)).toEqual(handicapPosition(null))
    expect(parseSfen(`${START.replace('1r5b1', '9')} w - 1`)).toEqual(handicapPosition('two'))
  })

  it('成り駒と、2 枚以上の持ち駒', () => {
    const { board, hands, turn } = parseSfen('4k4/9/4+P4/9/9/9/9/9/4K4 w 2GN10p2r 5')
    expect(board[2][4]).toEqual({ type: 'pawn', owner: 'sente', promoted: true })
    expect(turn).toBe('gote')
    expect(hands.sente).toMatchObject({ gold: 2, knight: 1, pawn: 0 })
    expect(hands.gote).toMatchObject({ pawn: 10, rook: 2, gold: 0 })
  })

  it('書いて読み直すと、同じ局面になる（すべての駒落ちと、無作為に指した対局）', () => {
    let seed = 7
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (const handicap of [null, ...HANDICAPS]) {
      let game: Game = startGame(createGame(handicap))
      for (let i = 0; i < 80 && game.status === 'playing'; i += 1) {
        expect(parseSfen(toSfen(game.position))).toEqual(game.position)
        const moves = listLegalMoves(game.position)
        const played = playMove(game, moves[Math.floor(random() * moves.length)])
        if (!played.ok) throw new Error(played.reason)
        game = played.game
      }
    }
  })

  it.each([
    ['段が足りない', '9/9 b - 1'],
    ['マスが多い', `${START.replace('1r5b1', '1r5b2')} b - 1`],
    ['知らない駒', `${START.replace('1r5b1', '1x5b1')} b - 1`],
    ['成れない駒', `${START.replace('1r5b1', '+g8')} b - 1`],
    ['手番がない', START],
    ['手番が違う', `${START} x - 1`],
    ['知らない持ち駒', `${START} b K 1`],
    ['玉が 2 枚', `${START.replace('1r5b1', 'k8')} b - 1`],
    ['手番でない側に王手がかかっている', '4k4/4R4/9/9/9/9/9/9/4K4 b - 1']
  ])('読めない: %s', (_, sfen) => {
    expect(() => parseSfen(sfen)).toThrow()
  })
})
