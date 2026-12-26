import { describe, expect, it } from 'vitest'
import { createInitialPosition } from '../shogi/board'
import { chooseMove } from './chooseMove'
import { CPU_LEVELS, thinkingOf } from './levels'
import { listLegalMoves } from './legalMoves'

describe('難易度', () => {
  it('10 段階ある', () => {
    expect(CPU_LEVELS).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it.each(CPU_LEVELS)(
    '段階 %i は、初期局面で合法手を指す',
    (level) => {
      const position = createInitialPosition()
      const move = chooseMove(position, () => 0.5, thinkingOf(level))
      expect(listLegalMoves(position)).toContainEqual(move)
    },
    30_000
  )

  it('わざと損をする幅は、説明のとおりの駒までにする', () => {
    // 駒をただで取られると、自分の点が減って相手の持ち駒が増える: 角 1,650、金 1,130、銀 1,030、桂 720
    const { noise: level3 = 0 } = thinkingOf(3)
    expect(level3).toBeGreaterThan(1130)
    expect(level3).toBeLessThan(1650)
    const { noise: level4 = 0 } = thinkingOf(4)
    expect(level4).toBeGreaterThan(720)
    expect(level4).toBeLessThan(1030)
  })

  it('段階が上がると、読む手数と調べる局面の数は減らない', () => {
    const settings = CPU_LEVELS.map(thinkingOf)
    settings.slice(1).forEach((next, i) => {
      expect(next.depth).toBeGreaterThanOrEqual(settings[i].depth)
      expect(next.maxNodes ?? 0).toBeGreaterThanOrEqual(settings[i].maxNodes ?? 0)
    })
  })
})
