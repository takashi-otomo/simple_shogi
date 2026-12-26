import { describe, expect, it } from 'vitest'
import { replayMoveCodes } from '../game/replay'
import { createInitialPosition } from '../shogi/board'
import { analyzePosition, keyMove, turningPoints, type Evaluation } from './analysis'

const at = (...codes: string[]) => replayMoveCodes(codes).positions.at(-1)!
const points = (...scores: number[]): Evaluation[] => scores.map((score) => ({ score }))

describe('analyzePosition', () => {
  it('初期局面はほぼ互角', () => {
    expect(Math.abs(analyzePosition(createInitialPosition()).score)).toBeLessThan(100)
  })

  it('点は、どちらの番でも先手から見た値になる', () => {
    // 先手が角を取って馬を作った後、後手が取り返さなかった
    const senteToMove = analyzePosition(at('7776', '3334', '8822+', '9394'))
    expect(senteToMove.score).toBeGreaterThan(500)
    const goteToMove = analyzePosition(at('7776', '3334', '8822+', '9394', '2221'))
    expect(goteToMove.score).toBeGreaterThan(500)
  })

  it('詰みの局面と、短い詰みがある局面では、勝つ側を示す', () => {
    const mated = ['7776', '7162', '8844', '5354', '4462=', '5152', 'silver*53']
    expect(analyzePosition(at(...mated)).mate).toBe('sente')
    expect(analyzePosition(at(...mated.slice(0, -1))).mate).toBe('sente')
    expect(analyzePosition(createInitialPosition()).mate).toBeUndefined()
  })
})

describe('turningPoints', () => {
  it('指した側が大きく損をした手だけを挙げる', () => {
    // 1 手目（先手）は変わらず、2 手目（後手）で先手に 900 点、3 手目（先手）は得なので挙げない
    expect(turningPoints(points(0, 20, 920, 1300), 'sente')).toEqual([{ ply: 2, kind: 'swing' }])
    expect(turningPoints(points(0, -500), 'sente')).toEqual([{ ply: 1, kind: 'swing' }])
  })

  it('もう大差がついた後の動きは挙げない', () => {
    expect(turningPoints(points(4000, 4000, 9000), 'sente')).toEqual([])
    expect(turningPoints(points(-6000, -9000), 'sente')).toEqual([])
  })

  it('自分の詰みを逃した手を挙げる。詰みを保った手は挙げない', () => {
    const missed: Evaluation[] = [{ score: 3000, mate: 'sente' }, { score: 3000 }]
    expect(turningPoints(missed, 'sente')).toEqual([{ ply: 1, kind: 'missedMate' }])
    const kept: Evaluation[] = [
      { score: 3000, mate: 'sente' },
      { score: 3000, mate: 'sente' }
    ]
    expect(turningPoints(kept, 'sente')).toEqual([])
  })
})

describe('keyMove', () => {
  it('いちばん大きく損をした手を選ぶ。同じ大きさなら先の手', () => {
    expect(keyMove(points(0, -500, 700, 0), 'sente')).toEqual({ ply: 2, kind: 'swing' })
    expect(keyMove(points(0, -500, 0), 'sente')).toEqual({ ply: 1, kind: 'swing' })
  })

  it('逃した詰みは、逃した後の形勢までの差で比べる', () => {
    const missed: Evaluation[] = [{ score: 0 }, { score: 3000, mate: 'sente' }, { score: 2900 }]
    // 後手が 1 手目で詰みを許した損のほうが、先手が 2 手目で詰みを逃した損より大きい
    expect(keyMove(missed, 'gote')).toEqual({ ply: 1, kind: 'swing' })
    expect(keyMove([{ score: 3000, mate: 'sente' }, { score: 100 }], 'sente')).toEqual({
      ply: 1,
      kind: 'missedMate'
    })
  })

  it('大きく動いた手がなければ null', () => {
    expect(keyMove(points(0, 10, 20), 'sente')).toBeNull()
    expect(keyMove(points(0), 'sente')).toBeNull()
  })
})
