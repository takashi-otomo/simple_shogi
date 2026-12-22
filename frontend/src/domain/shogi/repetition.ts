import { HAND_ORDER } from './pieces'
import type { Cell, KifuEntry, Player, Position } from './types'

/** 同一局面がこの回数現れたら千日手 */
export const REPETITION_COUNT = 4

const PLAYERS = ['sente', 'gote'] as const

export type RepetitionResult =
  | { readonly kind: 'none' }
  | { readonly kind: 'draw' }
  | { readonly kind: 'perpetualCheck'; readonly loser: Player }

const cellKey = (cell: Cell) =>
  cell ? `${cell.owner}:${cell.type}${cell.promoted ? '+' : ''}` : ''

/** 盤面・持ち駒・手番から、局面を一意に表す文字列を作る */
export function positionKey(position: Position): string {
  const board = position.board.map((row) => row.map(cellKey).join(',')).join('/')
  const hands = PLAYERS.map((player) =>
    HAND_ORDER.map((type) => position.hands[player][type]).join(',')
  ).join('/')
  return `${board} ${hands} ${position.turn}`
}

/**
 * 現在の局面（positionHistory の末尾）が千日手かどうかを判定する。
 * 現在の局面が最初に現れてから一方の手がすべて王手なら、その側の反則負け
 */
export function judgeRepetition(
  positionHistory: readonly string[],
  kifu: readonly KifuEntry[]
): RepetitionResult {
  const current = positionHistory[positionHistory.length - 1]
  const count = positionHistory.filter((key) => key === current).length
  if (count < REPETITION_COUNT) return { kind: 'none' }

  // kifu[j] を指した後の局面が positionHistory[j + 1]
  const cycle = kifu.slice(positionHistory.indexOf(current))
  const checkers = PLAYERS.filter((player) => {
    const own = cycle.filter((entry) => entry.move.player === player)
    return own.length > 0 && own.every((entry) => entry.check)
  })
  // 両者とも王手をかけ続けた場合は、どちらの反則にもせず引き分けにする
  return checkers.length === 1 ? { kind: 'perpetualCheck', loser: checkers[0] } : { kind: 'draw' }
}
