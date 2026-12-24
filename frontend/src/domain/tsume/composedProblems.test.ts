import { describe, expect, it } from 'vitest'
import { pieceAt } from '../shogi/board'
import { parseMoveCode } from '../shogi/moveCode'
import { mustPromote } from '../shogi/promotion'
import { isCheckmate, isInCheck } from '../shogi/rules'
import { ALL_SQUARES } from '../shogi/square'
import type { Position } from '../shogi/types'
import type { Game } from '../game/game'
import { allMoves, ruleLevel } from '../../test/tsume'
import { groupByMoves } from './problemFilter'
import { NEXT_NUMBERS } from './composedProblems'
import { problemsOf, TSUME_PROBLEMS } from './problems'
import { judgeTsume, tsumeGame } from './tsume'
import type { TsumeProblem } from './types'

/** 左右の反転と平行移動の違いを除いた、局面の鍵 */
function figure({ board, hands }: Position): string {
  const men = ALL_SQUARES.flatMap(({ row, col }) => {
    const piece = pieceAt(board, { row, col })
    if (!piece) return []
    return [{ row, col, name: `${piece.owner}${piece.type}${piece.promoted ? '+' : ''}` }]
  })
  const top = Math.min(...men.map(({ row }) => row))
  const key = (cols: number[]) => {
    const left = Math.min(...cols)
    return men
      .map(({ row, name }, i) => `${row - top}${cols[i] - left}${name}`)
      .sort()
      .join()
  }
  const sides = [key(men.map(({ col }) => col)), key(men.map(({ col }) => -col))].sort()
  return `${sides[0]}|${JSON.stringify(hands.sente)}`
}

const lines = new Map<string, Game[]>()

/** 正解の手順の、初めから詰みまでの対局。何度も使うので覚えておく */
function line(problem: TsumeProblem): Game[] {
  const known = lines.get(problem.id)
  if (known) return known
  const games = [tsumeGame(problem)]
  for (const code of problem.solution) {
    const next = allMoves(games[games.length - 1]).find((move) => move.code === code)
    if (!next) throw new Error(`指せない手です: ${problem.id} ${code}`)
    games.push(next.game)
  }
  lines.set(problem.id, games)
  return games
}

/** 初めの 5 手と終わりの 5 手の行き先を、その範囲の最初の玉の位置から見て並べた鍵 */
function movements(problem: TsumeProblem): string[] {
  const { solution } = problem
  return [0, Math.max(0, solution.length - 5)].map((from, i) => {
    const { board } = line(problem)[from].position
    const king = ALL_SQUARES.find((square) => {
      const piece = pieceAt(board, square)
      return piece?.type === 'king' && piece.owner === 'gote'
    })!
    const steps = solution.slice(from, from + 5).map((code) => {
      const { to } = parseMoveCode(code)
      return [to.row - king.row, to.col - king.col]
    })
    const [key] = [1, -1].map((flip) => steps.map(([r, c]) => `${r},${c * flip}`).join(' ')).sort()
    return `${solution.length}-${i}: ${key}`
  })
}

describe('問題の全体', () => {
  it('1〜13 手詰がそろい、id は重ならない', () => {
    const counts = groupByMoves(TSUME_PROBLEMS).map(({ moves, problems }) => [
      moves,
      problems.length
    ])
    expect(counts).toEqual([
      [1, 35],
      [3, 35],
      [5, 30],
      [7, 30],
      [9, 30],
      [11, 30],
      [13, 30]
    ])
    expect(new Set(TSUME_PROBLEMS.map(({ id }) => id)).size).toBe(TSUME_PROBLEMS.length)
  })

  it('id は行に書いた番号で決まり、並べ替え・追加・削除をしても、ほかの問題の id が変わらない', () => {
    const row = (king: string, number: number) => `gold 33;king ${king};gold;gold*22;1;${number}`
    const kings = (rows: string[]) =>
      Object.fromEntries(problemsOf('one', rows).map(({ id, defenders }) => [id, defenders[0]]))
    const [a, b, c] = [row('21', 6), row('31', 7), row('41', 12)]
    const all = { 'one-move-06': 'king 21', 'one-move-07': 'king 31', 'one-move-12': 'king 41' }
    expect(kings([a, b, c])).toEqual(all)
    expect(kings([c, a, b])).toEqual(all)
    expect(kings([a, c])).toEqual({ 'one-move-06': 'king 21', 'one-move-12': 'king 41' })
    expect(kings([a, row('51', 13), b, c])).toEqual({ ...all, 'one-move-13': 'king 51' })
  })

  it('番号のない行はエラーにする', () => {
    expect(() => problemsOf('one', ['gold 33;king 21;gold;gold*22;1'])).toThrow('番号')
  })

  it('使った番号は、どれも次に足す番号より小さい', () => {
    for (const { id, solution } of TSUME_PROBLEMS) {
      const next = NEXT_NUMBERS[solution.length as keyof typeof NEXT_NUMBERS]
      expect(Number(id.split('-').at(-1))).toBeLessThan(next)
    }
  })

  it('同じ問題がない。左右の反転・平行移動も同じとみなし、手順の途中が別の問題の初めになるものも除く', () => {
    const starts = new Map(TSUME_PROBLEMS.map((p) => [figure(tsumeGame(p).position), p.id]))
    expect(starts.size).toBe(TSUME_PROBLEMS.length)
    const repeated = TSUME_PROBLEMS.flatMap((problem) =>
      line(problem)
        // 1 手詰の形は基本の詰み形なので、長い問題の最後に現れてよい
        .filter((_, i) => i > 0 && i % 2 === 0 && i < problem.solution.length - 1)
        .map(({ position }) => starts.get(figure(position)))
        .filter((id) => id !== undefined)
        .map((id) => `${problem.id} の途中が ${id}`)
    )
    expect(repeated).toEqual([])
  }, 30_000)

  it('3 手詰以上に、似た問題がない（初めの 5 手か終わりの 5 手の動きが、駒の種類を除いて同じ）', () => {
    const owner = new Map<string, string>()
    const similar = TSUME_PROBLEMS.filter(({ solution }) => solution.length > 1).flatMap((p) => {
      const found = movements(p).flatMap((key) => {
        const other = owner.get(key)
        if (!other) owner.set(key, p.id)
        return other && other !== p.id ? [`${other} と ${p.id}`] : []
      })
      return [...new Set(found)]
    })
    // 手で選んだ 3 手詰のこの 2 問は、同じ所へ玉を呼ぶが、使う駒と手筋が違う
    expect(similar).toEqual(['three-move-02 と three-move-03'])
  })

  it('手数が多いほど、難易度の平均が下がらない', () => {
    const averages = groupByMoves(TSUME_PROBLEMS).map(
      ({ problems }) => problems.reduce((sum, { level }) => sum + level, 0) / problems.length
    )
    expect(averages).toEqual([...averages].sort((a, b) => a - b))
  })
})

describe.each(TSUME_PROBLEMS)('$id', (problem) => {
  it('攻方の玉・二歩・行き所のない駒がなく、難易度がルールと同じ', () => {
    expect(problem.attackers.some((piece) => piece.startsWith('king'))).toBe(false)
    const { board } = tsumeGame(problem).position
    const pawns = ALL_SQUARES.flatMap((square) => {
      const piece = pieceAt(board, square)
      if (!piece) return []
      expect(mustPromote(piece, square)).toBe(false)
      return piece.type === 'pawn' && !piece.promoted ? [`${piece.owner}${square.col}`] : []
    })
    expect(new Set(pawns).size).toBe(pawns.length)
    expect(problem.level).toBe(ruleLevel(problem))
  })

  it('王手でない局面から王手だけで詰み、駒が余らない。途中に、すぐ詰む別の手がない', () => {
    const games = line(problem)
    expect(isInCheck(games[0].position.board, 'gote')).toBe(false)
    games.forEach((game, i) => {
      expect(judgeTsume(problem, game)).toBe(i === problem.solution.length ? 'correct' : 'solving')
      if (i % 2 === 1) {
        expect(isInCheck(game.position.board, 'gote')).toBe(true)
        return
      }
      const mates = allMoves(game).filter((move) => isCheckmate(move.game.position))
      const last = i === problem.solution.length - 1
      expect(mates.map(({ code }) => code)).toEqual(last ? [problem.solution[i]] : [])
    })
    const { hands } = games[games.length - 1].position
    expect(Object.values(hands.sente).every((count) => count === 0)).toBe(true)
  })
})
