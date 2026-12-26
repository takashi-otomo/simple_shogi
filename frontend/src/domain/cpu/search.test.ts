import { describe, expect, it } from 'vitest'
import { encodeMove } from '../shogi/moveCode'
import { opponent } from '../shogi/pieces'
import { positionKey } from '../shogi/repetition'
import { isCheckmate, isInCheck } from '../shogi/rules'
import type { KifuEntry, Position } from '../shogi/types'
import { THREE_MOVE_PROBLEMS } from '../tsume/problems'
import { tsumePosition } from '../tsume/tsume'
import { makePosition, sq } from '../../test/fixtures'
import { evaluate } from './evaluate'
import { applyCommand, listCaptures, listLegalMoves, toMove } from './legalMoves'
import { MATE_SCORE, QUIESCENCE_PLIES, search } from './search'

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'

/** 枝刈りをしない単純な読み。search と同じ点になるはず */
function plain(position: Position, depth: number, quiescence: boolean, ply = 0): number {
  const inCheck = isInCheck(position.board, position.turn)
  if (depth <= 0) {
    if (isCheckmate(position)) return -(MATE_SCORE - ply)
    const stand = evaluate(position, position.turn)
    if (!quiescence || depth <= -QUIESCENCE_PLIES) return stand
    const scores = (inCheck ? listLegalMoves(position) : listCaptures(position)).map(
      (m) => -plain(applyCommand(position, m), depth - 1, quiescence, ply + 1)
    )
    return Math.max(...scores, ...(inCheck ? [] : [stand]))
  }
  const scores = listLegalMoves(position).map(
    (m) => -plain(applyCommand(position, m), depth - 1, quiescence, ply + 1)
  )
  return scores.length === 0 ? -(MATE_SCORE - ply) : Math.max(...scores)
}

/** 駒の取り合いがある、駒の少ない局面 */
const FIGHT = [
  '・ ・ ・ ・ v王 ・ ・ ・ ・',
  '・ ・ ・ ・ v金 ・ ・ ・ ・',
  '・ ・ ・ ・ v歩 ・ v銀 ・ ・',
  '・ ・ ・ ・ ・ v歩 ・ ・ ・',
  '・ ・ ・ ・ ^歩 ・ ^銀 ・ ・',
  '・ ・ ・ ・ ・ ^歩 ・ ・ ・',
  EMPTY,
  '・ ・ ・ ・ ^金 ・ ・ ・ ・',
  '・ ・ ・ ・ ^王 ・ ・ ・ ・'
]
const FIGHT_POSITIONS: [string, Position][] = [
  ['先手番', makePosition({ rows: FIGHT })],
  ['後手番', makePosition({ rows: FIGHT, turn: 'gote' })],
  ['持ち駒あり', makePosition({ rows: FIGHT, goteHand: { pawn: 1 } })]
]

describe('search', () => {
  describe.each(FIGHT_POSITIONS)('枝刈りをしない読みと同じ点になる: %s', (_, position) => {
    it.each([
      [1, false],
      [2, false],
      [3, false],
      [1, true],
      [2, true]
    ])('深さ %i、静止探索 %s', (depth, quiescence) => {
      const result = search(position, { depth, quiescence })
      expect(result.depth).toBe(depth)
      expect(result.candidates[0].score).toBe(plain(position, depth, quiescence))
    })
  })

  it('幅を指定すると、最善との差がその幅に入る手をすべて、正しい点で返す', () => {
    const position = makePosition({ rows: FIGHT })
    const scores = listLegalMoves(position).map((command) => ({
      command,
      score: -plain(applyCommand(position, command), 1, false, 1)
    }))
    const best = Math.max(...scores.map((s) => s.score))
    const expected = scores.filter((s) => s.score >= best - 300)
    const { candidates } = search(position, { depth: 2, quiescence: false, margin: 300 })
    expect(candidates).toHaveLength(expected.length)
    expect(candidates).toEqual(expect.arrayContaining(expected))
    expect(expected.length).toBeGreaterThan(1)
  })

  /** ５五の歩は５四の歩に守られている。飛車で取ると取り返される */
  const GUARDED = makePosition({
    rows: [
      '・ ・ ・ ・ v王 ・ ・ ・ ・',
      EMPTY,
      EMPTY,
      '・ ・ ・ ・ v銀 ・ ・ ・ ・',
      '・ ・ ・ ・ v歩 ・ ・ ・ ・',
      EMPTY,
      EMPTY,
      '・ ・ ・ ・ ^飛 ・ ・ ・ ・',
      '^王 ・ ・ ・ ・ ・ ・ ・ ・'
    ]
  })
  const takesPawn = { command: { to: sq('55') } }

  it('取り返される駒は、相手の返し手まで読めば取らない', () => {
    const top = (depth: number, quiescence: boolean) =>
      search(GUARDED, { depth, quiescence }).candidates[0]
    expect(top(1, false)).toMatchObject(takesPawn)
    expect(top(2, false)).not.toMatchObject(takesPawn)
    expect(top(1, true)).not.toMatchObject(takesPawn)
  })

  it('局面の数の上限に達したら、読み終えた深さの答えを返す', () => {
    const position = makePosition({ rows: FIGHT })
    const full = search(position, { depth: 2, quiescence: true })
    const limited = search(position, { depth: 9, quiescence: true, maxNodes: full.nodes + 1 })
    expect(limited.depth).toBe(2)
    expect(limited.candidates).toEqual(full.candidates)
    expect(search(position, { depth: 9, quiescence: true, maxNodes: 1 }).depth).toBe(1)
  })

  it('短い手数の詰みを選び、詰みが見つかればそれ以上は読まない', () => {
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        EMPTY,
        '・ ・ ・ ・ ^歩 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { gold: 2 }
    })
    const result = search(position, { depth: 5, quiescence: true })
    expect(result.depth).toBe(1)
    expect(result.candidates[0]).toEqual({
      command: { kind: 'drop', pieceType: 'gold', to: sq('52') },
      score: MATE_SCORE - 1
    })
  })

  describe('千日手', () => {
    const position = makePosition({ rows: FIGHT, senteHand: { rook: 1 } })
    /** 離れた飛車の王手 */
    const best = { kind: 'drop', pieceType: 'rook', to: sq('11') } as const
    const repeated = positionKey(applyCommand(position, best))
    /** best（王手）を指すと 4 回目の同じ局面になる、これまでの対局 */
    const past = (check: boolean) => {
      const entry = (player: 'sente' | 'gote'): KifuEntry => ({
        move: { kind: 'drop', player, to: sq('55'), pieceType: 'pawn' },
        notation: '',
        forcedPromotion: false,
        check: check && player === 'sente'
      })
      const sides = Array.from({ length: 5 }, (_, i) =>
        i % 2 === 0 ? ('gote' as const) : ('sente' as const)
      )
      return {
        positionHistory: [repeated, 'a', repeated, 'a', repeated, positionKey(position)],
        kifu: sides.map(entry)
      }
    }
    const scoreOfBest = (p: ReturnType<typeof past>) =>
      search(position, { depth: 1, quiescence: false, margin: MATE_SCORE * 2 }, p).candidates.find(
        (c) => JSON.stringify(c.command) === JSON.stringify(best)
      )?.score

    it('引き分けになる手は 0 点', () => {
      expect(scoreOfBest(past(false))).toBe(0)
    })

    it('連続王手で負けになる手は、詰まされるのと同じ点', () => {
      expect(scoreOfBest(past(true))).toBe(-(MATE_SCORE - 1))
    })
  })

  it('指せる手がなければ候補は空', () => {
    const mated = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        '・ ・ ・ ・ ^金 ・ ・ ・ ・',
        '・ ・ ・ ・ ^歩 ・ ・ ・ ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      turn: opponent('sente')
    })
    expect(search(mated, { depth: 3, quiescence: true }).candidates).toEqual([])
  })
})

describe('詰将棋の 3 手詰', () => {
  // 王手でない手から始めても 3 手で詰む問題があるので、正解の初手が最善の候補に入ることを確かめる
  it.each(THREE_MOVE_PROBLEMS.map((p) => [p.id, p] as const))(
    '%s を解く',
    (_, problem) => {
      const position = tsumePosition(problem)
      const { candidates } = search(position, { depth: 3, quiescence: false })
      expect(candidates[0].score).toBe(MATE_SCORE - 3)
      expect(candidates.map(({ command }) => encodeMove(toMove(position, command)))).toContain(
        problem.solution[0]
      )
    },
    30_000
  )
})
