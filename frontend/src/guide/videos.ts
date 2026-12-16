import { GUIDE } from './content'
import { TACTIC_VIDEO_IDS, tacticVideoFor } from './tactics/video'
import type { GuideVideo } from './types'

/**
 * 録画する動画の一覧（遊び方、続けて戦法の順）。録画・計画・タイムラインはこの一覧を使う
 */
export function allGuideVideos(): GuideVideo[] {
  return [
    ...GUIDE.sections.flatMap((section) => (section.video ? [section.video] : [])),
    ...TACTIC_VIDEO_IDS.flatMap((id) => {
      const video = tacticVideoFor(id)
      return video ? [video] : []
    })
  ]
}
