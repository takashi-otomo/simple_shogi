import { useCallback, useSyncExternalStore } from 'react'

/** 画面の大きさの条件に当てはまるか。大きさの変化を追えなければ（jsdom）、false */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia?.(query)
      list?.addEventListener?.('change', onChange)
      return () => list?.removeEventListener?.('change', onChange)
    },
    [query]
  )
  return useSyncExternalStore(subscribe, () => {
    const list = window.matchMedia?.(query)
    return typeof list?.addEventListener === 'function' && list.matches
  })
}
