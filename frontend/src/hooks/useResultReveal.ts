import { useEffect, useState } from 'react'
import type { GameResult } from '../domain/game/game'
import { prefersReducedMotion } from './useArrival'

/** 詰みで、最後の手が着いてから結果を出すまでの間 */
const MATE_PAUSE_MS = 1000

/**
 * 終局の結果を、出してよいか。詰みは詰んだ形を見せてから出す。
 * 待っている間のクリックかキー操作で、すぐに出す。
 * @param arriving 最後の手の駒が、まだ着いていない
 */
export function useResultReveal(
  result: GameResult | null,
  arriving: boolean,
  animatesMoves: boolean
): boolean {
  const [revealed, setRevealed] = useState<GameResult | null>(null)
  const waiting =
    result?.endReason === 'checkmate' &&
    result !== revealed &&
    animatesMoves &&
    !prefersReducedMotion()

  useEffect(() => {
    if (!waiting) return
    const reveal = () => setRevealed(result)
    const handleKeyDown = (event: KeyboardEvent) => {
      // 出したダイアログのボタンにフォーカスが移るので、押したキーがそのボタンまで押さないようにする
      if (event.key === 'Enter' || event.key === ' ') event.preventDefault()
      reveal()
    }
    // キャプチャの段階で聞くので、詰ませた手のクリックが伝わり終わる前に付けても拾わない
    document.addEventListener('click', reveal, true)
    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('click', reveal, true)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [waiting, result])

  useEffect(() => {
    if (!waiting || arriving) return
    const timer = setTimeout(() => setRevealed(result), MATE_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [waiting, arriving, result])

  return result !== null && !waiting
}
