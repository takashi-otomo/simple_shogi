import { WINS_NEEDED } from '../domain/record/beyond'
import './StreakMarks.css'

/** 最後の相手に続けて勝った数の印（デザイン 02zr・07k〜07m） */
export function StreakMarks({ streak }: { streak: number }) {
  return (
    <span className="streak-marks" role="img" aria-label={`${WINS_NEEDED} 勝のうち ${streak} 勝`}>
      {Array.from({ length: WINS_NEEDED }, (_, index) => (
        <span key={index} className={index < streak ? 'streak-marks__won' : undefined}>
          {index + 1}
        </span>
      ))}
    </span>
  )
}
