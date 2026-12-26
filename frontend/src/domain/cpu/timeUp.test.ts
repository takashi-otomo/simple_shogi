import { describe, expect, it } from 'vitest'
import { replayMoveCodes } from '../game/replay'
import { chooseMove } from './chooseMove'
import { listLegalMoves } from './legalMoves'
import { thinkingOf } from './levels'
import { findMate } from './mate'
import { search } from './search'

const position = replayMoveCodes(['7776', '3334', '2726', '8384', '2625', '8485']).positions.at(-1)!
const always = () => true
const never = () => false

describe('時間切れで読むのをやめる', () => {
  it('はじめから時間切れでも、1 手読みの点を付けた手を返す', () => {
    const result = search(position, { depth: 5, quiescence: true, isTimeUp: always })
    expect(result.depth).toBe(1)
    expect(result.candidates.length).toBeGreaterThan(0)
    expect(result.nodes).toBeLessThan(200)
  })

  it('途中で時間切れになったら、読み終えた深さの結果を返す', () => {
    const limits = { depth: 3, quiescence: false }
    const full = search(position, { ...limits, depth: 2 })
    let calls = 0
    const isTimeUp = () => (calls += 1) > full.nodes / 64 + 1
    const stopped = search(position, { ...limits, isTimeUp })
    expect(stopped.depth).toBe(2)
    expect(stopped.candidates).toEqual(full.candidates)
  })

  it('詰み探しは「分からない」で終わる', () => {
    expect(findMate(position, { plies: 5, maxNodes: 1e6, isTimeUp: always }).kind).toBe('unknown')
  })

  it('段階 10 でも、時間切れならすぐに合法手を返す', () => {
    const move = chooseMove(position, () => 0, { ...thinkingOf(10), isTimeUp: always })
    expect(listLegalMoves(position)).toContainEqual(move)
  })

  it('時間が残っていれば、時間を見ないときと同じ手を指す', () => {
    const pick = (isTimeUp?: () => boolean) =>
      chooseMove(position, () => 0.5, { ...thinkingOf(8), isTimeUp })
    expect(pick(never)).toEqual(pick())
  })
})

describe('長く考える', () => {
  it('候補の手が競っているときだけ、もっと深く読む', () => {
    /** 時間切れかを確かめた回数。読んだ局面の数にほぼ比例する */
    const checksOf = (codes: string[]) => {
      let checks = 0
      const isTimeUp = () => {
        checks += 1
        return false
      }
      const longer = { depth: 2, maxNodes: 5_000 }
      const start = replayMoveCodes(codes).positions.at(-1)!
      chooseMove(start, () => 0, { depth: 1, quiescence: true, isTimeUp, longer })
      return checks
    }
    // 初期局面は互角の手が多い。角を取られた直後は、取り返すほかは大きく損をする
    expect(checksOf([])).toBeGreaterThan(10)
    expect(checksOf(['7776', '3334', '8822+'])).toBeLessThan(10)
  })
})
