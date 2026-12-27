import { describe, expect, it } from 'vitest'
import { createGame, startGame } from '../../game/game'
import { isCheckmate, isInCheck } from '../../shogi/rules'
import { TSUME_PROBLEMS } from '../../tsume/problems'
import { tsumePosition } from '../../tsume/tsume'
import { applyCommand, listLegalMoves } from '../legalMoves'
import { findMate } from '../mate'
import { findMateDeep } from './mate'

describe.each(TSUME_PROBLEMS.filter(({ solution }) => solution.length <= 7).map((p) => [p.id, p]))(
  '詰将棋 %s',
  (_, problem) => {
    if (typeof problem === 'string') return
    const position = tsumePosition(problem)
    const plies = problem.solution.length
    const limits = { plies, maxNodes: 1_000_000 }

    it('手数どおりに詰ませ、手順の最後は詰みになる', () => {
      const result = findMateDeep(position, limits)
      if (result.kind !== 'mate') throw new Error(result.kind)
      expect(result.line).toHaveLength(plies)
      const last = result.line.reduce((p, command, i) => {
        const next = applyCommand(p, command)
        if (i % 2 === 0) expect(isInCheck(next.board, next.turn)).toBe(true)
        return next
      }, position)
      expect(isCheckmate(last)).toBe(true)
    })

    it('2 手短い手数では、詰まないと答える', () => {
      if (plies > 1) {
        expect(findMateDeep(position, { ...limits, plies: plies - 2 }).kind).toBe('none')
      }
    })
  }
)

it('無作為な局面で、詰むかどうかの答えが findMate と一致する', () => {
  let position = startGame(createGame()).position
  let mates = 0
  for (let i = 0; i < 400; i += 1) {
    const moves = listLegalMoves(position)
    if (moves.length === 0) {
      position = startGame(createGame()).position
      continue
    }
    if (i % 3 === 0) {
      const expected = findMate(position, { plies: 3, maxNodes: 3_000 })
      if (expected.kind !== 'unknown') {
        const actual = findMateDeep(position, { plies: 3, maxNodes: 100_000 })
        expect(actual.kind).toBe(expected.kind)
        if (expected.kind === 'mate') mates += 1
      }
    }
    position = applyCommand(position, moves[(i * 7919 + 13) % moves.length])
  }
  expect(mates).toBeGreaterThan(0)
})

it('上限に達したら、分からないと答える', () => {
  const problem = TSUME_PROBLEMS.find(({ solution }) => solution.length === 5)!
  const position = tsumePosition(problem)
  expect(findMateDeep(position, { plies: 5, maxNodes: 1 }).kind).toBe('unknown')
  expect(findMateDeep(position, { plies: 5, maxNodes: 1_000_000, isTimeUp: () => true }).kind).toBe(
    'unknown'
  )
})

it('詰みの初手を教えると、それを先に試す', () => {
  const problem = TSUME_PROBLEMS.find(({ solution }) => solution.length === 5)!
  const position = tsumePosition(problem)
  const limits = { plies: 5, maxNodes: 1_000_000 }
  const full = findMateDeep(position, limits)
  if (full.kind !== 'mate') throw new Error(full.kind)
  const hinted = findMateDeep(position, limits, full.line[0])
  expect(hinted.kind).toBe('mate')
  expect(hinted.nodes).toBeLessThanOrEqual(full.nodes)
})
