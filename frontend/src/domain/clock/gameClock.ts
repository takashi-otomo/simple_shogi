/**
 * 対局の時計。時刻はすべて引数のミリ秒で受け取り、現在時刻は読まない。
 * 時間はミリ秒で積み上げ、秒への切り捨ては表示の値を作るとき（readClock）だけ行う
 */
import type { ClockState, TimeControl } from './types'
import type { GameStatus } from '../game/types'
import type { Player } from '../shogi/types'
import { clockLimit, isUnlimited, spend, UNSPENT, type Spent } from './timeControl'

export interface GameClock {
  readonly status: GameStatus
  readonly turn: Player
  /** 対局を始めた時刻。対局を計っていなければ null */
  readonly startedAt: number | null
  /** いまの手番が始まった時刻。終局後は終局した時刻 */
  readonly turnStartedAt: number
  /** 完了した手番で使った時間の合計 */
  readonly usedMs: Readonly<Record<Player, number>>
  /** 持ち時間から引く分。計り方によって usedMs と違う */
  readonly spent: Readonly<Record<Player, Spent>>
  /** 持ち時間。時間制限なしなら null */
  readonly timeControl: TimeControl | null
}

const ZERO: ClockState = {
  elapsed: 0,
  sente: 0,
  gote: 0,
  currentThink: 0,
  limits: null,
  timedOut: null
}

const toSeconds = (ms: number): number => Math.floor(ms / 1000)

/** 対局前の時計 */
export function idleClock(): GameClock {
  return {
    status: 'idle',
    turn: 'sente',
    startedAt: null,
    turnStartedAt: 0,
    usedMs: { sente: 0, gote: 0 },
    spent: { sente: UNSPENT, gote: UNSPENT },
    timeControl: null
  }
}

/** 持ち時間を決める（対局の開始時）。時間制限なしの設定は null で持つ */
export function withTimeControl(clock: GameClock, timeControl: TimeControl | undefined): GameClock {
  const limited = timeControl !== undefined && !isUnlimited(timeControl)
  return { ...clock, timeControl: limited ? timeControl : null }
}

/** 対局の状態と手番の変化を反映する。変化がなければ同じ値を返す */
export function advanceClock(
  clock: GameClock,
  status: GameStatus,
  turn: Player,
  now: number
): GameClock {
  if (status === clock.status && turn === clock.turn) return clock
  if (status === 'idle') return { ...idleClock(), turn, timeControl: clock.timeControl }
  if (clock.status === 'playing') {
    // 加算先は直前の手番。詰みでは手番交代と終局が同時に届く
    const thinkMs = now - clock.turnStartedAt
    const usedMs = { ...clock.usedMs, [clock.turn]: clock.usedMs[clock.turn] + thinkMs }
    const { timeControl } = clock
    const spent = timeControl
      ? { ...clock.spent, [clock.turn]: spend(timeControl, clock.spent[clock.turn], thinkMs) }
      : clock.spent
    return { ...clock, status, turn, turnStartedAt: now, usedMs, spent }
  }
  if (status === 'playing') {
    return {
      ...clock,
      status,
      turn,
      startedAt: now,
      turnStartedAt: now,
      usedMs: { sente: 0, gote: 0 },
      spent: { sente: UNSPENT, gote: UNSPENT }
    }
  }
  return { ...clock, status, turn }
}

/**
 * サーバーの時計に合わせる（オンラインの対局）。
 * @param thinkMs at の時点で、いまの手番で考えた長さ
 */
export function syncClock(
  clock: GameClock,
  { spent, thinkMs }: Pick<GameClock, 'spent'> & { readonly thinkMs: number },
  at: number
): GameClock {
  if (clock.status === 'idle') return clock
  const turnStartedAt = clock.status === 'playing' ? at - thinkMs : clock.turnStartedAt || at
  // 開き直した対局では、手元で計った分がないので、サーバーの分で補う
  const usedMs = {
    sente: Math.max(clock.usedMs.sente, spent.sente.chargedMs),
    gote: Math.max(clock.usedMs.gote, spent.gote.chargedMs)
  }
  const startedAt = Math.min(
    clock.startedAt ?? turnStartedAt,
    turnStartedAt - usedMs.sente - usedMs.gote
  )
  return { ...clock, spent, turnStartedAt, usedMs, startedAt }
}

/** 表示と記録に使う、秒の値にする */
export function readClock(clock: GameClock, now: number): ClockState {
  const { status, turn, startedAt, turnStartedAt, usedMs, spent, timeControl } = clock
  if (startedAt === null) return ZERO
  const playing = status === 'playing'
  // 終局後は、終局した時刻で止める
  const at = playing ? now : turnStartedAt
  const thinkMs = at - turnStartedAt
  // 考えている間も止まって見えないように、手番の側の合計には、いまの手番の分も足す
  const usedBy = (player: Player) =>
    toSeconds(usedMs[player] + (playing && player === turn ? thinkMs : 0))
  const seconds = {
    elapsed: toSeconds(at - startedAt),
    sente: usedBy('sente'),
    gote: usedBy('gote'),
    currentThink: toSeconds(thinkMs)
  }
  if (timeControl === null) return { ...seconds, limits: null, timedOut: null }

  const limitOf = (player: Player) =>
    clockLimit(
      timeControl,
      spent[player].chargedMs,
      player === turn ? thinkMs : 0,
      spent[player].considerations
    )
  const { timedOut: senteOut, ...sente } = limitOf('sente')
  const { timedOut: goteOut, ...gote } = limitOf('gote')
  // 時間を使い切るのは手番の側だけ
  const out = turn === 'sente' ? senteOut : goteOut
  return { ...seconds, limits: { sente, gote }, timedOut: playing && out ? turn : null }
}
