import { useCallback, useSyncExternalStore } from 'react'

export interface Fullscreen {
  active: boolean
  toggle: () => void
}

function subscribe(onChange: () => void): () => void {
  document.addEventListener('fullscreenchange', onChange)
  return () => document.removeEventListener('fullscreenchange', onChange)
}

/**
 * アドレスバーを隠す全画面の切り替え（#479）。使えないブラウザでは null。
 * iPhone の Safari は動画しか全画面にできないので、ホーム画面に追加して開いてもらう
 */
export function useFullscreen(): Fullscreen | null {
  const active = useSyncExternalStore(subscribe, () => Boolean(document.fullscreenElement))
  const toggle = useCallback(() => {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    // 断られたら、いまの表示のままにする
    change.catch(() => undefined)
  }, [])
  return document.fullscreenEnabled ? { active, toggle } : null
}
