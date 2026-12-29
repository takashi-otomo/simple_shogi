import type { StoryProgressRepository } from '../domain/record/storyProgressRepository'
import { STORIES, STORY_IDS } from '../domain/cpu/story'

/** 開発用: 全員に勝ったことにして、どの人物とも対局できるようにする。手元の進みは変えない */
export const allMembersOpen: StoryProgressRepository = {
  load: () =>
    Object.fromEntries(STORY_IDS.map((id) => [id, STORIES[id].members.map((member) => member.id)])),
  save: () => {},
  loadBadges: () => ({}),
  saveBadges: () => {}
}

/** URL の ?stories=all を読む。準備中のストーリーも選べるようにする。本番の画面では、いつも false */
export const wantsAllStories = (search: string, enabled: boolean): boolean =>
  enabled && new URLSearchParams(search).get('stories') === 'all'

/** URL の ?open=all を読む。本番の画面では、いつも false */
export const wantsAllOpen = (search: string, enabled: boolean): boolean =>
  enabled && new URLSearchParams(search).get('open') === 'all'
