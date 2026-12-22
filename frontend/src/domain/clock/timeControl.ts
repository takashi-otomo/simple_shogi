import type { PlayerClockLimit, TimeControl } from './types'

/** 持ち時間も秒読みも 0 なら、時間制限なし（使った時間を記録するだけ） */
export function isUnlimited(tc: TimeControl): boolean {
  return tc.mainSeconds === 0 && tc.byoyomiSeconds === 0
}

const toCeilSeconds = (ms: number): number => Math.max(0, Math.ceil(ms / 1000))

/**
 * 1 人分の残り時間。
 * @param usedMs その人が前の手番までに使った合計（ミリ秒）
 * @param thinkMs いまの手番で考えている時間（手番でなければ 0）
 */
export function clockLimit(
  tc: TimeControl,
  usedMs: number,
  thinkMs: number
): PlayerClockLimit & { readonly timedOut: boolean } {
  const mainMs = tc.mainSeconds * 1000
  const byoyomiMs = tc.byoyomiSeconds * 1000
  const hasByoyomi = tc.byoyomiSeconds > 0

  if (isUnlimited(tc)) {
    return { mainLeft: 0, byoyomiLeft: null, inByoyomi: false, timedOut: false }
  }

  if (usedMs + thinkMs < mainMs) {
    return {
      mainLeft: toCeilSeconds(mainMs - usedMs - thinkMs),
      byoyomiLeft: hasByoyomi ? tc.byoyomiSeconds : null,
      inByoyomi: false,
      timedOut: false
    }
  }

  // 持ち時間を使い切った。秒読みが無ければ切れ負け
  if (!hasByoyomi) {
    return { mainLeft: 0, byoyomiLeft: null, inByoyomi: false, timedOut: true }
  }
  // この手番で秒読みに入ってからの経過。前の手番で既に秒読みなら、手番の最初から数える
  const elapsed = thinkMs - Math.max(0, mainMs - usedMs)
  return {
    mainLeft: 0,
    byoyomiLeft: toCeilSeconds(byoyomiMs - elapsed),
    inByoyomi: true,
    timedOut: elapsed >= byoyomiMs
  }
}
