/** テスト用の、運営が決めたこと */
import type { Bulletin, NoticeBoard } from '../application/ports/noticeBoard'
import { createCast, NOTHING_HIDDEN } from '../domain/cpu/cast'
import { PUBLIC_STORY_IDS } from '../domain/cpu/story'

/** 何も外していない一覧 */
export const WHOLE_CAST = createCast(PUBLIC_STORY_IDS, NOTHING_HIDDEN)

export const fakeBoard = (told: Partial<Bulletin>, last = NOTHING_HIDDEN): NoticeBoard => ({
  lastHidden: () => last,
  load: async () => ({
    notices: [],
    closed: { match: false, invite: false },
    hidden: NOTHING_HIDDEN,
    ...told
  })
})
