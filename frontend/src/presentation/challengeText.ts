/** ストーリーの縛りの名前と、ミッションの文（docs/story-challenges.md） */
import type { Challenge } from '../domain/cpu/challenge'
import type { CpuLevel } from '../domain/cpu/levels'
import { storyTerms } from '../domain/settings/storyTerms'
import { handicapName, removedText } from '../domain/shogi/handicap'

export const CHALLENGE_NAMES: Readonly<Record<Challenge, string>> = {
  quick: '早指し',
  handicap: '駒落ち',
  master: '達人'
}

/** 勝つ条件の短い呼び名。「平手」「早指し」「二枚落ち」「達人・二枚落ち」 */
export function termsName(challenge: Challenge | null, level: CpuLevel): string {
  if (challenge === 'quick') return CHALLENGE_NAMES.quick
  const { handicap } = storyTerms(challenge, level)
  if (!handicap) return '平手'
  const name = handicapName(handicap)
  return challenge === 'master' ? `${CHALLENGE_NAMES.master}・${name}` : name
}

export interface Mission {
  readonly title: string
  readonly lines: readonly string[]
}

const NO_UNDO = '縛りでは、待ったを使えません。'

export function missionOf(challenge: Challenge | null, level: CpuLevel): Mission {
  const title = `${termsName(challenge, level)}で勝つ`
  const { handicap, timeControl } = storyTerms(challenge, level)
  if (handicap) {
    return {
      title,
      lines: [
        `あなたが${removedText(handicap)}を落とし、先に指します。${
          challenge === 'master'
            ? `1 手 ${timeControl.byoyomiSeconds} 秒以内で、考慮時間はありません。`
            : '時間制限はありません。'
        }`,
        NO_UNDO
      ]
    }
  }
  if (challenge) {
    const { byoyomiSeconds, considerationCount } = timeControl
    return {
      title,
      lines: [
        `1 手 ${byoyomiSeconds} 秒以内に指します。考慮時間は 1 分×${considerationCount} 回です。振り駒で先手と後手を決めます。`,
        NO_UNDO
      ]
    }
  }
  return { title, lines: ['時間制限はありません。使った時間を記録します。'] }
}

/** 達人に挑むのに足りないバッジの言い方。カードに入るように短くする。「あと駒落ち」 */
export const missingText = (missing: readonly Challenge[]): string =>
  `あと${missing.map((challenge) => CHALLENGE_NAMES[challenge]).join('・')}`

/** その先は、まだ名前を出さない */
export const NEXT_TEASER = 'この先に、まだ何かがあるようです。'
