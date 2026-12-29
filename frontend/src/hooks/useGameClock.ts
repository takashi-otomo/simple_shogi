import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ServerClock } from '../application/gameSession'
import {
  advanceClock,
  idleClock,
  readClock,
  syncClock,
  withTimeControl
} from '../domain/clock/gameClock'
import { isUnlimited } from '../domain/clock/timeControl'
import type { ClockState, TimeControl } from '../domain/clock/types'
import type { GameStatus } from '../domain/game/types'
import type { Player } from '../domain/shogi/types'

/**
 * 時計（domain/clock）に現在時刻を渡し、表示の値の変化を React に知らせる。
 *
 * sync は描画中に呼ぶ。終局した最初の描画から確定した時間を返すためで、
 * effect で反映すると、呼び出し側の effect が反映前の値で対局記録を保存してしまう。
 * 同じ status と turn で何度呼んでも結果は変わらない。
 */
function createClockStore() {
  let clock = idleClock()
  let snapshot = readClock(clock, 0)
  let served: ServerClock | null = null
  const listeners = new Set<() => void>()

  return {
    sync(
      status: GameStatus,
      turn: Player,
      timeControl: TimeControl | undefined,
      server: ServerClock | null
    ): void {
      const now = Date.now()
      const configured = withTimeControl(clock, timeControl)
      clock = advanceClock(configured, status, turn, now)
      if (server && server !== served) clock = syncClock(clock, server, server.receivedAt)
      served = server
      if (clock !== configured) snapshot = readClock(clock, now)
    },
    tick(): void {
      snapshot = readClock(clock, Date.now())
      listeners.forEach((listener) => listener())
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    getSnapshot: (): ClockState => snapshot
  }
}

export function useGameClock(
  status: GameStatus,
  turn: Player,
  timeControl?: TimeControl,
  /** オンラインの対局の、サーバーの時計。届くたびに合わせる */
  server: ServerClock | null = null
): ClockState {
  const [store] = useState(createClockStore)
  store.sync(status, turn, timeControl, server)
  const limited = timeControl !== undefined && !isUnlimited(timeControl)

  useEffect(() => {
    if (status !== 'playing') return
    // 時間制限があるときは、時間切れをすぐ反映するため短い間隔で更新する
    const timer = setInterval(store.tick, limited ? 200 : 1000)
    return () => clearInterval(timer)
  }, [status, limited, store])

  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
