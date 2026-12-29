import { useSyncExternalStore } from 'react'
import type { ScreenKind } from '../application/online/protocol'

/** スマホの扱いにする画面。CSS の対象の幅（App.compact.css）と合わせる */
export const COMPACT_QUERY = '(max-width: 599px), (max-height: 500px) and (orientation: landscape)'

/** 大きさの変化を追える matchMedia がなければ（jsdom）、null */
function media(): MediaQueryList | null {
  const list = window.matchMedia?.(COMPACT_QUERY)
  return typeof list?.addEventListener === 'function' ? list : null
}

function subscribe(onChange: () => void): () => void {
  const list = media()
  list?.addEventListener('change', onChange)
  return () => list?.removeEventListener('change', onChange)
}

/** いまの画面の種類 */
export function screenKind(): ScreenKind {
  if (!media()?.matches) return 'pc'
  return window.innerWidth > window.innerHeight ? 'wide' : 'tall'
}

/** スマホの画面か。同じ操作を 2 つ置かないように、DOM を分けるところだけで使う */
export function useCompactLayout(): boolean {
  return useSyncExternalStore(subscribe, () => media()?.matches ?? false)
}
