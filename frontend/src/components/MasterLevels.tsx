import type { StoryLevel } from '../domain/record/storyProgress'
import './MasterLevels.css'

/** 達人を達成したレベル。同じレベルの、だれか 1 人に勝てば達成 */
export function MasterLevels({
  levels,
  hasHint = true
}: {
  levels: readonly StoryLevel[]
  hasHint?: boolean
}) {
  const rest = levels.filter(({ mastered }) => !mastered).map(({ level }) => level)
  return (
    <div className="master-levels">
      <p>
        達人を達成したレベル {levels.length - rest.length} / {levels.length}
        {hasHint && <small>同じレベルのだれか 1 人に勝つと達成</small>}
      </p>
      <div
        role="img"
        aria-label={rest.length > 0 ? `残りはレベル ${rest.join('・')}` : 'すべてのレベルを達成'}
      >
        {levels.map(({ level, mastered }) => (
          <span key={level} className={mastered ? 'master-levels__done' : undefined}>
            {level}
          </span>
        ))}
      </div>
    </div>
  )
}
