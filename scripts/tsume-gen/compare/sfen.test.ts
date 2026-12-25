/**
 * 全問題を、ほかの詰将棋ソフトに渡す局面（SFEN）にして書き出す。
 * frontend/src/ に写して動かす。使い方は scripts/tsume-gen/README.md の「別のソフトとの照合」
 */
import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import type { Game } from './domain/game/game'
import { isInCheck } from './domain/shogi/rules'
import { squareCode } from './domain/shogi/square'
import type { Hand, HandPieceType, Move, Piece, Position, Square } from './domain/shogi/types'
import { TSUME_PROBLEMS } from './domain/tsume/problems'
import { refutationOf } from './domain/tsume/refutation'
import { tsumeGame } from './domain/tsume/tsume'
import type { TsumeProblem } from './domain/tsume/types'
import { allMoves } from './test/tsume'

const LETTERS = {
  king: 'K',
  rook: 'R',
  bishop: 'B',
  gold: 'G',
  silver: 'S',
  knight: 'N',
  lance: 'L',
  pawn: 'P'
}

function usiSquare(square: Square): string {
  const [file, rank] = squareCode(square)
  return `${file}${'abcdefghi'[Number(rank) - 1]}`
}

function usiMove(move: Move): string {
  if (move.kind === 'drop') return `${LETTERS[move.pieceType]}*${usiSquare(move.to)}`
  return `${usiSquare(move.from)}${usiSquare(move.to)}${move.promote ? '+' : ''}`
}

function sfen({ board, hands, turn }: Position): string {
  const piece = ({ type, owner, promoted }: Piece) =>
    (promoted ? '+' : '') + (owner === 'sente' ? LETTERS[type] : LETTERS[type].toLowerCase())
  const rows = board.map((row) =>
    row
      .map((p) => (p ? piece(p) : ' '))
      .join('')
      .replace(/ +/g, (blank) => String(blank.length))
  )
  const hand = (pieces: Hand) =>
    (Object.keys(pieces) as HandPieceType[])
      .filter((type) => pieces[type] > 0)
      .map((type) => `${pieces[type] > 1 ? pieces[type] : ''}${LETTERS[type]}`)
      .join('')
  const held = hand(hands.sente) + hand(hands.gote).toLowerCase()
  return `${rows.join('/')} ${turn === 'sente' ? 'b' : 'w'} ${held || '-'} 1`
}

/** アプリが見せる受けと、その後の局面を「応手=局面」にする */
function shownReply(problem: TsumeProblem, game: Game): string {
  const code = refutationOf(problem, game)
  const reply = allMoves(game).find((next) => next.code === code)
  if (!reply) throw new Error(`受けがありません: ${problem.id}`)
  const { position, kifu } = reply.game
  return `${usiMove(kifu[kifu.length - 1].move)}=${sfen(position)}`
}

/** start: 問題の図。right: 正解の初手の後（詰むはず）。other: 正解以外の王手の後（詰まないはず） */
type Kind = 'start' | 'right' | 'other'

it('局面を書き出す', () => {
  const lines: string[] = []
  for (const problem of TSUME_PROBLEMS) {
    const { id, solution } = problem
    const add = (kind: Kind, ply: number, moves: string, position: Position, replies = '') =>
      lines.push([kind, id, ply, moves, sfen(position), replies].join('\t'))
    let game: Game = tsumeGame(problem)
    const first = game.position
    solution.forEach((code, ply) => {
      const moves = allMoves(game)
      if (ply % 2 === 0) {
        for (const next of moves) {
          const { position, kifu } = next.game
          const right = next.code === code
          // 正解の手は、初手の後だけを対照にする。1 手詰は指した時点で詰んでいるので除く
          if (!isInCheck(position.board, 'gote') || (right && (ply > 0 || solution.length === 1)))
            continue
          const move = usiMove(kifu[kifu.length - 1].move)
          if (right) add('right', ply, move, position)
          else add('other', ply, move, position, shownReply(problem, next.game))
        }
      }
      game = moves.find((next) => next.code === code)!.game
    })
    add('start', 0, game.kifu.map(({ move }) => usiMove(move)).join(' '), first)
  }
  writeFileSync('zz-sfen.tsv', `${lines.join('\n')}\n`)
}, 60_000)
