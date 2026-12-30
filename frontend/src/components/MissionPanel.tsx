import type { Challenge } from '../domain/cpu/challenge'
import type { CpuLevel } from '../domain/cpu/levels'
import type { StoryLevel } from '../domain/record/storyProgress'
import { CHALLENGE_NAMES, missionOf, NEXT_TEASER } from '../presentation/challengeText'
import { LockIcon } from './LockIcon'
import { MasterLevels } from './MasterLevels'
import './MissionPanel.css'

export interface MissionPanelProps {
  challenge: Challenge | null
  /** 相手のレベル。「おまかせ」では、まだ決まっていないので null */
  level: CpuLevel | null
  /** 縛りに挑めるか */
  open: boolean
  /** 達人に挑める相手がいるか */
  masterOpen: boolean
  /** 達人を達成したレベル */
  levels: readonly StoryLevel[]
  /** 選んだ縛りのバッジが着いた人数と、全員の人数 */
  count: number
  total: number
}

/** ストーリーの勝つ条件（デザイン 02r・02zl・M3i） */
export function MissionPanel({
  challenge,
  level,
  open,
  masterOpen,
  levels,
  count,
  total
}: MissionPanelProps) {
  // 平手と早指しの条件は、レベルで変わらない
  const { title, lines } = missionOf(challenge, level ?? 1)
  return (
    <section className="mission" aria-label="ミッション">
      <h3>ミッション</h3>
      <div className="mission__terms">
        <strong>{title}</strong>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {!open && (
        <p className="mission__locked">
          <LockIcon />
          全員に勝つと、早指しと駒落ちの縛りが開きます
        </p>
      )}
      {open && !masterOpen && (
        <p className="mission__locked">
          <LockIcon />1 人に早指しと駒落ちのバッジがそろうと、達人が開きます
        </p>
      )}
      {challenge === 'master' && (
        <>
          <MasterLevels levels={levels} />
          <p className="mission__teaser">
            {NEXT_TEASER}
            <small>Coming soon</small>
          </p>
        </>
      )}
      {challenge && challenge !== 'master' && (
        <p className="mission__count">
          {CHALLENGE_NAMES[challenge]}のバッジ {count} / {total} 人
        </p>
      )}
    </section>
  )
}
