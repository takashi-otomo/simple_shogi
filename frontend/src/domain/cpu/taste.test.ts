import { describe, expect, it } from 'vitest'
import { createInitialPosition } from '../shogi/board'
import { parseMoveCode } from '../shogi/moveCode'
import type { Position } from '../shogi/types'
import { createGame, playMove, startGame } from '../game/game'
import { chooseMove } from './chooseMove'
import { thinkingOf } from './levels'
import { tasteOf, type CpuTaste } from './taste'

const after = (codes: readonly string[]): Position =>
  codes.reduce((game, code) => {
    const result = playMove(game, parseMoveCode(code))
    if (!result.ok) throw new Error(code)
    return result.game
  }, startGame(createGame())).position
const taste = (position: Position, code: string, kind: CpuTaste) =>
  tasteOf(position, parseMoveCode(code), kind)

describe('tasteOf', () => {
  const start = createInitialPosition()
  /** 先手が指した後の、後手の番 */
  const gote = after(['1716'])

  it('歩: 端の歩ほど好む。後手でも自分から見た端で決める', () => {
    expect(taste(start, '1716', 'pawn')).toBe(1)
    expect(taste(start, '9796', 'pawn')).toBeLessThan(taste(start, '1716', 'pawn'))
    expect(taste(gote, '9394', 'pawn')).toBe(1)
    expect(taste(start, '3948', 'pawn')).toBe(0)
  })

  it('取る手: 小さい駒を取る手を好む。もともと得な、大きい駒を取る手には足さない', () => {
    expect(taste(after(['7776', '4344', '9796', '4445']), '8822', 'capture')).toBe(0)
    expect(taste(after(['7776', '4344']), '8844', 'capture')).toBe(1)
    expect(taste(after(['7776', '3334']), '8822+', 'capture')).toBe(0)
  })

  it('角: 角道を開け、角を交換して、打つ', () => {
    expect(taste(start, '7776', 'bishop')).toBe(1)
    expect(taste(gote, '3334', 'bishop')).toBe(1)
    expect(taste(start, '2726', 'bishop')).toBe(0)
    expect(taste(after(['7776', '3334']), '8822', 'bishop')).toBe(1)
    expect(taste(after(['7776', '3334', '8822+', '3122']), 'bishop*55', 'bishop')).toBe(1)
  })

  it('打つ手: 持ち駒を打つ手だけを好む', () => {
    const inHand = after(['7776', '3334', '8822+', '3122'])
    expect(taste(inHand, 'bishop*55', 'drop')).toBe(1)
    expect(taste(inHand, '2726', 'drop')).toBe(0)
  })

  it('飛車: 飛車の前の歩と、前へ出る飛車を好む', () => {
    expect(taste(start, '2726', 'rook')).toBe(1)
    expect(taste(start, '7776', 'rook')).toBe(0)
    expect(taste(gote, '8384', 'rook')).toBe(1)
    expect(taste(start, '2858', 'rook')).toBe(0)
    expect(taste(after(['2726', '8384', '2625', '8485']), '2826', 'rook')).toBe(1)
  })

  it('桂馬: 桂馬を跳ねる手を好む', () => {
    const open = after(['7776', '3334'])
    expect(taste(open, '8977', 'knight')).toBe(1)
    expect(taste(open, '8877', 'knight')).toBe(0)
  })
})

describe('chooseMove の好きな手', () => {
  it('好きな手を選びやすくなるが、大きく損をする手は選ばない', () => {
    const start = createInitialPosition()
    let state = 7
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647
    const count = (kind?: CpuTaste) =>
      Array.from({ length: 60 }, () =>
        chooseMove(start, random, { ...thinkingOf(3), taste: kind })
      ).filter((move) => move && tasteOf(start, move, 'pawn') > 0).length
    expect(count('pawn')).toBeGreaterThan(count() * 1.2)

    // ８八の角を取られる局面では、好きな端の歩より、取り合いの得を選ぶ
    const threatened = after(['7776', '3334', '9796', '2288+'])
    for (let i = 0; i < 20; i += 1) {
      const move = chooseMove(threatened, random, { ...thinkingOf(6), taste: 'pawn' })
      expect(move).toMatchObject({ to: { row: 7, col: 1 } })
    }
  })
})
