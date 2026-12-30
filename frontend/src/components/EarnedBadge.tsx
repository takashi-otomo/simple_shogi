import type { Challenge } from '../domain/cpu/challenge'
import type { CpuCharacter } from '../domain/cpu/character'
import { MASTER_NEEDS } from '../domain/cpu/challenge'
import type { StoryLevel } from '../domain/record/storyProgress'
import { CHALLENGE_NAMES, NEXT_TEASER } from '../presentation/challengeText'
import { characterText } from '../presentation/cpuCharacters'
import { BadgeSlots, ChallengeBadge } from './ChallengeBadge'
import { MasterLevels } from './MasterLevels'
import './EarnedBadge.css'

export interface EarnedBadgeProps {
  character: CpuCharacter
  /** 今回着いたバッジ */
  challenge: Challenge
  /** 今回の分も入れた、その人物のバッジ */
  worn: readonly Challenge[]
  /** 今回の分も入れた、達人を達成したレベル */
  levels: readonly StoryLevel[]
}

/** 縛りに勝って着いたバッジと、この先の予告（デザイン 07h・M6d） */
export function EarnedBadge({ character, challenge, worn, levels }: EarnedBadgeProps) {
  const rest = MASTER_NEEDS.find((other) => !worn.includes(other))
  return (
    <div className="earned-badge" data-testid="earned-badge">
      <ChallengeBadge challenge={challenge} />
      <div>
        <strong>
          {characterText(character).name}に、{CHALLENGE_NAMES[challenge]}のバッジが着きました
        </strong>
        {challenge === 'master' ? (
          <>
            <MasterLevels levels={levels} />
            {levels.every(({ mastered }) => mastered) && (
              <p>
                すべてのレベルを達成しました。{NEXT_TEASER} <small>Coming soon</small>
              </p>
            )}
          </>
        ) : rest ? (
          <p>{CHALLENGE_NAMES[rest]}でも勝つと、バッジが 2 つそろいます。</p>
        ) : (
          <p>バッジが 2 つそろいました。達人に挑めます。</p>
        )}
        <BadgeSlots worn={worn} />
      </div>
    </div>
  )
}
