import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ClockState, GameStatus, Player } from '../domain/types'

const ZERO: ClockState = { elapsed: 0, sente: 0, gote: 0, currentThink: 0 }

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
  let snapshot = ZERO
  const listeners = new Set<() => void>()

  const read = (now: number): ClockState => ({
    elapsed: toSeconds(now - startedAt),
    sente: toSeconds(usedMs.sente),
    gote: toSeconds(usedMs.gote),
    currentThink: status === 'playing' ? toSeconds(now - turnStartedAt) : 0
  })

  return {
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

export function useGameClock(status: GameStatus, turn: Player): ClockState {
  const [store] = useState(createClockStore)
  store.sync(status, turn)

  useEffect(() => {
    if (status !== 'playing') return
    const timer = setInterval(store.tick, 1000)
    return () => clearInterval(timer)
  }, [status, store])

  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
