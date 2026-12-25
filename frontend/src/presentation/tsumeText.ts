import {
  countHints,
  currentHint,
  pendingReply,
  shownRefutation,
  totalHints,
  type TsumeHint,
  type TsumeRefutation,
  type TsumeSession
} from '../application/tsumeSession'
import { handPieceChar, kifuPieceName } from '../domain/shogi/pieces'
import { pieceAt } from '../domain/shogi/board'
import { squareName } from '../domain/shogi/square'
import type { TsumeSolve } from '../domain/tsume/bestTimes'
import { rateSolvedTime, TARGET_MS, type TsumeRating } from '../domain/tsume/timeRating'
import type { TsumeLevel, TsumeProblem } from '../domain/tsume/types'
import { formatMinutes, formatSolvedTime } from './format'

/** 「1手詰 第1問」のような見出し。index は 0 から */
export function tsumeTitle({ solution }: TsumeProblem, index: number): string {
  return `${solution.length}手詰 第${index + 1}問`
}

export function tsumeGoal({ solution }: TsumeProblem): string {
  return `${solution.length}手で相手の玉を詰ませましょう。`
}

/** 難易度の段階の名前と、目安の時間で解けたときの級・段（docs/tsume-difficulty.md） */
const LEVELS: Record<TsumeLevel, { name: string; rank: string }> = {
  1: { name: 'とても易しい', rank: '15級' },
  2: { name: '易しい', rank: '10級' },
  3: { name: '普通', rank: '5級' },
  4: { name: '難しい', rank: '2級' },
  5: { name: 'とても難しい', rank: '初段' }
}

export function tsumeLevelText(level: TsumeLevel): { stars: string; name: string; guide: string } {
  const { name, rank } = LEVELS[level]
  return {
    stars: '★'.repeat(level) + '☆'.repeat(5 - level),
    name,
    guide: `${tsumeTargetText(level)}で解ければ ${rank}相当`
  }
}

/** 目安の時間（例: 1分） */
export function tsumeTargetText(level: TsumeLevel): string {
  return formatMinutes(TARGET_MS[level] / 1000)
}

const RATINGS: Record<TsumeRating, { mark: string; name: string }> = {
  excellent: { mark: '◎', name: '優秀' },
  within: { mark: '○', name: '目安以内' },
  over: { mark: '△', name: '目安超え' }
}

/** 解いた時間の評価の記号と名前 */
export function tsumeRatingText(level: TsumeLevel, ms: number): { mark: string; name: string } {
  return RATINGS[rateSolvedTime(level, ms)]
}

/** 使ったヒントの数（例: ヒント 1/4） */
export function tsumeHintCount(problem: TsumeProblem, hints: number): string {
  return `ヒント ${hints}/${totalHints(problem)}`
}

/** 解いたときのヒントの数。使わなければ「ヒントなし」 */
export function tsumeSolvedHints(problem: TsumeProblem, hints: number): string {
  return hints === 0 ? 'ヒントなし' : tsumeHintCount(problem, hints)
}

/** ヒントの文（例: ヒント：持ち駒の金を使います、ヒント：次の手は▲２二金打） */
function hintText({ play }: TsumeSession, { stage, command, notation }: TsumeHint): string {
  if (stage === 2) return `ヒント：次の手は${notation}`
  if (command.kind === 'drop')
    return `ヒント：持ち駒の${handPieceChar(command.pieceType)}を使います`
  const piece = pieceAt(play.game.position.board, command.from)!
  return `ヒント：${squareName(command.from)}の${kifuPieceName(piece)}を動かします`
}

/** 解いた時間・目安・評価・ヒント（例: 0:12.4 / 目安1分 ◎ 優秀・ヒントなし） */
function solvedText(problem: TsumeProblem, { ms, hints }: TsumeSolve): string {
  const { level } = problem
  const { mark, name } = tsumeRatingText(level, ms)
  return `${formatSolvedTime(ms)} / 目安${tsumeTargetText(level)} ${mark} ${name}・${tsumeSolvedHints(problem, hints)}`
}

/** 一覧のマスに出す時間。10 分以上は、マスに収まるように分だけにする（例: 0:12.4、12分） */
export function tsumeListTime(ms: number): string {
  return ms < 600_000 ? formatSolvedTime(ms) : `${Math.floor(ms / 60_000)}分`
}

/** 最短の時間と、目安・評価・ヒント。まだ解いていなければ「記録なし」 */
export function tsumeBestText(problem: TsumeProblem, best: TsumeSolve | undefined): string {
  return best === undefined ? '記録なし' : solvedText(problem, best)
}

const REFUTED: Record<TsumeRefutation['kind'], string> = {
  capture: '取られて',
  escape: '逃げられて',
  block: '合駒されて'
}

/** 詰まなかったわけ（例: △１二玉と逃げられて、詰みません。） */
function incorrectText(session: TsumeSession): string {
  const refutation = shownRefutation(session)
  if (refutation) return `${refutation.notation}と${REFUTED[refutation.kind]}、詰みません。`
  if (session.play.game.inCheck) return 'まだ相手の玉は詰んでいません。'
  return '王手になっていません。王手を続けて詰ませましょう。'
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
    const detail = `${solvedText(problem, { ms: solvedMs, hints: countHints(session) })}${improved ? '・最短記録' : ''}`
    return { state: 'finished', label: '正解！ 相手の玉が詰みました。', detail }
  }
  if (pendingReply(session)) return { state: 'turn', label: '相手が指しています', detail: null }
  if (status === 'incorrect') return { state: 'check', label: incorrectText(session), detail: null }
  const hint = currentHint(session)
  if (hint) return { state: 'turn', label: hintText(session, hint), detail: null }
  const reply = play.game.kifu.at(-1)
  const label = reply
    ? `相手は${reply.notation}。続けて指してください`
    : '駒を選んで、行き先を押してください'
  return { state: 'turn', label, detail: null }
}
