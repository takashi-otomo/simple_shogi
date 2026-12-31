import type { Outcome } from '../presentation/beyondText'
import { streakResultText } from '../presentation/beyondText'
import { WINS_NEEDED } from '../domain/record/beyond'
import { StreakMarks } from './StreakMarks'

/** 最後の相手との対局の後の、連勝の様子 */
export function StreakResult({ streak, outcome }: { streak: number; outcome: Outcome }) {
  const [title, detail] = streakResultText(streak, outcome)
  const crowned = outcome === 'win' && streak >= WINS_NEEDED
  return (
    <div
      className={`streak streak--result${crowned ? ' streak--crowned' : ''}`}
      data-testid="streak-result"
    >
      {crowned && <Crown />}
      <StreakMarks streak={streak} />
      <p>
        <strong>{title}</strong>
        <span>{detail}</span>
      </p>
    </div>
  )
}

/** 形の元は design/badges/meijin.svg */
function Crown() {
  return (
    <svg className="streak__crown" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="#27406b" stroke="#fff" strokeWidth="2" />
      <g stroke="#f2d27a" strokeLinejoin="round" strokeLinecap="round">
        <path
          d="M9.5 33L8 15.5L17 23L24 11L31 23L40 15.5L38.5 33Z"
          fill="#f2d27a"
          strokeWidth="2"
        />
        <path d="M11 38H37" strokeWidth="4" />
      </g>
    </svg>
  )
}
