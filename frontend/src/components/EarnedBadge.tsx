import type { Challenge } from '../domain/cpu/challenge'
import type { CpuCharacter } from '../domain/cpu/character'
import { CHALLENGES } from '../domain/cpu/challenge'
import { CHALLENGE_NAMES } from '../presentation/challengeText'
import { characterText } from '../presentation/cpuCharacters'
import { BadgeSlots, ChallengeBadge } from './ChallengeBadge'
import './EarnedBadge.css'

export interface EarnedBadgeProps {
  character: CpuCharacter
  /** 今回着いたバッジ */
  challenge: Challenge
  /** 今回の分も入れた、その人物のバッジ */
  worn: readonly Challenge[]
}

/** 縛りに勝って着いたバッジと、この先の予告（デザイン 07h・M6d） */
export function EarnedBadge({ character, challenge, worn }: EarnedBadgeProps) {
  const rest = CHALLENGES.find((other) => !worn.includes(other))
  return (
    <div className="earned-badge" data-testid="earned-badge">
      <ChallengeBadge challenge={challenge} />
      <div>
        <strong>
          {characterText(character).name}に、{CHALLENGE_NAMES[challenge]}のバッジが着きました
        </strong>
        {rest ? (
          <p>{CHALLENGE_NAMES[rest]}でも勝つと、バッジが 2 つそろいます。</p>
        ) : (
          <>
            <p>バッジが 2 つそろいました。この先に、まだ何かがあるようです。</p>
            <small>Coming soon</small>
          </>
        )}
        <BadgeSlots worn={worn} />
      </div>
    </div>
  )
}
