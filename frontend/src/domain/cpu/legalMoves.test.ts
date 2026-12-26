import { describe, expect, it } from 'vitest'
import { createGameFrom, playMove } from '../game/game'
import { createInitialPosition } from '../shogi/board'
import type { MoveCommand } from '../shogi/moveCommand'
import { HAND_ORDER } from '../shogi/pieces'
import { ALL_SQUARES, squareCode } from '../shogi/square'
import type { Position } from '../shogi/types'
import { makePosition } from '../../test/fixtures'
import { applyCommand, listCaptures, listLegalMoves } from './legalMoves'

const code = (m: MoveCommand) =>
  m.kind === 'drop'
    ? `${m.pieceType}*${squareCode(m.to)}`
    : `${squareCode(m.from)}${squareCode(m.to)}${m.promote ? '+' : ''}`

/** 考えられる指定を総当たりし、対局のルール（playMove）が受け付けたものを集める */
function acceptedByGame(position: Position): string[] {
  const game = createGameFrom(position)
  const accepted = new Set<string>()
  const attempt = (command: MoveCommand) => {
    const result = playMove(game, command)
    if (!result.ok) return
    const { move } = result.entry
    accepted.add(
      code(
        move.kind === 'drop'
          ? { kind: 'drop', pieceType: move.pieceType, to: move.to }
          : { kind: 'move', from: move.from, to: move.to, promote: move.promote }
      )
    )
  }
  for (const to of ALL_SQUARES) {
    for (const pieceType of HAND_ORDER) attempt({ kind: 'drop', pieceType, to })
    for (const from of ALL_SQUARES) {
      if (position.board[from.row][from.col]?.owner !== position.turn) continue
      attempt({ kind: 'move', from, to, promote: true })
      attempt({ kind: 'move', from, to, promote: false })
    }
  }
  return [...accepted].sort()
}

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'

/** 二歩・行き所のない駒・成りの選択がある局面 */
const MIXED = [
  '・ ・ ・ ・ v王 ・ ・ ・ ・',
  '・ ・ ^桂 ・ ・ ・ ・ ^歩 ・',
  '^銀 ・ ・ ・ ・ ・ ・ ・ ^香',
  '・ ・ ・ ^桂 ・ ・ ・ ・ ・',
  EMPTY,
  '・ ・ ・ ・ ・ v角 ・ ・ ・',
  '・ ・ ^歩 ・ ・ ・ ・ ・ ・',
  '・ ^飛 ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ^王 ・ ・ ・ ・'
]
const FULL_HAND = { rook: 1, bishop: 1, gold: 1, silver: 1, knight: 1, lance: 1, pawn: 2 }

/** １二に歩を打つと打ち歩詰になる局面 */
const PAWN_DROP_MATE = [
  '・ ・ ・ ・ ・ ・ ・ v桂 v王',
  EMPTY,
  '・ ・ ・ ・ ・ ・ ・ ^金 ・',
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  '・ ・ ・ ・ ^王 ・ ・ ・ ・'
]

describe('listLegalMoves', () => {
  it('平手の初期局面では 30 手ある', () => {
    expect(listLegalMoves(createInitialPosition())).toHaveLength(30)
  })

  it.each<[string, Position]>([
    ['初期局面', createInitialPosition()],
    [
      '二歩・行き所のない駒・成りの選択がある（先手）',
      makePosition({ rows: MIXED, senteHand: FULL_HAND })
    ],
    [
      '同じ局面の後手',
      makePosition({ rows: MIXED, turn: 'gote', goteHand: { gold: 1, knight: 1, pawn: 1 } })
    ],
    ['打ち歩詰がある', makePosition({ rows: PAWN_DROP_MATE, senteHand: { pawn: 1, lance: 1 } })]
  ])('対局のルールが受け付ける手と一致する: %s', (_, position) => {
    const listed = listLegalMoves(position).map(code)
    expect(new Set(listed).size).toBe(listed.length)
    expect([...listed].sort()).toEqual(acceptedByGame(position))
  })

  it('打ち歩詰の手は並べず、同じマスに香を打つ手は並べる', () => {
    const moves = listLegalMoves(
      makePosition({ rows: PAWN_DROP_MATE, senteHand: { pawn: 1, lance: 1 } })
    ).map(code)
    expect(moves).not.toContain('pawn*12')
    expect(moves).toContain('lance*12')
  })
})

describe('applyCommand', () => {
  it('すべての合法手で、対局で指した後と同じ局面になる', () => {
    const position = makePosition({ rows: MIXED, senteHand: FULL_HAND })
    for (const command of listLegalMoves(position)) {
      const played = playMove(createGameFrom(position), command)
      expect(played.ok && played.game.position).toEqual(applyCommand(position, command))
    }
  })
})

describe('listCaptures', () => {
  it.each(['sente', 'gote'] as const)('合法手のうち、駒を取る手と一致する: %s', (turn) => {
    const position = makePosition({ rows: MIXED, turn, senteHand: FULL_HAND })
    const captures = listLegalMoves(position).filter(
      (m) => m.kind === 'move' && position.board[m.to.row][m.to.col] !== null
    )
    expect(listCaptures(position)).toEqual(captures)
  })
})
