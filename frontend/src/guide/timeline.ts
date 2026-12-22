import type { GuideVideoTimeline } from './types'
import timelineJson from './videoTimeline.json'

/** 録画したときのチャプターの時刻（動画の id ごと） */
export const VIDEO_TIMELINE = timelineJson as Record<string, GuideVideoTimeline>
