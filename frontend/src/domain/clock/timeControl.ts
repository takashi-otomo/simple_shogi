import type { PlayerClockLimit, TimeControl } from './types'

/** 持ち時間も秒読みも 0 なら、時間制限なし（使った時間を記録するだけ） */
export function isUnlimited(tc: TimeControl): boolean {
  return tc.mainSeconds === 0 && tc.byoyomiSeconds === 0
}

const toCeilSeconds = (ms: number): number => Math.max(0, Math.ceil(ms / 1000))

/** 考慮時間 1 回の長さ。ストップウォッチ方式で切り捨てる単位も同じ */
const MINUTE_MS = 60_000

/** 1 人が前の手番までに使った分 */
export interface Spent {
  /** 持ち時間から引く合計（ミリ秒） */
  readonly chargedMs: number
  /** 使った考慮時間の回数 */
  readonly considerations: number
}

export const UNSPENT: Spent = { chargedMs: 0, considerations: 0 }

/** この手番で、持ち時間を使い切ってからの経過（ミリ秒）。使い切っていなければ負 */
const sinceMain = (tc: TimeControl, usedMs: number, thinkMs: number): number =>
  thinkMs - Math.max(0, tc.mainSeconds * 1000 - usedMs)

/** この手番で使い始めた考慮時間の回数（残りの回数は見ない） */
function startedConsiderations(tc: TimeControl, usedMs: number, thinkMs: number): number {
  const over = sinceMain(tc, usedMs, thinkMs) - tc.byoyomiSeconds * 1000
  return over < 0 ? 0 : Math.floor(over / MINUTE_MS) + 1
}

/** 1 手を指し終えたときに、使った分を足す */
export function spend(tc: TimeControl, spent: Spent, thinkMs: number): Spent {
  const charged = tc.counting === 'stopwatch' ? thinkMs - (thinkMs % MINUTE_MS) : thinkMs
  const started =
    tc.considerationCount && tc.byoyomiSeconds > 0
      ? startedConsiderations(tc, spent.chargedMs, thinkMs)
      : 0
  return {
    chargedMs: spent.chargedMs + charged,
    considerations: spent.considerations + started
  }
}

/**
 * 1 人分の残り時間。
 * @param usedMs その人が前の手番までに使った、持ち時間から引く合計（ミリ秒）
 * @param thinkMs いまの手番で考えている時間（手番でなければ 0）
 * @param usedConsiderations 前の手番までに使った考慮時間の回数
 */
export function clockLimit(
  tc: TimeControl,
  usedMs: number,
  thinkMs: number,
  usedConsiderations = 0
): PlayerClockLimit & { readonly timedOut: boolean } {
  const mainMs = tc.mainSeconds * 1000
  const byoyomiMs = tc.byoyomiSeconds * 1000
  const hasByoyomi = tc.byoyomiSeconds > 0
  const considerationsLeft = Math.max(0, (tc.considerationCount ?? 0) - usedConsiderations)
  const unused =
    hasByoyomi && tc.considerationCount
      ? { consideration: { left: considerationsLeft, active: false } }
      : {}

  if (isUnlimited(tc)) {
    return { mainLeft: 0, byoyomiLeft: null, inByoyomi: false, timedOut: false }
  }

  if (usedMs + thinkMs < mainMs) {
    return {
      mainLeft: toCeilSeconds(mainMs - usedMs - thinkMs),
      byoyomiLeft: hasByoyomi ? tc.byoyomiSeconds : null,
      inByoyomi: false,
      timedOut: false,
      ...unused
    }
  }

  // 持ち時間を使い切った。秒読みが無ければ切れ負け
  if (!hasByoyomi) {
    return { mainLeft: 0, byoyomiLeft: null, inByoyomi: false, timedOut: true }
  }
  // この手番で秒読みに入ってからの経過。前の手番で既に秒読みなら、手番の最初から数える
  const elapsed = sinceMain(tc, usedMs, thinkMs)
  const started = startedConsiderations(tc, usedMs, thinkMs)
  if (started > 0 && considerationsLeft > 0) {
    const timedOut = started > considerationsLeft
    return {
      mainLeft: 0,
      byoyomiLeft: timedOut ? 0 : toCeilSeconds(MINUTE_MS - ((elapsed - byoyomiMs) % MINUTE_MS)),
      inByoyomi: true,
      timedOut,
      consideration: { left: Math.max(0, considerationsLeft - started), active: true }
    }
  }
  return {
    mainLeft: 0,
    byoyomiLeft: toCeilSeconds(byoyomiMs - elapsed),
    inByoyomi: true,
    timedOut: elapsed >= byoyomiMs,
    ...unused
  }
}
