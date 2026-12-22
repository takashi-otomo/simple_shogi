import { describe, expect, it } from 'vitest'
import { pieceAt } from '../shogi/board'
import { encodeMove } from '../shogi/moveCode'
import { HAND_ORDER } from '../shogi/pieces'
import { canPromote, mustPromote } from '../shogi/promotion'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isCheckmate,
  isInCheck
} from '../shogi/rules'
import { ALL_SQUARES } from '../shogi/square'
import type { Position } from '../shogi/types'
import { ruleLevel } from '../../test/tsume'
import { THREE_MOVE_PROBLEMS } from './problems'
import { tsumePosition } from './tsume'
import type { TsumeProblem } from './types'

interface Candidate {
  readonly code: string
  readonly position: Position
}

/** 手番側の合法手と、指した後の局面。成と不成は別の手として挙げる */
function legalMoves(position: Position): Candidate[] {
  const moves = ALL_SQUARES.flatMap((from) => {
    const piece = pieceAt(position.board, from)
    if (!piece) return []
    return getLegalMoveTargets(position, from).flatMap((to) => {
      const choices = [
        ...(canPromote(piece, from, to) ? [true] : []),
        ...(mustPromote(piece, to) ? [] : [false])
      ]
      return choices.map((promote) => {
        const next = applyBoardMove(position, from, to, promote)
        return { code: encodeMove(next.move), position: next.position }
      })
    })
  })
  const drops = HAND_ORDER.flatMap((pieceType) =>
    getLegalDropTargets(position, pieceType).map((to) => {
      const next = applyDrop(position, pieceType, to)
      return { code: encodeMove(next.move), position: next.position }
    })
  )
  return [...moves, ...drops]
}

/** 攻方の王手 */
const checks = (position: Position) =>
  legalMoves(position).filter((move) => isInCheck(move.position.board, 'gote'))

/**
 * 王手をした後の局面で、玉方がどう応じても n 手以内（王手の手を 1 手目と数える）に詰むか。
 * 応手がなければ、その手で詰んでいる
 */
const forcesMate = (position: Position, n: number): boolean =>
  legalMoves(position).every(
    (reply) => n > 1 && checks(reply.position).some((move) => forcesMate(move.position, n - 2))
  )

/** 問題の条件を確かめ、最初に破れた条件を返す。すべて満たせば null。軽い条件から調べる */
function violation(problem: TsumeProblem): string | null {
  const [first, reply, last] = problem.solution
  const start = tsumePosition(problem)
  if (isInCheck(start.board, 'gote')) return 'はじめから王手'
  const firstMoves = checks(start)
  const key = firstMoves.find((move) => move.code === first)
  if (!key) return '初手が王手でない'
  const answer = legalMoves(key.position).find((move) => move.code === reply)
  if (!answer) return '応手が指せない'
  const mates = checks(answer.position).filter((move) => isCheckmate(move.position))
  if (mates.length !== 1 || mates[0].code !== last) return '最後の詰む手がただ 1 つでない'
  if (Object.values(mates[0].position.hands.sente).some((count) => count > 0)) return '駒余り'
  if (firstMoves.some((move) => isCheckmate(move.position))) return '1 手で詰む'
  const winning = firstMoves.filter((move) => forcesMate(move.position, 3)).map((move) => move.code)
  if (winning.length !== 1 || winning[0] !== first) return `詰む初手: ${winning.join(' ')}`
  return null
}

/** 玉以外の駒を 1 枚だけ外した問題 */
function reductions(problem: TsumeProblem): TsumeProblem[] {
  return (['attackers', 'defenders', 'hand'] as const).flatMap((field) =>
    problem[field].flatMap((piece, i) =>
      piece.startsWith('king')
        ? []
        : [{ ...problem, [field]: problem[field].filter((_, j) => j !== i) }]
    )
  )
}

describe('3 手詰の問題', () => {
  it('5 問あり、id は順に並ぶ', () => {
    expect(THREE_MOVE_PROBLEMS.map(({ id }) => id)).toEqual(
      [1, 2, 3, 4, 5].map((n) => `three-move-0${n}`)
    )
  })

  describe.each(THREE_MOVE_PROBLEMS)('$id', (problem) => {
    it('攻方の玉がなく、二歩と行き所のない駒がない（枚数超過は tsumePosition がエラーにする）', () => {
      expect(problem.attackers.some((piece) => piece.startsWith('king'))).toBe(false)
      const { board } = tsumePosition(problem)
      for (const square of ALL_SQUARES) {
        const piece = pieceAt(board, square)
        if (!piece) continue
        expect(mustPromote(piece, square)).toBe(false)
        if (piece.type !== 'pawn' || piece.promoted) continue
        const sameFile = board.filter((row) => {
          const other = row[square.col]
          return other?.type === 'pawn' && other.owner === piece.owner && !other.promoted
        })
        expect(sameFile).toHaveLength(1)
      }
    })

    it('王手でない局面から、ただ 1 つの初手で 3 手で詰み、駒が余らない', () => {
      expect(violation(problem)).toBeNull()
    }, 30_000)

    it('ほかの初手では、5 手以内でも詰まない（余詰の追加検査）', () => {
      const others = checks(tsumePosition(problem)).filter(
        (move) => move.code !== problem.solution[0]
      )
      const found = others.filter((move) => forcesMate(move.position, 5)).map((move) => move.code)
      expect(found).toEqual([])
    }, 30_000)

    it('難易度が、ルールで決まる段階と同じ', () => {
      expect(problem.level).toBe(ruleLevel(problem))
    })

    it('玉のほかに、なくてもよい駒がない', () => {
      for (const smaller of reductions(problem)) {
        expect(violation(smaller)).not.toBeNull()
      }
    }, 30_000)
  })
})
