import { useEffect, useState, useSyncExternalStore } from 'react'
import { clockLimit, isUnlimited } from '../domain/timeControl'
import type { ClockState, GameStatus, Player, TimeControl } from '../domain/types'

const ZERO: ClockState = {
  elapsed: 0,
  sente: 0,
  gote: 0,
  currentThink: 0,
  limits: null,
  timedOut: null
}

const toSeconds = (ms: number): number => Math.floor(ms / 1000)

/**
 * 時計の本体。時間はミリ秒で積み上げ、秒への切り捨ては表示値を作るときだけ行う。
 *
 * sync は描画中に呼ぶ。終局した最初の描画から確定した時間を返すためで、
 * effect で反映すると、呼び出し側の effect が反映前の値で対局記録を保存してしまう。
 * 同じ status と turn で何度呼んでも結果は変わらない。
 */
function createClockStore() {
  let status: GameStatus = 'idle'
  let turn: Player = 'sente'
  let startedAt = 0
  let turnStartedAt = 0
  let usedMs: Record<Player, number> = { sente: 0, gote: 0 }
  let timeControl: TimeControl | null = null
  let snapshot = ZERO
  const listeners = new Set<() => void>()

  const read = (now: number): ClockState => {
    const think = status === 'playing' ? now - turnStartedAt : 0
    const base = {
      elapsed: toSeconds(now - startedAt),
      sente: toSeconds(usedMs.sente),
      gote: toSeconds(usedMs.gote),
      currentThink: toSeconds(think)
    }
    if (timeControl === null) return { ...base, limits: null, timedOut: null }

    const limitOf = (player: Player) =>
      clockLimit(timeControl!, usedMs[player], player === turn ? think : 0)
    const { timedOut: senteOut, ...sente } = limitOf('sente')
    const { timedOut: goteOut, ...gote } = limitOf('gote')
    const timedOut: Player | null =
      status !== 'playing'
        ? null
        : turn === 'sente'
          ? senteOut
            ? 'sente'
            : null
          : goteOut
            ? 'gote'
            : null
    return { ...base, limits: { sente, gote }, timedOut }
  }

  return {
    /** 持ち時間の設定は対局の開始時に決まる。制限なしは null で持つ */
    setTimeControl(next: TimeControl | undefined): void {
      const limited = next !== undefined && !isUnlimited(next)
      timeControl = limited ? next : null
    },
    sync(nextStatus: GameStatus, nextTurn: Player): void {
      if (nextStatus === status && nextTurn === turn) return
      const now = Date.now()
      const wasPlaying = status === 'playing'
      // 加算先は直前の手番。詰みでは手番交代と終局が同時に届く
      if (wasPlaying) usedMs[turn] += now - turnStartedAt
      status = nextStatus
      turn = nextTurn
      turnStartedAt = now

      if (nextStatus === 'idle') {
        usedMs = { sente: 0, gote: 0 }
        snapshot = ZERO
        return
      }
      if (nextStatus === 'playing' && !wasPlaying) {
        startedAt = now
        usedMs = { sente: 0, gote: 0 }
      }
      if (wasPlaying || nextStatus === 'playing') snapshot = read(now)
    },
    tick(): void {
      if (status !== 'playing') return
      snapshot = read(Date.now())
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
  timeControl?: TimeControl
): ClockState {
  const [store] = useState(createClockStore)
  // sync より先に設定する（最初の描画から limits を返すため）
  store.setTimeControl(timeControl)
  store.sync(status, turn)
  const limited = timeControl !== undefined && !isUnlimited(timeControl)

  useEffect(() => {
    if (status !== 'playing') return
    // 時間制限があるときは、時間切れをすぐ反映するため短い間隔で更新する
    const timer = setInterval(store.tick, limited ? 200 : 1000)
    return () => clearInterval(timer)
  }, [status, limited, store])

  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
