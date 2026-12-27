import { describe, expect, it } from 'vitest'
import { createGame, startGame } from '../../game/game'
import { isInCheck } from '../../shogi/rules'
import type { Position } from '../../shogi/types'
import { applyCommand, listLegalMoves, toMove } from '../legalMoves'
import { DeepBoard, decodeMove, encodeCommand } from './board'

/** 種から決まる、0 以上 1 未満の乱数 */
function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

/** 無作為に指した対局の、すべての局面 */
function randomPositions(seed: number, plies: number): Position[] {
  const random = seededRandom(seed)
  const positions = [startGame(createGame()).position]
  while (positions.length < plies) {
    const position = positions.at(-1)!
    const moves = listLegalMoves(position)
    if (moves.length === 0) break
    positions.push(applyCommand(position, moves[Math.floor(random() * moves.length)]))
  }
  return positions
}

const buffer = new Int32Array(2000)

function legalMovesOf(board: DeepBoard, kind: 'all' | 'useful' = 'all'): number[] {
  const end = board.generate(buffer, 0, kind)
  return [...buffer.slice(0, end)].filter((move) => {
    board.make(move)
    const illegal = board.wasIllegal(move, buffer, 1000)
    board.unmake(move)
    return !illegal
  })
}
const sorted = (moves: readonly number[]) => [...moves].sort((a, b) => a - b)

describe.each([1, 2, 3, 4])('無作為に指した対局 %i', (seed) => {
  const positions = randomPositions(seed, 160)

  it('十分に長く指している', () => expect(positions.length).toBeGreaterThan(40))

  it('合法手が、ルールの判定と一致する', () => {
    for (const position of positions) {
      expect(sorted(legalMovesOf(new DeepBoard(position)))).toEqual(
        sorted(listLegalMoves(position).map(encodeCommand))
      )
    }
  })

  it('指した後の局面と王手が、ルールの判定と一致し、戻すと元に戻る', () => {
    for (const position of positions.filter((_, i) => i % 8 === 0)) {
      const board = new DeepBoard(position)
      const before = [[...board.cells], [...board.hands], board.low, board.high]
      for (const command of listLegalMoves(position)) {
        const next = applyCommand(position, command)
        const move = encodeCommand(command)
        const check = board.givesCheck(move)
        board.make(move)
        const expected = new DeepBoard(next)
        expect([[...board.cells], [...board.hands], board.low, board.high]).toEqual([
          [...expected.cells],
          [...expected.hands],
          expected.low,
          expected.high
        ])
        expect(check).toBe(isInCheck(next.board, next.turn))
        expect(board.isChecked(board.turn)).toBe(check)
        board.unmake(move)
        expected.takeBack(toMove(position, command))
        expect([[...board.cells], [...board.hands], board.low, board.high]).toEqual(before)
        expect([expected.low, expected.high]).toEqual([board.low, board.high])
      }
    }
  })
})

it('手の表し方を変えて戻すと、同じ手になる', () => {
  for (const position of randomPositions(5, 120)) {
    const commands = listLegalMoves(position)
    expect(commands.map((command) => decodeMove(encodeCommand(command)))).toEqual(commands)
  }
})
