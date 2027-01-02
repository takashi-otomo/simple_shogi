import type { CpuCharacter } from '../domain/cpu/character'
import { STORIES } from '../domain/cpu/story'
import type { AchievementId } from '../domain/record/types'
import { characterText, profileText } from '../presentation/cpuCharacters'
import { PROOF_TEXTS } from '../presentation/onlineText'
import { heardText, type Outcome } from '../presentation/beyondText'
import { CpuAvatar } from './CpuAvatar'
import { EarnedAchievements } from './EarnedAchievements'
import { EarnedBadge, MasterEarned, type EarnedBadgeProps } from './EarnedBadge'
import { StreakResult } from './StreakResult'
import './BeyondSection.css'

export interface GameResultExtraProps {
  earned: readonly AchievementId[]
  /** ストーリーで、今回の勝ちで開いた相手 */
  opened?: CpuCharacter | null
  /** ストーリーの全員に、はじめて勝ったか */
  completed?: boolean
  /** 縛りの勝ちで着いたバッジ */
  earnedBadge?: EarnedBadgeProps | null
  /** 今回の勝ちで現れた、レベル 20 の先の相手 */
  appeared?: CpuCharacter | null
  /** 最後の相手との対局の後の、連勝の数 */
  streak?: number | null
  /** 今回の勝ちで、新しい話を聞けた相手 */
  heardFrom?: CpuCharacter | null
  outcome?: Outcome
  /** 勝ちをサーバーで確かめている様子 */
  proof?: keyof typeof PROOF_TEXTS
  /** 負けが続き、勝った相手との練習をすすめるか */
  suggestsPractice?: boolean
}

/** 結果のダイアログに差し込む、新しい達成と次の相手 */
export function GameResultExtra({
  earned,
  opened,
  completed,
  earnedBadge,
  appeared,
  streak,
  heardFrom,
  outcome = 'win',
  proof,
  suggestsPractice
}: GameResultExtraProps) {
  return (
    <>
      <EarnedAchievements ids={earned} />
      {/* 後から文が替わるので、読み上げに知らせる */}
      {proof && (
        <p className="next-opponent" role="status">
          {outcome === 'win' ? PROOF_TEXTS[proof] : PROOF_TEXTS[proof]?.replaceAll('勝ち', '結果')}
        </p>
      )}
      {opened && <OpenedOpponent character={opened} />}
      {completed && (
        <p className="next-opponent next-opponent--completed">
          全員に勝ちました。早指しと駒落ちの縛りに挑めます
        </p>
      )}
      {typeof streak === 'number' && <StreakResult streak={streak} outcome={outcome} />}
      {earnedBadge && appeared && earnedBadge.levels ? (
        <div className="master-complete">
          <MasterEarned character={earnedBadge.character} levels={earnedBadge.levels} />
          <Appeared character={appeared} />
        </div>
      ) : (
        <>
          {earnedBadge && <EarnedBadge {...earnedBadge} />}
          {appeared && <Appeared character={appeared} />}
        </>
      )}
      {heardFrom && <p className="next-opponent">{heardText(characterText(heardFrom).name)}</p>}
      {suggestsPractice && (
        <p className="next-opponent">対 CPU 戦で、勝った相手や駒落ちの練習もできます。</p>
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

/** 現れた、レベル 20 の先の相手（デザイン 07j・M6f） */
function Appeared({ character }: { character: CpuCharacter }) {
  return (
    <div className="appeared" data-testid="appeared">
      <CpuAvatar character={character} kind="full" />
      <p>
        <strong>この先の相手が現れました</strong>
        <span>レベル {character.level} に挑めます。</span>
      </p>
    </div>
  )
}
