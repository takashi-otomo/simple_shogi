import { describe, expect, it } from 'vitest'
import { TSUME_PROBLEMS } from '../../tsume/problems'
import { tsumePosition } from '../../tsume/tsume'
import { createGame, playMove, startGame, type Game } from '../../game/game'
import { hand, makePosition, sq } from '../../../test/fixtures'
import type { Position } from '../../shogi/types'
import { applyCommand, listLegalMoves } from '../legalMoves'
import { MATE_SCORE } from '../search'
import { DeepBoard } from './board'
import { evaluateDeep, termsOf } from './evaluate'
import { SearchMemory } from './memory'
import { searchDeep } from './search'
import { DEEP_TRIALS } from './trials'

const createInitialPosition = () => startGame(createGame()).position
const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'
const LIMITS = { depth: 20, quiescence: true, maxNodes: 20_000 }

/** 盤を 180 度回して、先手と後手を入れ替える */
function flip({ board, hands, turn }: Position): Position {
  return {
    board: [...board]
      .reverse()
      .map((row) =>
        [...row]
          .reverse()
          .map((p) => p && { ...p, owner: p.owner === 'sente' ? ('gote' as const) : 'sente' })
      ),
    hands: { sente: hands.gote, gote: hands.sente },
    turn: turn === 'sente' ? 'gote' : 'sente'
  }
}

describe('evaluateDeep', () => {
  it.each([[], ...DEEP_TRIALS.map((trial) => [trial]), DEEP_TRIALS])(
    '先手と後手を入れ替えても、手番側から見た点は同じ（%s）',
    (...trials) => {
      const terms = termsOf(trials)
      let position = createInitialPosition()
      for (let i = 0; i < 60; i += 1) {
        expect(evaluateDeep(new DeepBoard(position), terms)).toBe(
          evaluateDeep(new DeepBoard(flip(position)), terms)
        )
        const moves = listLegalMoves(position)
        if (moves.length === 0) break
        position = applyCommand(position, moves[(i * 37 + 11) % moves.length])
      }
    }
  )

  it('玉の周りに相手の利きが集まるほど、点が下がる', () => {
    const rows = (gold: string) => [
      '・ ・ ・ ・ v王 ・ ・ ・ ・',
      EMPTY,
      gold,
      EMPTY,
      EMPTY,
      EMPTY,
      EMPTY,
      EMPTY,
      '・ ・ ・ ・ ^王 ・ ・ ・ ・'
    ]
    const score = (row: string) =>
      evaluateDeep(new DeepBoard(makePosition({ rows: rows(row), turn: 'gote' })))
    expect(score('・ ・ ・ ・ ^金 ・ ・ ・ ・')).toBeLessThan(score('・ ・ ・ ・ ・ ・ ・ ・ ^金'))
  })
})

describe('searchDeep', () => {
  // 1 手詰と 3 手詰は、詰みの点まで正しく読み切る
  it.each(
    TSUME_PROBLEMS.filter(({ solution }) => solution.length <= 3).map((p) => [p.id, p] as const)
  )('詰将棋 %s を読み切る', (_, problem) => {
    const { candidates } = searchDeep(tsumePosition(problem), { ...LIMITS, maxNodes: 200_000 })
    expect(candidates[0].score).toBe(MATE_SCORE - problem.solution.length)
  })

  it('同じ局面と量なら、いつも同じ答えになる', () => {
    const position = createInitialPosition()
    const first = searchDeep(position, LIMITS)
    searchDeep(flip(position), LIMITS)
    expect(searchDeep(position, LIMITS)).toEqual(first)
  })

  it('局面の数の上限と、時間切れを守る', () => {
    const position = createInitialPosition()
    expect(searchDeep(position, LIMITS).nodes).toBeLessThanOrEqual(20_001)
    const late = searchDeep(position, { depth: 20, quiescence: true, isTimeUp: () => true })
    expect(late.depth).toBe(1)
    expect(late.candidates).toHaveLength(1)
  })

  it('調べない手を除く', () => {
    const position = createInitialPosition()
    const [{ command }] = searchDeep(position, LIMITS).candidates
    expect(
      searchDeep(position, { ...LIMITS, exclude: [command] }).candidates[0].command
    ).not.toEqual(command)
    expect(
      searchDeep(position, { ...LIMITS, exclude: listLegalMoves(position) }).candidates
    ).toEqual([])
  })

  it('幅を指定すると、最善に近い手をほかにも返す', () => {
    const { candidates } = searchDeep(createInitialPosition(), { ...LIMITS, margin: 60 })
    expect(candidates.length).toBeGreaterThan(1)
    expect(candidates.every(({ score }) => score >= candidates[0].score - 60)).toBe(true)
  })

  it('打ち歩詰めで勝とうとしない', () => {
    // １二歩は打ち歩詰め。金を打てば詰む
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ ・ ・ ・ v桂 v王',
        EMPTY,
        '・ ・ ・ ・ ・ ・ ・ ^金 ・',
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        EMPTY,
        '^王 ・ ・ ・ ・ ・ ・ ・ ・'
      ],
      senteHand: hand({ pawn: 1 })
    })
    const { candidates } = searchDeep(position, { ...LIMITS, margin: MATE_SCORE })
    expect(candidates.map(({ command }) => command)).not.toContainEqual({
      kind: 'drop',
      pieceType: 'pawn',
      to: sq('12')
    })
  })
})

describe('王手の延長', () => {
  // 損をする王手まで延ばすと、この局面の数では読み切れない
  it('限られた局面の数で、13 手詰を読み切る', () => {
    const problem = TSUME_PROBLEMS.find(({ id }) => id === 'thirteen-move-01')!
    const limits = { ...LIMITS, depth: 40, maxNodes: 64_000 }
    const { candidates } = searchDeep(tsumePosition(problem), limits)
    expect(candidates[0].score).toBeGreaterThan(MATE_SCORE / 2)
  })
})

describe('試している変更', () => {
  it.each(DEEP_TRIALS)('%s を入れても、3 手詰を読み切る', (trial) => {
    for (const problem of TSUME_PROBLEMS.filter(({ solution }) => solution.length === 3)) {
      const limits = { ...LIMITS, maxNodes: 200_000, trials: [trial] }
      const { candidates } = searchDeep(tsumePosition(problem), limits)
      expect(candidates[0].score, problem.id).toBe(MATE_SCORE - 3)
    }
  })

  describe('repetition: 対局で出た局面に戻る手', () => {
    const start: Game = {
      ...startGame(createGame()),
      position: makePosition({
        rows: [
          '・ ・ ・ ・ v王 ・ ・ ・ ・',
          ...Array<string>(7).fill(EMPTY),
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ],
        senteHand: hand({ gold: 1 })
      })
    }
    const play = (game: Game, moves: readonly string[]): Game =>
      moves.reduce((current, move) => {
        const [from, to] = move.split('-')
        const result = playMove(current, { kind: 'move', from: sq(from), to: sq(to) })
        if (!result.ok) throw new Error(move)
        return result.game
      }, game)
    /** 玉を ５九へ戻す手だけを読んだ点 */
    const scoreOfReturn = (game: Game, trials: readonly (typeof DEEP_TRIALS)[number][]) => {
      const exclude = listLegalMoves(game.position).filter(
        (move) => move.kind === 'drop' || move.to.row !== 8 || move.to.col !== 4
      )
      return searchDeep(game.position, { ...LIMITS, depth: 2, exclude, trials }, game).candidates[0]
        .score
    }
    const once = play(start, ['59-49', '51-41'])
    const twice = play(once, ['49-59', '41-51', '59-49', '51-41'])

    it('1 度出ただけなら、引き分けとみなさない', () => {
      expect(scoreOfReturn(once, [])).toBe(0)
      expect(scoreOfReturn(once, ['repetition'])).toBeGreaterThan(300)
    })

    it('2 度出ていれば、引き分けとみなす', () => {
      expect(scoreOfReturn(twice, ['repetition'])).toBe(0)
    })
  })

  describe('読んだ局面の表の使い回し', () => {
    const position = createInitialPosition()
    const read = (limits: Partial<Parameters<typeof searchDeep>[1]>) =>
      searchDeep(position, { ...LIMITS, depth: 5, maxNodes: 500_000, ...limits })

    it('retry: 同じ局面の読み直しは、少ない局面の数で同じ深さまで読める', () => {
      const memory = new SearchMemory()
      const first = read({ memory, trials: ['retry'] })
      expect(read({ memory, trials: ['retry'], continues: true }).nodes).toBeLessThan(
        first.nodes / 2
      )
      expect(read({ memory, trials: ['retry'] })).toEqual(first)
      expect(read({ memory, continues: true })).toEqual(first)
    })

    it('carry: 次の手番でも、前の手番の読みを使う', () => {
      const memory = new SearchMemory()
      const first = read({ memory, trials: ['carry'] })
      expect(read({ memory, trials: ['carry'] }).nodes).toBeLessThan(first.nodes / 2)
      expect(read({ memory })).toEqual(first)
    })

    it('carry: 渡した表がなければ、ほかの対局の読みと混ざらないように、毎回消す', () => {
      expect(read({ trials: ['carry'] })).toEqual(read({ trials: ['carry'] }))
    })

    it('carry: 表を消せば、前の対局の読みは残らない', () => {
      const memory = new SearchMemory()
      const first = read({ memory, trials: ['carry'] })
      memory.clear()
      expect(read({ memory, trials: ['carry'] })).toEqual(first)
    })
  })
})
