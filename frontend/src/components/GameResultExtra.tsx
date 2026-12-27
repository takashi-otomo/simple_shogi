import type { CpuCharacter } from '../domain/cpu/character'
import { STORIES } from '../domain/cpu/story'
import type { NextOpponent } from '../domain/record/nextOpponent'
import type { AchievementId } from '../domain/record/types'
import { nextOpponentText } from '../presentation/achievementText'
import { characterText, profileText } from '../presentation/cpuCharacters'
import { CpuAvatar } from './CpuAvatar'
import { EarnedAchievements } from './EarnedAchievements'

export interface GameResultExtraProps {
  earned: readonly AchievementId[]
  /** 自由対戦のあとの、次の相手のすすめ */
  suggestion?: NextOpponent | null
  /** ストーリーで、今回の勝ちで開いた相手 */
  opened?: CpuCharacter | null
  /** ストーリーの全員に、はじめて勝ったか */
  completed?: boolean
  /** ストーリーで負けが続き、自由対戦の練習をすすめるか */
  suggestsPractice?: boolean
}

/** 結果のダイアログに差し込む、新しい達成と次の相手 */
export function GameResultExtra({
  earned,
  suggestion,
  opened,
  completed,
  suggestsPractice
}: GameResultExtraProps) {
  return (
    <>
      <EarnedAchievements ids={earned} />
      {suggestion && <p className="next-opponent">{nextOpponentText(suggestion)}</p>}
      {opened && <OpenedOpponent character={opened} />}
      {completed && <p className="next-opponent next-opponent--completed">全員に勝ちました</p>}
      {suggestsPractice && (
        <p className="next-opponent">自由対戦で、低い強さや駒落ちの練習もできます。</p>
      )}
    </>
  )
}

/** 開いた相手のカード（デザイン 07d・M6b） */
function OpenedOpponent({ character }: { character: CpuCharacter }) {
  const order = STORIES[character.story].members.indexOf(character) + 1
  return (
    <div className="opened-opponent" data-testid="opened-opponent">
      <CpuAvatar character={character} kind="full" />
      <p>
        <small>次の相手が開きました（{order} 人目）</small>
        <strong>{characterText(character).name}</strong>
        <small>{profileText(character)}</small>
      </p>
    </div>
  )
}
