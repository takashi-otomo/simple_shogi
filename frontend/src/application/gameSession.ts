/**
 * 対局と、画面で操作している途中の状態（駒の選択・成りの選択待ち・通知）。
 * 対局の決まりは domain/game が守り、ここでは操作を指し手に組み立てる
 */
import { pieceAt } from '../domain/shogi/board'
import { sameSquare } from '../domain/shogi/square'
import {
  canUndoMove,
  createGame,
  playMove,
  resign,
  startGame,
  timeout,
  undoMove,
  type Game,
  type PlayResult
} from '../domain/game/game'
import { getLegalDropTargets, getLegalMoveTargets } from '../domain/shogi/rules'
import type { Handicap } from '../domain/shogi/handicap'
import { opponent } from '../domain/shogi/pieces'
import { afterCpuMove, CALM, type BattleMood } from './battleMood'
import { isCpuTurn } from './cpuOpponent'
import { isWatch, isWatchOver, type SessionCpu } from './cpuWatch'
import type { Spent } from '../domain/clock/timeControl'
import type { MoveCommand } from '../domain/shogi/moveCommand'
import type { HandPieceType, KifuEntry, Player, Square, Move } from '../domain/shogi/types'

export type Selection =
  { kind: 'square'; square: Square } | { kind: 'hand'; pieceType: HandPieceType } | null

export interface PendingPromotion {
  from: Square
  to: Square
}

/** 強制成りの通知 */
export interface ForcedPromotionNotice {
  kind: 'forcedPromotion'
  owner: Player
  pieceType: 'pawn' | 'lance' | 'knight'
  notation: string
}

/** CPU の思考が動かず、簡単な読みで代わりに指したことの通知 */
export interface CpuFallbackNotice {
  kind: 'cpuFallback'
}

/** 振り駒の結果の通知 */
export interface FurigomaNotice {
  kind: 'furigoma'
  humanSide: Player
  /** 相手が、オンラインの人 */
  online?: boolean
}

/** 観戦を手数の上限で打ち切ったことの通知 */
export interface WatchLimitNotice {
  kind: 'watchLimit'
}

export type Notice = ForcedPromotionNotice | CpuFallbackNotice | FurigomaNotice | WatchLimitNotice

/** サーバーの時計の値と、受け取った時刻（ミリ秒） */
export interface ServerClock {
  readonly spent: Readonly<Record<Player, Spent>>
  readonly thinkMs: number
  readonly receivedAt: number
}

/** オンラインの対局での、自分の側 */
export interface OnlineSeat {
  readonly you: Player
  readonly clock: ServerClock
}

export interface GameSession {
  game: Game
  selection: Selection
  /** 選択中の駒（または持ち駒）で動ける／打てるマス */
  legalTargets: readonly Square[]
  pendingPromotion: PendingPromotion | null
  notice: Notice | null
  /** 対局の CPU。人どうしの対局では null、観戦では両方の側 */
  cpu: SessionCpu
  /** 直前に CPU かオンラインの相手が指した手。駒を動かして見せるために使う。対局が次に変わると null に戻る */
  cpuMove: Move | null
  /** この対局で待ったを使った。記録と達成に残す */
  usedUndo: boolean
  /** CPU の人物の表情とカットイン。観戦では使わない */
  battle: BattleMood
  /** オンラインの対局でなければ null */
  online: OnlineSeat | null
}

export type GameSessionAction =
  /** handicap: 省略すると平手。furigoma: 手番を振り駒で決めたので、結果を知らせる */
  | { type: 'START'; handicap?: Handicap | null; cpu?: SessionCpu; furigoma?: boolean }
  /**
   * CPU の手を指す。game は考え始めたときの対局で、いまの対局と違えば指さない
   * fallback: 思考が動かず、簡単な読みで代わりに選んだ手
   * score: CPU の側から見た読みの点。分からなければ省く
   */
  | {
      type: 'CPU_MOVE'
      game: Game
      command: MoveCommand
      fallback: boolean
      score?: number | null
    }
  /** CPU が投了する。考え始めたときの対局でなければ何もしない */
  | { type: 'CPU_RESIGN'; game: Game }
  | { type: 'SELECT_SQUARE'; square: Square }
  | { type: 'SELECT_HAND'; pieceType: HandPieceType }
  | { type: 'CLEAR_SELECTION' }
  | { type: 'CHOOSE_PROMOTION'; promote: boolean }
  | { type: 'RESIGN' }
  | { type: 'RESET' }
  /** 待った: 直前の 1 手を取り消す（対局中で 1 手以上指しているときだけ有効） */
  | { type: 'UNDO' }
  /** 時間切れ: loser の負けで終局する（対局中で、loser が手番のときだけ有効） */
  | { type: 'TIMEOUT'; loser: Player }
  /**
   * サーバーの対局に合わせる。自分の手がまだ届いていないだけなら、手元の対局を残す
   * force: 手が断られたので、届いていない手も捨てる
   */
  | { type: 'SYNC'; game: Game; online: OnlineSeat; force?: boolean; furigoma?: boolean }
  | { type: 'DISMISS_NOTICE' }

/** 何も選んでいない状態で、対局を操作し始める */
export function createGameSession(
  game: Game = createGame(),
  cpu: SessionCpu = null,
  usedUndo = false,
  battle: BattleMood = CALM,
  online: OnlineSeat | null = null
): GameSession {
  return {
    game,
    selection: null,
    legalTargets: [],
    pendingPromotion: null,
    notice: null,
    cpu,
    cpuMove: null,
    usedUndo,
    battle,
    online
  }
}

function clearSelection(session: GameSession): GameSession {
  return { ...session, selection: null, legalTargets: [] }
}

function noticeOf({ move, notation, forcedPromotion }: KifuEntry): Notice | null {
  if (!forcedPromotion || move.kind !== 'move') return null
  // 行き所がなくなるのは歩・香・桂だけ
  const pieceType = move.piece.type as ForcedPromotionNotice['pieceType']
  return { kind: 'forcedPromotion', owner: move.player, pieceType, notation }
}

/** 1 手を指す。指せたら選択と成りの選択待ちを消し、強制成りなら通知を出す */
export function playInSession(
  session: GameSession,
  command: MoveCommand
): { ok: true; session: GameSession } | Extract<PlayResult, { ok: false }> {
  const result = playMove(session.game, command)
  if (!result.ok) return result
  return {
    ok: true,
    session: {
      ...createGameSession(
        result.game,
        session.cpu,
        session.usedUndo,
        { ...session.battle, cue: null },
        session.online
      ),
      notice: noticeOf(result.entry)
    }
  }
}

/** 選んだマスへ指す。成るかどうかを選べる手は、選択を待つ */
function tryPlay(session: GameSession, command: MoveCommand): GameSession {
  const result = playInSession(session, command)
  if (result.ok) return result.session
  if (result.reason === 'promotionChoiceRequired' && command.kind === 'move') {
    return { ...session, pendingPromotion: { from: command.from, to: command.to } }
  }
  return session
}

function selectSquare(session: GameSession, square: Square): GameSession {
  const { selection, legalTargets } = session
  const { position } = session.game
  if (selection && legalTargets.some((target) => sameSquare(target, square))) {
    return tryPlay(
      session,
      selection.kind === 'square'
        ? { kind: 'move', from: selection.square, to: square }
        : { kind: 'drop', pieceType: selection.pieceType, to: square }
    )
  }
  const reselected = selection?.kind === 'square' && sameSquare(selection.square, square)
  if (!reselected && pieceAt(position.board, square)?.owner === position.turn) {
    return {
      ...session,
      selection: { kind: 'square', square },
      legalTargets: getLegalMoveTargets(position, square)
    }
  }
  return clearSelection(session)
}

function selectHand(session: GameSession, pieceType: HandPieceType): GameSession {
  const { selection } = session
  const { position } = session.game
  if (position.hands[position.turn][pieceType] < 1) return session
  if (selection?.kind === 'hand' && selection.pieceType === pieceType) {
    return clearSelection(session)
  }
  return {
    ...session,
    selection: { kind: 'hand', pieceType },
    legalTargets: getLegalDropTargets(position, pieceType)
  }
}

/** 待ったができるか（成りの選択待ちの間はできない） */
export function canUndo(session: GameSession): boolean {
  return undoneGame(session) !== session.game && session.pendingPromotion === null
}

/**
 * 待ったで戻る対局。戻せなければ、いまの対局のまま。
 * ストーリー・観戦・オンラインでは使えない。CPU との対局では、人が最後に指す前まで戻す
 */
function undoneGame({ game, cpu, online }: GameSession): Game {
  if (!canUndoMove(game) || isWatch(cpu) || online) return game
  if (!cpu) return undoMove(game)
  if (cpu.inStory) return game
  const count = game.position.turn === cpu.side ? 1 : 2
  if (game.kifu.length < count) return game
  return count === 1 ? undoMove(game) : undoMove(undoMove(game))
}

/** 対局の操作の結果を反映する。対局が変わらなければ、途中の状態もそのまま残す */
function withGame(session: GameSession, game: Game): GameSession {
  if (game === session.game) return session
  return createGameSession(game, session.cpu, session.usedUndo, { ...session.battle, cue: null })
}

/** 自分の指した手が、まだサーバーに届いていない */
export function isAhead(game: Game, served: Game, you: Player): boolean {
  return (
    served.status === 'playing' &&
    game.kifu.length === served.kifu.length + 1 &&
    game.kifu.at(-1)?.move.player === you
  )
}

function syncSession(
  session: GameSession,
  { game: served, online, force, furigoma }: Extract<GameSessionAction, { type: 'SYNC' }>
): GameSession {
  const { game } = session
  if (session.online && !force) {
    if (isAhead(game, served, online.you)) return session
    if (game.kifu.length === served.kifu.length && game.status === served.status) {
      return { ...session, online }
    }
  }
  const last = served.kifu.at(-1)
  const arrived =
    session.online && last?.move.player !== online.you && served.kifu.length > game.kifu.length
  return {
    ...createGameSession(served, null, false, CALM, online),
    cpuMove: (arrived && last?.move) || null,
    notice: furigoma
      ? { kind: 'furigoma', humanSide: online.you, online: true }
      : arrived && last
        ? noticeOf(last)
        : null
  }
}

export function gameSessionReducer(session: GameSession, action: GameSessionAction): GameSession {
  const { game, pendingPromotion } = session
  const selectable =
    game.status === 'playing' &&
    pendingPromotion === null &&
    !isWatch(session.cpu) &&
    !isCpuTurn(session) &&
    (!session.online || session.online.you === game.position.turn)
  switch (action.type) {
    case 'START':
      if (game.status !== 'idle') return session
      return {
        ...createGameSession(
          startGame(action.handicap ? createGame(action.handicap) : game),
          action.cpu ?? null
        ),
        notice:
          action.cpu && !isWatch(action.cpu) && action.furigoma
            ? { kind: 'furigoma', humanSide: opponent(action.cpu.side) }
            : null
      }
    case 'CPU_MOVE': {
      if (action.game !== game || !isCpuTurn(session)) return session
      const result = playInSession(session, action.command)
      if (!result.ok) return session
      const { game: next } = result.session
      const moved = {
        ...result.session,
        cpuMove: next.kifu.at(-1)?.move ?? null,
        // 詰みで終わったら、カットインを出さずに結果の画面に任せる
        battle:
          isWatch(session.cpu) || next.status !== 'playing'
            ? { ...session.battle, cue: null }
            : afterCpuMove(session.battle, {
                score: action.score ?? null,
                wasInCheck: game.inCheck,
                givesCheck: next.inCheck,
                ply: next.kifu.length
              })
      }
      if (isWatchOver(moved)) return { ...moved, notice: { kind: 'watchLimit' } }
      if (action.fallback) return { ...moved, notice: { kind: 'cpuFallback' } }
      // 振り駒の結果は、CPU がすぐに初手を指しても読めるように残す
      return session.notice?.kind === 'furigoma' && moved.notice === null
        ? { ...moved, notice: session.notice }
        : moved
    }
    case 'CPU_RESIGN':
      return action.game === game && isCpuTurn(session) ? withGame(session, resign(game)) : session
    case 'SELECT_SQUARE':
      return selectable ? selectSquare(session, action.square) : session
    case 'SELECT_HAND':
      return selectable ? selectHand(session, action.pieceType) : session
    case 'CLEAR_SELECTION':
      return pendingPromotion ? session : clearSelection(session)
    case 'CHOOSE_PROMOTION':
      if (!pendingPromotion) return session
      return tryPlay(session, { kind: 'move', ...pendingPromotion, promote: action.promote })
    case 'RESIGN':
      // オンラインの対局の勝敗と時間切れは、サーバーが決める
      if (isWatch(session.cpu) || session.online) return session
      // CPU が考えている間に投了しても、負けるのは人
      return withGame(session, resign(game, session.cpu ? opponent(session.cpu.side) : undefined))
    case 'TIMEOUT':
      return session.online ? session : withGame(session, timeout(game, action.loser))
    case 'RESET':
      return createGameSession()
    case 'UNDO':
      return canUndo(session)
        ? {
            ...withGame(session, undoneGame(session)),
            usedUndo: true,
            // 戻した局面の形勢は分からないので、普段の顔に戻す
            battle: { ...session.battle, mood: 'neutral', cue: null }
          }
        : session
    case 'SYNC':
      return syncSession(session, action)
    case 'DISMISS_NOTICE':
      return { ...session, notice: null }
  }
}
