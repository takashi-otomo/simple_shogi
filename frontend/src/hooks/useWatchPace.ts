import { useCallback, useState, useSyncExternalStore } from 'react'
import { WATCH_WAIT_MS } from '../application/cpuWatch'
import type { Game } from '../domain/game/game'
import type { WatchSpeed } from '../domain/settings/types'

function subscribeVisibility(listener: () => void): () => void {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

/** 観戦の進め方（一時停止・1 手進める・画面が隠れている間は止める） */
export function useWatchPace(game: Game, speed: WatchSpeed) {
  const [paused, setPaused] = useState(false)
  // 「1手進める」を押したときの対局。指して対局が変わると、また止まる
  const [stepFrom, setStepFrom] = useState<Game | null>(null)
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden)
  const stepping = paused && stepFrom === game

  const reset = useCallback(() => {
    setPaused(false)
    setStepFrom(null)
  }, [])

  return {
    paused,
    stepping,
    running: !hidden && (!paused || stepping),
    // 押して進める 1 手は、待たせない
    waitMs: stepping ? 0 : WATCH_WAIT_MS[speed],
    togglePause: () => {
      setStepFrom(null)
      setPaused(!paused)
    },
    step: () => setStepFrom(game),
    reset
  }
}
