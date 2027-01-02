/** ブラウザーと、サーバーの「対局の部屋」がやり取りする通知の形。両方で使う */
import type { Spent } from '../../domain/clock/timeControl'
import type { TimeControl } from '../../domain/clock/types'
import type { EndReason } from '../../domain/game/types'
import type { Handicap } from '../../domain/shogi/handicap'
import type { Player } from '../../domain/shogi/types'

/** 通知の形を変えたら増やす。違う版とは対局させない */
export const PROTOCOL_VERSION = 1

/** つながっていることを確かめる合図。返事が来ないことで、自分の通信が切れたと分かる */
export const PING = 'ping'
export const PONG = 'pong'

/** 招待のリンクを使える長さ。だれも来ない部屋を、サーバーが消すまでの長さと同じにする */
export const INVITATION_MS = 24 * 3_600_000

/** 手番の相手がこの間つながらなければ、勝ちにできる */
export const ABANDON_MS = 180_000

export interface RoomTerms {
  readonly timeControl: TimeControl
  /** 平手なら null */
  readonly handicap: Handicap | null
}

/** 待合室で組ませる対局の条件。人が少ないうちは 1 つだけにする */
export const MATCH_TERMS: RoomTerms = {
  timeControl: { mainSeconds: 600, byoyomiSeconds: 30 },
  handicap: null
}

export interface RoomEnding {
  readonly reason: EndReason
  /** 引き分けなら null */
  readonly winner: Player | null
}

export type RoomRejectReason =
  | 'notPlaying'
  | 'notYourTurn'
  | 'illegal'
  /** 手の番号が合わない。いまの局面を送り直す */
  | 'outOfStep'

/** 画面の種類。スマホの扱いにする画面は、縦と横に分ける */
export type ScreenKind = 'pc' | 'tall' | 'wide'

/** 1 局の操作のまとめ（operations.ts） */
export interface OperationReport {
  readonly screen: ScreenKind
  readonly reselects: number
  readonly misses: number
  /** 触らずに終わったら null */
  readonly firstTouchMs: number | null
}

export type ClientMessage =
  | { readonly type: 'hello'; readonly version: number; readonly seat: string }
  /** ply は何手指した後の手か（最初の手は 0） */
  | { readonly type: 'move'; readonly ply: number; readonly code: string }
  | { readonly type: 'resign' }
  | { readonly type: 'claimAbandoned' }
  /** 相手がつながっているかをたずねる。答えは presence */
  | { readonly type: 'checkPeer' }
  /** 始まる前に、招待をやめる */
  | { readonly type: 'cancel' }
  /** 終局の後に 1 度だけ送る。答えはない */
  | ({ readonly type: 'operations' } & OperationReport)

export interface ClockView {
  readonly spent: Readonly<Record<Player, Spent>>
  /** いまの手番で、もう考えた長さ（ミリ秒） */
  readonly thinkMs: number
}

export type ServerMessage =
  | {
      readonly type: 'state'
      readonly you: Player
      readonly status: 'waiting' | 'playing' | 'finished'
      readonly terms: RoomTerms
      readonly moves: readonly string[]
      readonly clock: ClockView
      readonly online: Readonly<Record<Player, boolean>>
      readonly ending: RoomEnding | null
    }
  | {
      readonly type: 'moved'
      readonly ply: number
      readonly code: string
      readonly clock: ClockView
    }
  | { readonly type: 'ended'; readonly ending: RoomEnding }
  /** offlineMs は、つながらなくなってからの長さ。つながっていれば 0 */
  | {
      readonly type: 'presence'
      readonly player: Player
      readonly online: boolean
      readonly offlineMs: number
    }
  | { readonly type: 'rejected'; readonly reason: RoomRejectReason | 'notAbandoned' }

/** 待合室からの通知。2 人そろうと届く。両方の席は、もう決まっている */
export interface LobbyMessage {
  readonly type: 'matched'
  readonly room: string
  readonly seat: string
  readonly player: Player
}

/** 部屋と待合室が接続を切るときの番号 */
export const CLOSE = {
  /** 同じ人が、ほかの画面で開いた */
  replaced: 4000,
  /** 版が違う。画面を読み込み直す */
  version: 4001,
  badMessage: 4002,
  /** 席の合言葉が違う */
  wrongSeat: 4003,
  tooMany: 4004,
  /** 部屋がなくなった */
  gone: 4005
} as const
