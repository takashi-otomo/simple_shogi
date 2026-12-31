import { flushSync } from 'react-dom'
import { prefersReducedMotion } from './useArrival'

/** つないで見せる絵の名前。motion.css と同じにする */
const NAME = 'opponent'

const setName = (element: HTMLElement | null, name: string) =>
  element?.style.setProperty('view-transition-name', name)

/**
 * 画面を切り替えるときに、同じ絵をつないだまま、元の場所から行き先へ動かして見せる（共有要素遷移）。
 * 対応していないブラウザと、「動き」がなし・端末の「動きを減らす」設定では、すぐに切り替える。
 * @param from 元の画面の絵
 * @param update 画面を切り替える
 * @param findTo 切り替えた後の画面から、同じ絵を探す
 */
export function morph(
  from: HTMLElement | null,
  update: () => void,
  findTo: () => HTMLElement | null
): void {
  if (
    !from?.closest('[data-animates="true"]') ||
    !document.startViewTransition ||
    prefersReducedMotion()
  ) {
    return update()
  }
  setName(from, NAME)
  let to: HTMLElement | null = null
  const transition = document.startViewTransition(() => {
    flushSync(update)
    setName(from, '')
    to = findTo()
    setName(to, NAME)
  })
  // 画面が隠れているときなどは、動かさずに切り替わる
  transition.ready.catch(() => {})
  void transition.finished.finally(() => setName(to, ''))
}
