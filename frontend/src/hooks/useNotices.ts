import { useEffect, useState } from 'react'
import type { Notice, NoticeBoard } from '../application/ports/noticeBoard'

/** 運営からのお知らせ。wanted になるたびに読み直す */
export function useNotices(board: NoticeBoard | null, wanted: boolean): readonly Notice[] {
  const [notices, setNotices] = useState<readonly Notice[]>([])
  useEffect(() => {
    if (!board || !wanted) return
    let current = true
    void board.load().then((loaded) => {
      if (current) setNotices(loaded)
    })
    return () => {
      current = false
    }
  }, [board, wanted])
  return notices
}
