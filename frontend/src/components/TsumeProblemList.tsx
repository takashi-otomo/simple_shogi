import { useId, type Ref } from 'react'
import { filterProblems, type TsumeProblemFilter } from '../domain/tsume/problemFilter'
import type { TsumeLevel, TsumeProblem } from '../domain/tsume/types'
import { tsumeLevelText } from '../presentation/tsumeText'
import './TsumeProblemList.css'

export interface TsumeProblemListProps {
  /** 手数ごとに分けた問題 */
  groups: readonly (readonly TsumeProblem[])[]
  current: TsumeProblem
  filter: TsumeProblemFilter
  onFilter: (filter: TsumeProblemFilter) => void
  titleOf: (problem: TsumeProblem) => string
  isSolved: (problem: TsumeProblem) => boolean
  onOpen: (problem: TsumeProblem) => void
  /** いまの問題の番号ボタン。絞り込みで一覧にないときは null */
  currentRef: Ref<HTMLButtonElement>
}

/** 問題を選ぶ欄。手数と難易度で絞り込める（デザイン 24・24i） */
export function TsumeProblemList({
  groups,
  current,
  filter,
  onFilter,
  titleOf,
  isSolved,
  onOpen,
  currentRef
}: TsumeProblemListProps) {
  const id = useId()
  // 選択肢には、問題がある手数と難易度だけを出す
  const problems = groups.flat()
  const moves = [...new Set(problems.map(({ solution }) => solution.length))]
  const levels = [...new Set(problems.map(({ level }) => level))].sort()
  const shown = groups
    .map((group) => ({ group, items: filterProblems(group, filter) }))
    .filter(({ items }) => items.length > 0)

  return (
    <>
      <h3 className="tsume-list__title">問題を選ぶ</h3>
      <div className="tsume-list__filters">
        <label htmlFor={`${id}-moves`}>
          <span>手数</span>
          <select
            id={`${id}-moves`}
            value={filter.moves ?? ''}
            onChange={(e) => onFilter({ ...filter, moves: Number(e.target.value) || null })}
          >
            <option value="">すべて</option>
            {moves.map((n) => (
              <option key={n} value={n}>
                {n}手詰
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${id}-level`}>
          <span>難易度</span>
          <select
            id={`${id}-level`}
            value={filter.level ?? ''}
            onChange={(e) =>
              onFilter({ ...filter, level: (Number(e.target.value) || null) as TsumeLevel | null })
            }
          >
            <option value="">すべて</option>
            {levels.map((level) => (
              <option key={level} value={level}>
                ★{level} {tsumeLevelText(level).name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="tsume-list__groups">
        {shown.length === 0 && <p>当てはまる問題はありません。</p>}
        {shown.map(({ group, items }) => (
          <section key={group[0].id}>
            <h4 className="tsume-list__group">{group[0].solution.length}手詰</h4>
            <ul className="tsume-list__problems">
              {items.map((problem) => (
                <li key={problem.id}>
                  <button
                    ref={problem === current ? currentRef : undefined}
                    type="button"
                    className="tsume-list__number"
                    aria-label={`${titleOf(problem)}${isSolved(problem) ? ' 正解済み' : ''}`}
                    aria-current={problem === current ? 'true' : undefined}
                    onClick={() => onOpen(problem)}
                  >
                    {/* 絞り込んでも、元の番号のまま */}
                    {group.indexOf(problem) + 1}
                    {isSolved(problem) && <span className="tsume-list__check">✓</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
