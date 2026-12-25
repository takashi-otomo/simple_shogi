import { GUIDE } from './content'
import { GUIDE_TACTICS } from './tactics/content'
import { tacticVideo } from './tactics/video'
import type { GuideVideo } from './types'

/**
 * 録画する動画の一覧（遊び方、続けて戦法の順）。録画・計画・タイムラインはこの一覧を使う
 */
export function allGuideVideos(): GuideVideo[] {
  return [
    ...GUIDE.sections.flatMap((section) => (section.video ? [section.video] : [])),
    ...GUIDE_TACTICS.map(tacticVideo)
  ]
}
