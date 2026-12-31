// 探索プログラム（measure --rows）とアプリのルールで、問題ごとの指標が同じかを突き合わせる。
// frontend/src に一時的に複製して動かす（手順は scripts/tsume-gen/README.md）。値は表示せず、違いの数だけを出す。
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { Game } from './domain/game/game'
import { isInCheck } from './domain/shogi/rules'
import type { Board } from './domain/shogi/types'
import { TSUME_PROBLEMS } from './domain/tsume/problems'
import { tsumeGame } from './domain/tsume/tsume'
import type { TsumeProblem } from './domain/tsume/types'
import { allMoves } from './test/tsume'

/** 王手をかけている攻方の駒のマス。ほかの攻方の駒を、玉に利かない玉方の歩に替えて 1 枚ずつ調べる */
function checkers(board: Board): string[] {
  const found: string[] = []
  board.forEach((line, row) =>
    line.forEach((piece, col) => {
      if (piece?.owner !== 'sente') return
      const alone = board.map((cells, r) =>
        cells.map((other, c) =>
          other?.owner === 'sente' && (r !== row || c !== col)
            ? ({ type: 'pawn', owner: 'gote', promoted: false } as const)
            : other
        )
      )
      if (isInCheck(alone, 'gote')) found.push(`${row},${col}`)
    })
  )
  return found
}

function measure(problem: TsumeProblem): number[] {
  let game: Game = tsumeGame(problem)
  let [checks, replies, kingMoves, discovered, double, sacrifices, trades] = Array(7).fill(0)
  let sacrificed: { to: string; taken: boolean } | null = null
  problem.solution.forEach((code, ply) => {
    const moves = allMoves(game)
    const next = moves.find((move) => move.code === code)!.game
    const { move } = next.kifu[next.kifu.length - 1]
    const to = `${move.to.row},${move.to.col}`
    const target = game.position.board[move.to.row][move.to.col]
    if (ply % 2 === 0) {
      checks += moves.filter((m) => isInCheck(m.game.position.board, 'gote')).length
      const by = checkers(next.position.board)
      if (by.includes(to) && by.length > 1) double += 1
      if (!by.includes(to)) discovered += 1
      sacrificed = { to, taken: target !== null }
    } else {
      replies += moves.length
      if (move.kind === 'move') {
        const piece = game.position.board[move.from.row][move.from.col]
        if (piece?.type === 'king') kingMoves += 1
      }
      if (sacrificed?.to === to) {
        sacrifices += 1
        if (sacrificed.taken) trades += 1
      }
    }
    game = next
  })
  const { board } = game.position
  const row = board.findIndex((line) => line.some((p) => p?.type === 'king' && p.owner === 'gote'))
  const col = board[row].findIndex((p) => p?.type === 'king' && p.owner === 'gote')
  let blockage = -1
  for (let r = row - 1; r <= row + 1; r++)
    for (let c = col - 1; c <= col + 1; c++) if (board[r]?.[c] !== null) blockage += 1
  return [checks + replies, checks, replies, blockage, kingMoves, discovered, double].concat(
    sacrifices,
    trades
  )
}

it('問題ごとの指標が、探索プログラムと同じ', () => {
  const rows = readFileSync('src/zz-metrics.tsv', 'utf8').trim().split('\n').slice(1)
  // 手数ごとに並べ、番号の順は問題の並びと同じ
  const mine = TSUME_PROBLEMS.map((problem) => [problem.solution.length, ...measure(problem)])
  const key = (values: readonly (number | string)[]) => values.join(' ')
  const theirs = rows.map((row) => {
    const cells = row.split('\t')
    return [cells[0], ...cells.slice(2, -1)]
  })
  const byLength = (a: readonly (number | string)[], b: readonly (number | string)[]) =>
    Number(a[0]) - Number(b[0])
  const [left, right] = [[...mine].sort(byLength), [...theirs].sort(byLength)]
  const different = left.filter((values, i) => key(values) !== key(right[i])).length
  console.log(`問題 ${mine.length} 値 ${mine.length * 9} 違う問題 ${different}`)
  expect(right.length).toBe(left.length)
  expect(different).toBe(0)
}, 120_000)
