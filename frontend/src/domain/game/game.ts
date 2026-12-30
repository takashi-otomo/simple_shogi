/**
 * 対局の集約。局面・棋譜・勝敗を持ち、指す・待った・投了・時間切れの決まりを守る。
 * 駒の選択など、画面で操作している途中の状態は application/gameSession.ts が持つ
 */
import { handicapPosition, type Handicap } from '../shogi/handicap'
import { opponent } from '../shogi/pieces'
import { judgeRepetition, positionKey } from '../shogi/repetition'
import { hasAnyLegalMove, isCheckmate, isInCheck } from '../shogi/rules'
import type { MoveCommand } from '../shogi/moveCommand'
import type { EndReason } from './types'
import type { KifuEntry, Player, Position } from '../shogi/types'
import { revertMove } from './undo'
import { advance } from './advance'

type WinnerlessReason = 'repetition' | 'moveLimit' | 'stopped'

/** 終局の結果。勝者がないのは、引き分けと、運営が終わらせたときだけ */
export type GameResult =
  | { readonly endReason: WinnerlessReason; readonly winner: null }
  | { readonly endReason: Exclude<EndReason, WinnerlessReason>; readonly winner: Player }

/** 対局の進み具合。結果は終局したときだけ持つ */
export type GameProgress =
  | { readonly status: 'idle' }
  | { readonly status: 'playing' }
  | { readonly status: 'finished'; readonly result: GameResult }

export type Game = GameProgress & {
  /** 駒落ち。平手なら null */
  readonly handicap: Handicap | null
  readonly position: Position
  /** 手番側が王手されているか */
  readonly inCheck: boolean
  readonly kifu: readonly KifuEntry[]
  /**
   * 千日手の判定用。開始局面と、各手を指した後の局面のキー（positionKey）。
   * 常に kifu.length + 1 件
   */
  readonly positionHistory: readonly string[]
}

export type PlayResult =
  | { readonly ok: true; readonly game: Game; readonly entry: KifuEntry }
  | {
      readonly ok: false
      readonly reason: 'notPlaying' | 'illegal' | 'promotionChoiceRequired'
    }

/** 対局前の初期局面。handicap を省略すると平手 */
export function createGame(handicap: Handicap | null = null): Game {
  const position = handicapPosition(handicap)
  return {
    status: 'idle',
    handicap,
    position,
    inCheck: false,
    kifu: [],
    positionHistory: [positionKey(position)]
  }
}

/** 途中の局面から始める、対局中の状態（詰将棋で使う） */
export function createGameFrom(position: Position): Game {
  return {
    status: 'playing',
    handicap: null,
    position,
    inCheck: isInCheck(position.board, position.turn),
    kifu: [],
    positionHistory: [positionKey(position)]
  }
}

/** 対局を始める。対局前でなければ何も変えない */
export function startGame(game: Game): Game {
  return game.status === 'idle' ? { ...game, status: 'playing' } : game
}

/** 指した後の局面から終局かどうかを判定する。詰みと、指せる手がない負けは、千日手より優先する */
function judgeEnd(
  position: Position,
  mover: Player,
  positionHistory: readonly string[],
  kifu: readonly KifuEntry[]
): GameResult | null {
  if (isCheckmate(position)) return { winner: mover, endReason: 'checkmate' }
  if (!hasAnyLegalMove(position)) return { winner: mover, endReason: 'noMoves' }
  const repetition = judgeRepetition(positionHistory, kifu)
  switch (repetition.kind) {
    case 'none':
      return null
    case 'draw':
      return { winner: null, endReason: 'repetition' }
    case 'perpetualCheck':
      return { winner: opponent(repetition.loser), endReason: 'perpetualCheck' }
  }
}

/** 1 手を指す。対局中でない・合法でない・成るかどうかの指定が要るときは、理由を返す */
export function playMove(game: Game, command: MoveCommand): PlayResult {
  if (game.status !== 'playing') return { ok: false, reason: 'notPlaying' }
  const advanced = advance(game.position, game.kifu.at(-1)?.move ?? null, command)
  if (!advanced.ok) return advanced

  const { position, entry } = advanced
  const kifu = [...game.kifu, entry]
  const positionHistory = [...game.positionHistory, positionKey(position)]
  const result = judgeEnd(position, entry.move.player, positionHistory, kifu)
  const progress: GameProgress = result ? { status: 'finished', result } : { status: 'playing' }
  return {
    ok: true,
    game: {
      ...progress,
      handicap: game.handicap,
      position,
      inCheck: entry.check,
      kifu,
      positionHistory
    },
    entry
  }
}

/** 待ったができるか（対局中で 1 手以上指している） */
export function canUndoMove(game: Game): boolean {
  return game.status === 'playing' && game.kifu.length > 0
}

/** 待った: 直前の 1 手を取り消す。できなければ何も変えない */
export function undoMove(game: Game): Game {
  const last = game.kifu.at(-1)
  if (!last || !canUndoMove(game)) return game
  const position = revertMove(game.position, last.move)
  return {
    ...game,
    position,
    inCheck: isInCheck(position.board, position.turn),
    kifu: game.kifu.slice(0, -1),
    positionHistory: game.positionHistory.slice(0, -1)
  }
}

/** 投了する。負けるのは loser（省略すると手番の側）。対局中でなければ何も変えない */
export function resign(game: Game, loser: Player = game.position.turn): Game {
  if (game.status !== 'playing') return game
  const winner = opponent(loser)
  return { ...game, status: 'finished', result: { winner, endReason: 'resign' } }
}

/**
 * 時間切れ: loser の負けで終局する。
 * 時間を使うのは手番の側だけなので、対局中でない・loser が手番でないときは何も変えない
 * （時間切れの知らせが届く前に指せていたときに、相手を負けにしないため）
 */
export function timeout(game: Game, loser: Player): Game {
  if (game.status !== 'playing' || loser !== game.position.turn) return game
  return {
    ...game,
    status: 'finished',
    result: { winner: opponent(loser), endReason: 'timeout' }
  }
}

/** 対局の外で決まった結果で終える（オンラインの対局で、サーバーが決めた勝敗）。対局中でなければ何も変えない */
export function endGame(game: Game, result: GameResult): Game {
  return game.status === 'playing' ? { ...game, status: 'finished', result } : game
}
