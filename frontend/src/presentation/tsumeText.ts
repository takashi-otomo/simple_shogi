import { pendingReply, type TsumeSession } from '../application/tsumeSession'
import type { TsumeLevel, TsumeProblem } from '../domain/tsume/types'
import { formatSolvedTime } from './format'

/** 「1手詰 第1問」のような見出し。index は 0 から */
export function tsumeTitle({ solution }: TsumeProblem, index: number): string {
  return `${solution.length}手詰 第${index + 1}問`
}

export function tsumeGoal({ solution }: TsumeProblem): string {
  return `${solution.length}手で相手の玉を詰ませましょう。`
}

/** 難易度の段階の名前と、世の中の目安に合わせた時間と級・段（docs/tsume-difficulty.md） */
const LEVELS: Record<TsumeLevel, { name: string; guide: string }> = {
  1: { name: 'とても易しい', guide: '1分で解ければ 15級相当' },
  2: { name: '易しい', guide: '1分で解ければ 10級相当' },
  3: { name: '普通', guide: '2分で解ければ 5級相当' },
  4: { name: '難しい', guide: '1分で解ければ 2級相当' },
  5: { name: 'とても難しい', guide: '3分で解ければ 初段相当' }
}

export function tsumeLevelText(level: TsumeLevel): { stars: string; name: string; guide: string } {
  return { stars: '★'.repeat(level) + '☆'.repeat(5 - level), ...LEVELS[level] }
}

/** 最短の時間。まだ解いていなければ「記録なし」 */
export function tsumeBestText(bestMs: number | undefined): string {
  return bestMs === undefined ? '記録なし' : formatSolvedTime(bestMs)
}

/** 盤の上の状態の行（対局の手番の表示と同じ TurnIndicator に渡す）。improved は最短の記録になったか */
export function tsumeStatusText(
  session: TsumeSession,
  improved: boolean
): { state: 'idle' | 'turn' | 'finished' | 'check'; label: string; detail: string | null } {
  const { problem, status, play, startedAt, solvedMs } = session
  if (startedAt === null) {
    return { state: 'idle', label: '「始める」を押すと、問題が出ます', detail: null }
  }
  if (solvedMs !== null) {
    const detail = `${formatSolvedTime(solvedMs)}${improved ? ' 最短記録' : ''}`
    return { state: 'finished', label: '正解！ 相手の玉が詰みました。', detail }
  }
  const moves = problem.solution.length
  if (status === 'incorrect') {
    const label =
      moves === 1 ? 'まだ相手の玉は詰んでいません。' : `その手では、${moves}手で詰みません。`
    return { state: 'check', label, detail: null }
  }
  if (pendingReply(session)) return { state: 'turn', label: '相手が指しています', detail: null }
  const reply = play.game.kifu.at(-1)
  const label = reply
    ? `相手は${reply.notation}。続けて指してください`
    : '駒を選んで、行き先を押してください'
  return { state: 'turn', label, detail: null }
}
