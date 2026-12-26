import { describe, expect, it } from 'vitest'
import { createInitialPosition } from '../shogi/board'
import { isCheckmate } from '../shogi/rules'
import { makePosition, sq } from '../../test/fixtures'
import { chooseMove } from './chooseMove'
import { applyCommand, listLegalMoves } from './legalMoves'

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'
const first = () => 0
const ONE_PLY = { depth: 1, quiescence: false }

/** ５二に金を打てば詰み。１九の飛車をただで取ることもできる */
const MATE_OR_ROOK = [
  '・ ・ ・ ・ v王 ・ ・ ・ ・',
  EMPTY,
  '・ ・ ・ ・ ^歩 ・ ・ ・ ・',
  EMPTY,
  EMPTY,
  EMPTY,
  '^王 ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ^金',
  '・ ・ ・ ・ ・ ・ ・ ・ v飛'
]

describe('chooseMove', () => {
  it('1 手で詰ませられるなら、駒を取るより詰ませる', () => {
    const position = makePosition({ rows: MATE_OR_ROOK, senteHand: { gold: 1 } })
    const move = chooseMove(position, first, ONE_PLY)
    expect(move && isCheckmate(applyCommand(position, move))).toBe(true)
  })

  it('後手でも詰ませる', () => {
    const position = makePosition({
      rows: [
        'v王 ・ ・ ・ ・ ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ v歩 ・ ・ ・ ・',
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      turn: 'gote',
      goteHand: { gold: 1 }
    })
    const move = chooseMove(position, first, ONE_PLY)
    expect(move).toEqual({ kind: 'drop', pieceType: 'gold', to: sq('58') })
  })

  it('ただで取れる駒があれば取る', () => {
    const position = makePosition({ rows: MATE_OR_ROOK })
    expect(chooseMove(position, first, ONE_PLY)).toMatchObject({ kind: 'move', to: sq('19') })
  })

  it('乱数が同じなら同じ手、違えば別の手も選ぶ', () => {
    const position = createInitialPosition()
    expect(chooseMove(position, () => 0.5, ONE_PLY)).toEqual(
      chooseMove(position, () => 0.5, ONE_PLY)
    )
    expect(chooseMove(position, () => 0, ONE_PLY)).not.toEqual(
      chooseMove(position, () => 0.999, ONE_PLY)
    )
  })

  it('同じ点の手は、どれも選ばれうる', () => {
    const position = createInitialPosition()
    const moves = listLegalMoves(position)
    const chosen = moves.map((_, i) =>
      chooseMove(position, () => (i + 0.5) / moves.length, ONE_PLY)
    )
    expect(new Set(chosen.map((m) => JSON.stringify(m))).size).toBe(moves.length)
  })

  it('指せる手がなければ null', () => {
    const position = makePosition({ rows: MATE_OR_ROOK, senteHand: { gold: 1 } })
    const mated = applyCommand(position, { kind: 'drop', pieceType: 'gold', to: sq('52') })
    expect(chooseMove(mated, first, ONE_PLY)).toBeNull()
  })
})
