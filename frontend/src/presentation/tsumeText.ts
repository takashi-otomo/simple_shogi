import type { KifuEntry } from '../domain/shogi/types'
import type { TsumeLevel, TsumeProblem, TsumeStatus } from '../domain/tsume/types'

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

/** 盤の上の状態の行（対局の手番の表示と同じ TurnIndicator に渡す） */
export function tsumeStatusText(
  { solution }: TsumeProblem,
  status: TsumeStatus,
  kifu: readonly KifuEntry[]
): { state: 'turn' | 'finished' | 'check'; label: string; detail: null } {
  if (status === 'correct') {
    return { state: 'finished', label: '正解！ 相手の玉が詰みました。', detail: null }
  }
  if (status === 'incorrect') {
    const label =
      solution.length === 1
        ? 'まだ相手の玉は詰んでいません。'
        : `その手では、${solution.length}手で詰みません。`
    return { state: 'check', label, detail: null }
  }
  const reply = kifu.at(-1)
  const label = reply
    ? `相手は${reply.notation}。続けて指してください`
    : '駒を選んで、行き先を押してください'
  return { state: 'turn', label, detail: null }
}
