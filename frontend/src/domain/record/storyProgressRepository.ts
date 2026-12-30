import type { StoryBadges, StoryWins } from './storyProgress'

/** ストーリーの進みの保存先。対局履歴とは別に残す */
export interface StoryProgressRepository {
  /** まだ保存していない、または壊れていて読めなければ null */
  load(): StoryWins | null
  save(wins: StoryWins): void
  /** 縛りで勝った人物。まだなければ空 */
  loadBadges(): StoryBadges
  saveBadges(badges: StoryBadges): void
}
