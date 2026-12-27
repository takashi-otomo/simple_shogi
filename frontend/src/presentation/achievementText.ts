/** 達成と、次の相手のすすめの文 */
import type { CpuLevel } from '../domain/cpu/levels'
import type { Story } from '../domain/cpu/story'
import type { NextOpponent } from '../domain/record/nextOpponent'
import type { Achievement, AchievementId } from '../domain/record/types'
import { handicapName } from '../domain/shogi/handicap'
import { characterText } from './cpuCharacters'
import { formatRecordDate } from './format'

const NAMES: Record<Exclude<AchievementId, `win-level-${number}`>, string> = {
  'win-handicap-giver': '駒を落とす側（上手）で勝利',
  'win-handicap-receiver': '駒落ちの下手で勝利',
  'win-all-styles': 'すべての戦法に勝利',
  'tsume-10': '詰将棋を 10 問解く',
  'tsume-30': '詰将棋を 30 問解く',
  'tsume-100': '詰将棋を 100 問解く'
}

export function achievementName(id: AchievementId): string {
  const level = /^win-level-(\d+)$/.exec(id)?.[1]
  return level ? `レベル ${level} に初勝利` : NAMES[id as keyof typeof NAMES]
}

/** 一覧の状態の文。色だけに頼らず、文字で区別する */
export function achievementState(achievement: Achievement | undefined): string {
  if (!achievement) return '未達成'
  const undo = achievement.usedUndo ? '待ったあり・' : ''
  return `達成済み（${undo}${formatRecordDate(achievement.achievedAt)}）`
}

/** そのレベルが本来の強さの人物。「ギンタかフリ子」。いなければ「 CPU 」 */
const charactersAt = (story: Story | null, level: CpuLevel): string =>
  story?.members
    .filter((member) => member.level === level)
    .map((member) => characterText(member).name)
    .join('か') || ' CPU '

export function nextOpponentText(next: NextOpponent, story: Story | null): string {
  return next.kind === 'level'
    ? `次はレベル ${next.level} の${charactersAt(story, next.level)}に挑戦してみませんか。`
    : `次は、自由対戦の${handicapName(next.handicap)}（CPU が駒を落とす）で指してみませんか。`
}
