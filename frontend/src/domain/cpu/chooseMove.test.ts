import { describe, expect, it } from 'vitest'
import { createInitialPosition } from '../shogi/board'
import type { MoveCommand } from '../shogi/moveCommand'
import { sameSquare } from '../shogi/square'
import { encodeMove } from '../shogi/moveCode'
import { isCheckmate } from '../shogi/rules'
import { THREE_MOVE_PROBLEMS } from '../tsume/problems'
import { tsumePosition } from '../tsume/tsume'
import { makePosition, sq } from '../../test/fixtures'
import { chooseMove } from './chooseMove'
import { applyCommand, listLegalMoves, toMove } from './legalMoves'
import { findMate } from './mate'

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

  describe('ゆらぎ', () => {
    const position = makePosition({ rows: MATE_OR_ROOK })
    /** 0 以上 1 未満に散らばる、決まった順の乱数で 60 回選ぶ */
    const chosen = (noise: number) => {
      let i = 0
      const random = () => ((i++ * 61) % 97) / 97
      return Array.from({ length: 60 }, () => chooseMove(position, random, { ...ONE_PLY, noise }))
    }
    const takesRook = (move: MoveCommand | null) => move !== null && sameSquare(move.to, sq('19'))

    it('飛車を取る得より小さければ、必ず取る', () => {
      expect(chosen(1500).every(takesRook)).toBe(true)
    })

    it('大きければ、取らない手も選ぶ', () => {
      expect(chosen(6000).some((move) => !takesRook(move))).toBe(true)
    })
  })

  it('指せる手がなければ null', () => {
    const position = makePosition({ rows: MATE_OR_ROOK, senteHand: { gold: 1 } })
    const mated = applyCommand(position, { kind: 'drop', pieceType: 'gold', to: sq('52') })
    expect(chooseMove(mated, first, ONE_PLY)).toBeNull()
  })

  describe('短い詰み', () => {
    const mate = { plies: 3, maxNodes: 100_000 }

    it('自分に詰みがあれば、駒得より優先して指す', () => {
      const problem = THREE_MOVE_PROBLEMS[0]
      const position = tsumePosition(problem)
      const move = chooseMove(position, first, { ...ONE_PLY, mate })
      expect(move && encodeMove(toMove(position, move))).toBe(problem.solution[0])
    })

    /** 後手は５八に金を打てば詰ませられる。先手は１九の飛車をただで取れる */
    const THREATENED = makePosition({
      rows: [
        '・ ・ v王 ・ ・ ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ v歩 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ^金',
        '^香 ^桂 ・ ・ ^王 ・ ・ ^桂 v銀'
      ],
      goteHand: { gold: 1 }
    })

    it('指した後に相手の詰みがある手は、駒得でも避ける', () => {
      const greedy = chooseMove(THREATENED, first, ONE_PLY)!
      expect(greedy).toMatchObject({ to: sq('19') })
      expect(findMate(applyCommand(THREATENED, greedy), mate).kind).toBe('mate')

      const careful = chooseMove(THREATENED, first, { ...ONE_PLY, mate })!
      expect(findMate(applyCommand(THREATENED, careful), mate).kind).toBe('none')
    })
  })
})
