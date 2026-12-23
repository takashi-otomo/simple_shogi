/** 詰将棋の問題を検査する補助。難易度の数え方は docs/tsume-difficulty.md */
import { playMove, type Game } from '../domain/game/game'
import type { MoveCommand } from '../domain/shogi/moveCommand'
import { encodeMove, parseMoveCode } from '../domain/shogi/moveCode'
import { HAND_ORDER } from '../domain/shogi/pieces'
import { getLegalDropTargets, getLegalMoveTargets, isInCheck } from '../domain/shogi/rules'
import { ALL_SQUARES, sameSquare } from '../domain/shogi/square'
import type { Position } from '../domain/shogi/types'
import { judgeTsume, tsumeGame } from '../domain/tsume/tsume'
import type { TsumeLevel, TsumeProblem } from '../domain/tsume/types'

/** 1 手指して判定する */
export function answer(problem: TsumeProblem, command: MoveCommand) {
  const result = playMove(tsumeGame(problem), command)
  if (!result.ok) throw new Error(`指せない手です: ${result.reason}`)
  return { ...result, status: judgeTsume(problem, result.game) }
}

/** 手番側が選べる手の指定をすべて挙げる（成りを選べるかは区別せず、両方を挙げる） */
export function allCommands(position: Position): MoveCommand[] {
  const moves = ALL_SQUARES.flatMap((from) =>
    getLegalMoveTargets(position, from).flatMap((to): MoveCommand[] => [
      { kind: 'move', from, to, promote: true },
      { kind: 'move', from, to, promote: false }
    ])
  )
  const drops = HAND_ORDER.flatMap((pieceType) =>
    getLegalDropTargets(position, pieceType).map((to): MoveCommand => ({
      kind: 'drop',
      pieceType,
      to
    }))
  )
  return [...moves, ...drops]
}

/** 指せる手をすべて指した結果。成りを選べない手は 1 件にまとめる */
export function allMoves(game: Game): { code: string; game: Game }[] {
  const found = new Map<string, Game>()
  for (const command of allCommands(game.position)) {
    const result = playMove(game, command)
    if (result.ok) found.set(encodeMove(result.entry.move), result.game)
  }
  return [...found].map(([code, next]) => ({ code, game: next }))
}

function play(game: Game, code: string): Game {
  const result = playMove(game, parseMoveCode(code))
  if (!result.ok) throw new Error(`指せない手です: ${code}`)
  return result.game
}

/** 難しさの点数（docs/tsume-difficulty.md の「点数を数える」の 1〜5） */
export function difficultyPoints(problem: TsumeProblem): number {
  const { solution } = problem
  // 正解の手順の、各手を指す前の局面
  const before = solution.reduce<Game[]>(
    (games, code) => [...games, play(games[games.length - 1], code)],
    [tsumeGame(problem)]
  )
  const attacks = solution.flatMap((code, i) => (i % 2 === 0 ? [{ code, i }] : []))

  const checks = allMoves(before[0]).filter(({ game }) => isInCheck(game.position.board, 'gote'))
  // 成と不成のどちらも選べる手は、もう片方も「指せる手」にある（正解がただ 1 つであることは別に検査する）
  const promotionTrap = attacks.some(({ code, i }) => {
    const other = code.endsWith('+') ? code.replace('+', '=') : code.replace('=', '+')
    return other !== code && allMoves(before[i]).some((move) => move.code === other)
  })
  const sacrifice = attacks.some(({ code, i }) => {
    const { to } = parseMoveCode(code)
    if (i === solution.length - 1) return false
    return allCommands(before[i + 1].position).some((reply) => sameSquare(reply.to, to))
  })
  const replies =
    solution.length === 1
      ? 0
      : new Set(allMoves(before[1]).map(({ code }) => code.replace(/[+=]$/, ''))).size
  const pieces = problem.attackers.length + problem.defenders.length + problem.hand.length

  return [checks.length >= 10, promotionTrap, sacrifice, replies >= 3, pieces >= 7].filter(Boolean)
    .length
}

/** 手数ごとの、0〜5 点の段階 */
const LEVEL_TABLE: Readonly<Record<number, readonly TsumeLevel[]>> = {
  1: [1, 2, 2, 2, 2, 2],
  3: [2, 2, 3, 3, 4, 4],
  5: [3, 3, 3, 3, 4, 4],
  7: [3, 3, 4, 4, 5, 5],
  9: [4, 4, 5, 5, 5, 5],
  11: [5, 5, 5, 5, 5, 5],
  13: [5, 5, 5, 5, 5, 5]
}

/** 手数と点数から決まる段階（docs/tsume-difficulty.md の「段階を決める」） */
export function ruleLevel(problem: TsumeProblem): TsumeLevel {
  const points = difficultyPoints(problem)
  const row = LEVEL_TABLE[problem.solution.length]
  if (!row) throw new Error(`段階の決まりがない手数です: ${problem.solution.length}`)
  return row[points]
}
