import { useEffect, useMemo, useState } from 'react'
import type { Bulletin, NoticeBoard } from '../application/ports/noticeBoard'
import type { StoryId } from '../domain/cpu/character'
import { createCast, NOTHING_HIDDEN } from '../domain/cpu/cast'

const OPEN = { match: false, invite: false }

/** 運営が決めたこと。wanted になるたびに読み直す。読めなければ、前の内容のまま */
export function useBulletin(
  board: NoticeBoard | null,
  wanted: boolean,
  storyIds: readonly StoryId[]
) {
  const [bulletin, setBulletin] = useState<Bulletin>(() => ({
    notices: [],
    closed: OPEN,
    hidden: board?.lastHidden() ?? NOTHING_HIDDEN
  }))
  useEffect(() => {
    if (!board || !wanted) return
    let current = true
    void board.load().then((loaded) => {
      if (current && loaded) setBulletin(loaded)
    })
    return () => {
      current = false
    }
  }, [board, wanted])
  // 同じ内容を読み直しただけでは、作り直さない
  const key = JSON.stringify(bulletin.hidden)
  const cast = useMemo(() => createCast(storyIds, JSON.parse(key)), [storyIds, key])
  return { ...bulletin, cast, castKey: key }
}
