import { useEffect, useState } from 'react'
import type { KifuEntry, Move } from '../domain/shogi/types'

/** 成った駒が裏返る時間。Piece.css の --flip-ms と同じにする */
export const FLIP_MS = 450

/** 1 手だけ進んだときに、その手を返す。待った・初めからやり直したとき・最初の表示では null */
export function useLatestMove(kifu: readonly KifuEntry[]): Move | null {
  const [seen, setSeen] = useState<{ count: number; move: Move | null }>({
    count: kifu.length,
    move: null
  })
  if (seen.count === kifu.length) return seen.move
  const move = kifu.length === seen.count + 1 ? kifu[seen.count].move : null
  setSeen({ count: kifu.length, move })
  return move
}

/**
 * 成った手を、駒が裏返り終わるまでのあいだだけ返す。
 * @param move 指したばかりの手
 * @param delayMs 裏返し始めるまでの時間。駒が着くのを待つときに使う
 */
export function useFlip(move: Move | null, enabled: boolean, delayMs: number) {
  const [flipped, setFlipped] = useState<Move | null>(null)

  useEffect(() => {
    // 切っている間も「裏返した」ことにする。後で「あり」にしたときに、前の手を裏返さないため
    const timer = setTimeout(() => setFlipped(move), delayMs + FLIP_MS)
    return () => clearTimeout(timer)
  }, [move, delayMs])

  if (!enabled || move === flipped || move?.kind !== 'move' || !move.promote) return null
  return { square: move.to, before: move.piece, delayMs }
}
