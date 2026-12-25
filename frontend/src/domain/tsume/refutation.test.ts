import { describe, expect, it } from 'vitest'
import { allMoves } from '../../test/tsume'
import { playMove, type Game } from '../game/game'
import { parseMoveCode } from '../shogi/moveCode'
import { isInCheck } from '../shogi/rules'
import { TSUME_PROBLEMS } from './problems'
import { refutationOf } from './refutation'
import { REFUTATIONS } from './refutations'
import { tsumeGame } from './tsume'

function play(game: Game, code: string): Game {
  const result = playMove(game, parseMoveCode(code))
  if (!result.ok) throw new Error(`指せない手です: ${code}`)
  return result.game
}

/** 正解の手順の、攻方が指す前の局面 */
const turnsOf = (problem: (typeof TSUME_PROBLEMS)[number]) => {
  const games = [tsumeGame(problem)]
  for (const code of problem.solution) games.push(play(games[games.length - 1], code))
  return games.slice(0, -1).filter((_, i) => i % 2 === 0)
}
const isCheck = (game: Game) => isInCheck(game.position.board, 'gote')

describe('refutationOf', () => {
  it.each([1, 3, 5, 7, 9, 11, 13])(
    '%i 手詰: 正解でない王手には必ず指せる受けがあり、王手でない手にはない',
    (length) => {
      const problems = TSUME_PROBLEMS.filter(({ solution }) => solution.length === length)
      expect(problems.length).toBeGreaterThan(0)
      for (const problem of problems) {
        const listed = (REFUTATIONS[problem.id] ?? '').split('/').map((turn) =>
          turn
            .split(' ')
            .filter(Boolean)
            .flatMap((entry) => entry.split(':')[1].split(','))
        )
        const turns = turnsOf(problem)
        expect(listed).toHaveLength(turns.length)
        turns.forEach((before, i) => {
          const wrong = allMoves(before).filter(
            ({ code, game }) => code !== problem.solution[i * 2] && isCheck(game)
          )
          // 余分な行も、抜けている手もない
          expect([...listed[i]].sort()).toEqual(wrong.map(({ code }) => code).sort())
          for (const { game } of wrong) {
            // 指せない受けなら play がエラーにする
            expect(isCheck(play(game, refutationOf(problem, game)!))).toBe(false)
          }
        })
      }
    },
    60_000
  )

  it('王手でない手には受けがない', () => {
    const [problem] = TSUME_PROBLEMS
    expect(refutationOf(problem, play(tsumeGame(problem), 'gold*99'))).toBeNull()
  })

  it('3 手詰の初手への受けは、指すと次の 1 手では詰まない', () => {
    for (const problem of TSUME_PROBLEMS.filter(({ solution }) => solution.length === 3)) {
      for (const { code, game } of allMoves(tsumeGame(problem))) {
        if (code === problem.solution[0] || !isCheck(game)) continue
        const replied = play(game, refutationOf(problem, game)!)
        const mates = allMoves(replied).filter(({ game: next }) => next.status === 'finished')
        expect(mates.map((mate) => `${problem.id} ${code} ${mate.code}`)).toEqual([])
      }
    }
  }, 60_000)

  it('用意した受けは、どれも今ある問題のもの', () => {
    const ids = new Set(TSUME_PROBLEMS.map(({ id }) => id))
    expect(Object.keys(REFUTATIONS).filter((id) => !ids.has(id))).toEqual([])
  })
})
