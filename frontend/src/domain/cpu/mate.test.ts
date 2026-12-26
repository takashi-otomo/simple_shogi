import { describe, expect, it } from 'vitest'
import { encodeMove } from '../shogi/moveCode'
import { isCheckmate, isInCheck } from '../shogi/rules'
import type { Position } from '../shogi/types'
import { TSUME_PROBLEMS } from '../tsume/problems'
import { tsumePosition } from '../tsume/tsume'
import { makePosition } from '../../test/fixtures'
import { applyCommand, toMove } from './legalMoves'
import { findMate } from './mate'

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'
const LIMITS = { plies: 5, maxNodes: 1_000_000 }

const shortProblems = TSUME_PROBLEMS.filter(({ solution }) => solution.length <= 5)

describe('詰将棋の 1・3・5 手詰', () => {
  it('対象は 100 問', () => expect(shortProblems).toHaveLength(100))

  it.each(shortProblems.map((p) => [p.id, p] as const))(
    '%s を、同じ初手と手数で解く',
    (_, problem) => {
      const position = tsumePosition(problem)
      const result = findMate(position, LIMITS)
      if (result.kind !== 'mate') throw new Error(result.kind)
      expect(encodeMove(toMove(position, result.line[0]))).toBe(problem.solution[0])
      expect(result.line).toHaveLength(problem.solution.length)
      // 手順のとおりに指すと、王手の連続で詰む
      let current: Position = position
      result.line.forEach((command, i) => {
        current = applyCommand(current, command)
        if (i % 2 === 0) expect(isInCheck(current.board, current.turn)).toBe(true)
      })
      expect(isCheckmate(current)).toBe(true)
    },
    30_000
  )
})

describe('findMate', () => {
  /** ５二に金を打てば詰み */
  const rows = [
    '・ ・ ・ ・ v王 ・ ・ ・ ・',
    EMPTY,
    '・ ・ ・ ・ ^歩 ・ ・ ・ ・',
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY
  ]

  it('自分の王が王手されていて、詰ます手では防げないなら「詰まない」', () => {
    const attacked = [...rows, 'v飛 ・ ・ ・ ^王 ・ ・ ・ ・']
    const safe = [...rows, '・ ・ ・ ・ ^王 ・ ・ ・ ・']
    const find = (r: string[]) =>
      findMate(makePosition({ rows: r, senteHand: { gold: 1 } }), { ...LIMITS, plies: 1 })
    expect(find(safe).kind).toBe('mate')
    expect(find(attacked).kind).toBe('none')
  })

  it('受ける手が王手になるときは、その王手を防ぎながら続ける', () => {
    // ５二金に△同飛（開いた筋で先手の王に王手）。受けの手が王手でも、そこから詰まなければ「詰まない」
    const position = makePosition({
      rows: [
        'v飛 ・ ・ ・ v王 ・ ・ ・ ・',
        'v飛 ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^香 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { gold: 1 }
    })
    expect(findMate(position, { ...LIMITS, plies: 3 }).kind).toBe('none')
  })

  it('調べる量の上限に達したら「分からない」と答える', () => {
    const problem = shortProblems.find(({ solution }) => solution.length === 5)!
    expect(findMate(tsumePosition(problem), { plies: 5, maxNodes: 10 }).kind).toBe('unknown')
  })

  it('手数の上限より長い詰みは「その手数以内では詰まない」', () => {
    const problem = shortProblems.find(({ solution }) => solution.length === 3)!
    expect(findMate(tsumePosition(problem), { ...LIMITS, plies: 1 }).kind).toBe('none')
  })
})

describe('findMate の hint', () => {
  const problem = TSUME_PROBLEMS.find(({ solution }) => solution.length === 3)!
  const position = tsumePosition(problem)
  const limits = { plies: 3, maxNodes: 100_000 }
  const full = findMate(position, limits)
  const first = full.kind === 'mate' ? full.line[0] : undefined

  it('詰む初手を渡すと、少ない量で詰みを見つける', () => {
    const hinted = findMate(position, limits, first)
    expect(hinted.kind).toBe('mate')
    expect(hinted.nodes).toBeLessThan(full.nodes)
  })

  it('指せない手を渡しても、結果は変わらない', () => {
    const illegal = {
      kind: 'move',
      from: { row: 4, col: 4 },
      to: { row: 4, col: 4 },
      promote: false
    }
    expect(findMate(position, limits, illegal as typeof first)).toEqual(full)
  })
})
