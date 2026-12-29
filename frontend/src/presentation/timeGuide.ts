import type { TimeControl } from '../domain/clock/types'
import { formatMainTime } from './format'

/** 選んだ持ち時間に合わせた「時間」の説明 */
export function timeGuide({ considerationCount = 0, counting, ...time }: TimeControl): string {
  return [
    baseTimeGuide(time),
    time.byoyomiSeconds > 0 && considerationCount > 0 && `考慮時間 1 分×${considerationCount} 回`,
    time.mainSeconds > 0 && counting === 'stopwatch' && '1 手ごとに 1 分未満は切り捨て'
  ]
    .filter(Boolean)
    .join('。')
}

function baseTimeGuide({ mainSeconds, byoyomiSeconds }: TimeControl): string {
  if (mainSeconds === 0 && byoyomiSeconds === 0) return '持ち時間はなく、使った時間を記録します'
  if (byoyomiSeconds === 0) {
    return `持ち時間 ${formatMainTime(mainSeconds)}。使い切ると負けです（切れ負け）`
  }
  if (mainSeconds === 0) {
    return `持ち時間なし。1 手 ${byoyomiSeconds} 秒以内に指します（秒読み）`
  }
  return `持ち時間 ${formatMainTime(mainSeconds)}、使い切ったら 1 手 ${byoyomiSeconds} 秒以内（秒読み）`
}
