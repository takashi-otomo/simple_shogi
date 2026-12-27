import { useId, useState } from 'react'
import type { TsumeBestTimes, TsumeSolve } from '../domain/tsume/bestTimes'
import { filterProblems, type TsumeGroup } from '../domain/tsume/problemFilter'
import type { TsumeLevel, TsumeProblem } from '../domain/tsume/types'
import { formatSolvedTime } from '../presentation/format'
import { paginate } from '../presentation/paginate'
import {
  tsumeLevelText,
  tsumeListTime,
  tsumeRatingText,
  tsumeSolvedHints,
  tsumeTargetText,
  tsumeTitle
} from '../presentation/tsumeText'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './TsumeListDialog.css'

/** 1 ページの問題数。8 列 × 5 行で、1280×720 の画面に収まる */
const PAGE_SIZE = 40

export interface TsumeListDialogProps {
  groups: readonly TsumeGroup[]
  current: TsumeProblem
  /** 出題する難易度。null は「すべて」 */
  level: TsumeLevel | null
  onLevel: (level: TsumeLevel | null) => void
  bestTimes: TsumeBestTimes
  onOpen: (problem: TsumeProblem) => void
  onClose: () => void
}

/**
 * 問題の一覧（デザイン 24i〜24k）。1 度に 1 つの手数だけを出し、多ければページに分ける。
 * 難易度で絞ると、手数ごとの問題の数も変わる
 */
export function TsumeListDialog({
  groups,
  current,
  level,
  onLevel,
  bestTimes,
  onOpen,
  onClose
}: TsumeListDialogProps) {
  const levelId = useId()
  const tabs = groups.map(({ moves, problems }) => ({
    moves,
    problems,
    items: filterProblems(problems, { moves: null, level })
  }))
  const levels = [...new Set(groups.flatMap(({ problems }) => problems.map((p) => p.level)))].sort()

  const [moves, setMoves] = useState(current.solution.length)
  // 絞り込んで問題がなくなった手数の代わりに、問題がある手数を出す
  const tab =
    tabs.find((item) => item.moves === moves && item.items.length > 0) ??
    tabs.find(({ items }) => items.length > 0) ??
    tabs[0]
  // 初めは、いまの問題があるページを出す
  const [requestedPage, setRequestedPage] = useState(
    () => Math.floor(Math.max(0, tab.items.indexOf(current)) / PAGE_SIZE) + 1
  )
  const { items, page, totalPages } = paginate(tab.items, requestedPage, PAGE_SIZE)

  return (
    <Dialog
      open
      title="問題を選ぶ"
      className="tsume-list"
      onClose={onClose}
      actions={<Button onClick={onClose}>閉じる</Button>}
    >
      {/* スマホでは、ここだけを動かす */}
      <div className="tsume-list__body">
        <div className="tsume-list__head">
          <label htmlFor={levelId}>
            難易度
            <select
              id={levelId}
              value={level ?? ''}
              onChange={(e) => {
                onLevel((Number(e.target.value) || null) as TsumeLevel | null)
                setRequestedPage(1)
              }}
            >
              <option value="">すべて</option>
              {levels.map((item) => (
                <option key={item} value={item}>
                  ★{item} {tsumeLevelText(item).name}
                </option>
              ))}
            </select>
          </label>
          <p className="tsume-list__legend">
            <span>◎ 目安の半分以内</span>
            <span>○ 目安以内</span>
            <span>△ 目安超え</span>
            <span>ヒ ヒントの数</span>
          </p>
        </div>
        <div className="tsume-list__tabs" role="group" aria-label="手数">
          {tabs.map((item) => {
            const solved = item.items.filter(({ id }) => bestTimes[id] !== undefined).length
            return (
              <button
                key={item.moves}
                type="button"
                className="tsume-list__tab"
                aria-label={`${item.moves}手詰 ${item.items.length}問中${solved}問正解`}
                aria-pressed={item === tab}
                disabled={item.items.length === 0}
                onClick={() => {
                  setMoves(item.moves)
                  setRequestedPage(1)
                }}
              >
                {item.moves}手詰
                <span>
                  {solved}/{item.items.length}
                </span>
              </button>
            )
          })}
        </div>
        <ul className="tsume-list__problems">
          {items.map((problem) => (
            <li key={problem.id}>
              <ProblemButton
                problem={problem}
                // 絞り込んでも、元の番号のまま
                index={tab.problems.indexOf(problem)}
                best={bestTimes[problem.id]}
                isCurrent={problem === current}
                onOpen={onOpen}
              />
            </li>
          ))}
        </ul>
        {totalPages > 1 && (
          <div className="tsume-list__pager">
            <Button disabled={page === 1} onClick={() => setRequestedPage(page - 1)}>
              前へ
            </Button>
            <span>
              {page} / {totalPages} ページ
            </span>
            <Button disabled={page === totalPages} onClick={() => setRequestedPage(page + 1)}>
              次へ
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  )
}

interface ProblemButtonProps {
  problem: TsumeProblem
  index: number
  /** 最短の記録。まだ解いていなければ undefined */
  best: TsumeSolve | undefined
  isCurrent: boolean
  onOpen: (problem: TsumeProblem) => void
}

function ProblemButton({ problem, index, best, isCurrent, onOpen }: ProblemButtonProps) {
  const title = tsumeTitle(problem, index)
  const target = tsumeTargetText(problem.level)
  const rating = best && tsumeRatingText(problem.level, best.ms)
  return (
    <button
      type="button"
      className="tsume-list__number"
      aria-label={
        best && rating
          ? `${title} 正解済み 最短 ${formatSolvedTime(best.ms)} 目安${target} ${rating.name} ${tsumeSolvedHints(problem, best.hints)}`
          : title
      }
      aria-current={isCurrent ? 'true' : undefined}
      onClick={() => onOpen(problem)}
    >
      <span className="tsume-list__index">
        {index + 1}
        {rating && (
          <span className="tsume-list__mark" data-mark={rating.mark}>
            {rating.mark}
          </span>
        )}
        {best && best.hints > 0 && <span className="tsume-list__hints">ヒ{best.hints}</span>}
      </span>
      <span className="tsume-list__time">
        {best ? `${tsumeListTime(best.ms)} / ${target}` : `目安${target}`}
      </span>
    </button>
  )
}
