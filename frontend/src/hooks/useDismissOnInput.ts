import { useEffect } from 'react'

/** 画面のどこかを押すか、キーを押したら dismiss を呼ぶ。押したことは、そのまま下の画面にも届く */
export function useDismissOnInput(active: boolean, dismiss: () => void) {
  useEffect(() => {
    if (!active) return
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('keydown', dismiss, true)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('keydown', dismiss, true)
    }
  }, [active, dismiss])
}
