import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Move } from '../domain/shogi/types'

/** 指し終わった手の駒が、着くまでの時間。Piece.css の --arrival-ms と同じにする */
export const ARRIVAL_MS = 400

/** 端末が、動きを減らす設定になっているか */
export const prefersReducedMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * 指し終わった手を、駒が着くまでのあいだだけ返す。局面は先に進んでいて、見た目だけを後から動かす。
 * 打った駒は駒台から動かすので、駒台と盤を囲む要素に areaRef を付ける。
 * @param move 動かして見せる手。同じ手をもう一度見せるときは、別のオブジェクトを渡す
 */
export function useArrival(move: Move | null, enabled: boolean) {
  const areaRef = useRef<HTMLDivElement>(null)
  const [arrived, setArrived] = useState<Move | null>(null)
  const arrival = enabled && move !== arrived ? move : null

  useEffect(() => {
    // 切っている間も「着いた」ことにする。後で「あり」にしたときに、前の手を動かさないため
    const timer = setTimeout(() => setArrived(move), ARRIVAL_MS)
    return () => clearTimeout(timer)
  }, [move])

  useLayoutEffect(() => {
    if (arrival?.kind !== 'drop') return
    const piece = areaRef.current?.querySelector<HTMLElement>('[data-arriving="drop"]')
    const source = areaRef.current?.querySelector(
      `.komadai[data-owner="${arrival.player}"] [data-piece-type="${arrival.pieceType}"]`
    )
    const target = piece?.closest('.board-cell')
    if (!piece || !source || !target) return
    const [from, to] = [source.getBoundingClientRect(), target.getBoundingClientRect()]
    piece.style.setProperty('--from-x', `${from.x + from.width / 2 - to.x - to.width / 2}px`)
    piece.style.setProperty('--from-y', `${from.y + from.height / 2 - to.y - to.height / 2}px`)
  }, [arrival])

  return { arrival, areaRef }
}
