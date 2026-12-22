import { afterAll, describe, expect, it } from 'vitest'
import { createInitialPosition } from './board'
import { HAND_ORDER, opponent, pieceChar } from './pieces'
import { canPromote, mustPromote } from './promotion'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isCheckmate,
  isInCheck
} from './rules'
import type { HandPieceType, Move, PieceType, Player, Position, Square } from './types'

/** ランダム対局を繰り返し、毎手の局面が将棋のルールを守っていることを調べる */

const GAMES = 30
const MAX_PLIES = 200

const TOTALS: Record<PieceType, number> = {
  pawn: 18,
  lance: 4,
  knight: 4,
  silver: 4,
  gold: 4,
  bishop: 2,
  rook: 2,
  king: 2
}

const PLAYERS: Player[] = ['sente', 'gote']

const ALL_SQUARES: Square[] = Array.from({ length: 81 }, (_, i) => ({
  row: Math.floor(i / 9),
  col: i % 9
}))

/** シード付き線形合同法。0 以上 1 未満を返す */
function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
}

type Candidate =
  | { kind: 'move'; from: Square; to: Square; promote: boolean }
  | { kind: 'drop'; pieceType: HandPieceType; to: Square }

function legalMoves(position: Position): Candidate[] {
  const result: Candidate[] = []
  for (const from of ALL_SQUARES) {
    const piece = position.board[from.row][from.col]
    if (piece?.owner !== position.turn) continue
    for (const to of getLegalMoveTargets(position, from)) {
      if (mustPromote(piece, to)) {
        result.push({ kind: 'move', from, to, promote: true })
        continue
      }
      result.push({ kind: 'move', from, to, promote: false })
      if (canPromote(piece, from, to)) result.push({ kind: 'move', from, to, promote: true })
    }
  }
  for (const pieceType of HAND_ORDER) {
    for (const to of getLegalDropTargets(position, pieceType)) {
      result.push({ kind: 'drop', pieceType, to })
    }
  }
  return result
}

function apply(position: Position, c: Candidate): { position: Position; move: Move } {
  return c.kind === 'move'
    ? applyBoardMove(position, c.from, c.to, c.promote)
    : applyDrop(position, c.pieceType, c.to)
}

function isOnBoard({ row, col }: Square): boolean {
  return [row, col].every((n) => Number.isInteger(n) && n >= 0 && n <= 8)
}

/** 破られている不変条件の一覧 */
function violations(position: Position, mover: Player): string[] {
  const { board, hands } = position
  const found: string[] = []

  if (isInCheck(board, mover)) found.push('指した側の王が王手されている')
  if (board.length !== 9 || board.some((cells) => cells.length !== 9)) {
    found.push(`盤が 9×9 でない（各行の列数: ${board.map((cells) => cells.length).join(',')}）`)
  }

  const counts: Record<PieceType, number> = {
    pawn: 0,
    lance: 0,
    knight: 0,
    silver: 0,
    gold: 0,
    bishop: 0,
    rook: 0,
    king: 0
  }
  const kings: Record<Player, number> = { sente: 0, gote: 0 }
  const pawnFiles = new Set<string>()

  for (const { row, col } of ALL_SQUARES) {
    const piece = board[row][col]
    if (!piece) continue
    counts[piece.type]++
    if (piece.type === 'king') kings[piece.owner]++
    if (piece.promoted) continue

    if (piece.type === 'pawn') {
      const key = `${piece.owner}:${col}`
      if (pawnFiles.has(key)) found.push(`二歩（${piece.owner} ${9 - col}筋）`)
      pawnFiles.add(key)
    }
    const depth = piece.owner === 'sente' ? row : 8 - row
    const dead =
      ((piece.type === 'pawn' || piece.type === 'lance') && depth === 0) ||
      (piece.type === 'knight' && depth <= 1)
    if (dead) found.push(`行き所のない駒（${piece.owner} ${piece.type} ${9 - col}${row + 1}）`)
  }

  for (const player of PLAYERS) {
    for (const type of HAND_ORDER) {
      if (hands[player][type] < 0) found.push(`持ち駒が負（${player} ${type}）`)
      counts[type] += hands[player][type]
    }
    if (kings[player] !== 1) found.push(`${player} の王が盤上に ${kings[player]} 枚`)
  }
  for (const type of Object.keys(TOTALS) as PieceType[]) {
    if (counts[type] !== TOTALS[type]) {
      found.push(`${type} が ${counts[type]} 枚（正しくは ${TOTALS[type]} 枚）`)
    }
  }
  return found
}

function dump(position: Position): string {
  const rows = position.board.map((cells) =>
    cells.map((p) => (p ? `${p.owner === 'sente' ? '^' : 'v'}${pieceChar(p)}` : '・')).join(' ')
  )
  return [...rows, `手番: ${position.turn}`, `持ち駒: ${JSON.stringify(position.hands)}`].join('\n')
}

const stats = { games: 0, plies: 0, drops: 0, promotions: 0, captures: 0, checks: 0, mates: 0 }
const startedAt = performance.now()

describe('ランダム対局の不変条件', () => {
  const seeds = Array.from({ length: GAMES }, (_, i) => i + 1)

  it.each(seeds)('シード %i の対局でルール違反が起きない', (seed) => {
    const random = createRandom(seed)
    let position = createInitialPosition()
    let candidates = legalMoves(position)
    stats.games++

    for (let ply = 1; ply <= MAX_PLIES; ply++) {
      if (candidates.length === 0) break
      const chosen = candidates[Math.floor(random() * candidates.length)]
      const mover = position.turn
      const before = position
      const { position: next, move } = apply(position, chosen)
      position = next
      candidates = legalMoves(position)

      const inCheck = isInCheck(position.board, position.turn)
      const checkmate = isCheckmate(position)
      const found = violations(position, mover)
      const destinations = [chosen, ...candidates].map((c) => c.to)
      if (!destinations.every(isOnBoard)) found.push('移動先・打ち先が盤の外')
      if (position.turn !== opponent(mover)) found.push('手番が交代していない')
      if (move.kind === 'drop' && move.pieceType === 'pawn' && checkmate) {
        found.push('打ち歩詰め')
      }
      // 合法手が 0 のときは王手の有無で詰みかが決まる。合法手があれば詰みではない
      if (checkmate !== (inCheck && candidates.length === 0)) {
        found.push(
          `詰み判定が誤り（isCheckmate=${checkmate} 王手=${inCheck} 合法手=${candidates.length}）`
        )
      }
      if (found.length > 0) {
        expect.fail(
          [
            `シード ${seed} ${ply} 手目: ${found.join(' / ')}`,
            `指し手: ${JSON.stringify(move)}`,
            '--- 指す前 ---',
            dump(before),
            '--- 指した後 ---',
            dump(position)
          ].join('\n')
        )
      }

      stats.plies++
      if (move.kind === 'drop') stats.drops++
      else {
        if (move.promote) stats.promotions++
        if (move.captured) stats.captures++
      }
      if (inCheck) stats.checks++
      if (checkmate) {
        stats.mates++
        break
      }
    }
  })

  it('対局が駒打ち・成り・駒取り・王手を実際に通っている', () => {
    expect(stats.drops).toBeGreaterThan(0)
    expect(stats.promotions).toBeGreaterThan(0)
    expect(stats.captures).toBeGreaterThan(0)
    expect(stats.checks).toBeGreaterThan(0)
  })

  afterAll(() => {
    const seconds = ((performance.now() - startedAt) / 1000).toFixed(1)
    console.info(`ランダム対局の集計: ${JSON.stringify(stats)} 所要 ${seconds} 秒`)
  })
})
