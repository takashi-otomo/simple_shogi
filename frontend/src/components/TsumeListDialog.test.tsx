import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { TsumeBestTimes } from '../domain/tsume/bestTimes'
import { groupByMoves } from '../domain/tsume/problemFilter'
import { ONE_MOVE_PROBLEMS, THREE_MOVE_PROBLEMS } from '../domain/tsume/problems'
import type { TsumeLevel, TsumeProblem } from '../domain/tsume/types'
import { manyProblems } from '../test/tsumeProblems'
import { TsumeListDialog } from './TsumeListDialog'

/** 手で選んだ 10 問（1 手詰と 3 手詰の、それぞれ初めの 5 問） */
const TEN = [...ONE_MOVE_PROBLEMS.slice(0, 5), ...THREE_MOVE_PROBLEMS.slice(0, 5)]

function setup(
  problems: readonly TsumeProblem[],
  { current = 0, bestTimes = {} }: { current?: number; bestTimes?: TsumeBestTimes } = {}
) {
  const onOpen = vi.fn()
  function Host() {
    const [level, setLevel] = useState<TsumeLevel | null>(null)
    return (
      <TsumeListDialog
        groups={groupByMoves(problems)}
        current={problems[current]}
        level={level}
        onLevel={setLevel}
        bestTimes={bestTimes}
        onOpen={onOpen}
        onClose={() => {}}
      />
    )
  }
  render(<Host />)
  return { user: userEvent.setup(), onOpen }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const numbers = () => screen.getAllByRole('button', { name: /手詰 第\d+問/ })
const tabs = () =>
  within(screen.getByRole('group', { name: '手数' }))
    .getAllByRole('button')
    .map((el) => el.textContent)

describe('TsumeListDialog', () => {
  it('手数ごとに、解いた数と問題の数を出し、いまの問題の手数を開く', async () => {
    const { user } = setup(TEN, {
      current: 5,
      bestTimes: { 'one-move-01': { ms: 3000, hints: 0 } }
    })
    expect(tabs()).toEqual(['1手詰1/5', '3手詰0/5'])
    expect(button(/^3手詰 \d+問中0/)).toHaveAttribute('aria-pressed', 'true')
    expect(button('3手詰 第1問')).toHaveAttribute('aria-current', 'true')

    await user.click(button(/^1手詰 \d+問中1/))
    expect(numbers()).toHaveLength(5)
    expect(button(/^1手詰 第1問 正解済み/)).toBeInTheDocument()
  })

  it('解いた問題には最短の時間・目安・評価、まだの問題には目安だけを出す', () => {
    setup(manyProblems({ 1: 4 }), {
      bestTimes: {
        '1-1': { ms: 12_400, hints: 0 },
        '1-2': { ms: 48_200, hints: 1 },
        '1-3': { ms: 725_000, hints: 0 }
      }
    })
    expect(button('1手詰 第1問 正解済み 最短 0:12.4 目安1分 優秀 ヒントなし')).toHaveTextContent(
      '1◎0:12.4 / 1分'
    )
    expect(
      button('1手詰 第2問 正解済み 最短 0:48.2 目安1分 目安以内 ヒント 1/2')
    ).toHaveTextContent('2○ヒ10:48.2 / 1分')
    // 10 分以上は、マスに収まるように分だけを出す
    expect(
      button('1手詰 第3問 正解済み 最短 12:05.0 目安2分 目安超え ヒントなし')
    ).toHaveTextContent('3△12分 / 2分')
    expect(button('1手詰 第4問')).toHaveTextContent('4目安1分')
  })

  it('難易度で絞ると、どの手数に何問あるかが変わり、番号は元のまま', async () => {
    const { user, onOpen } = setup(TEN)
    await user.selectOptions(screen.getByRole('combobox', { name: '難易度' }), '★2 易しい')
    expect(tabs()).toEqual(['1手詰0/2', '3手詰0/1'])
    expect(numbers().map((el) => el.getAttribute('aria-label'))).toEqual([
      '1手詰 第4問',
      '1手詰 第5問'
    ])
    await user.click(button('1手詰 第5問'))
    expect(onOpen).toHaveBeenCalledWith(TEN[4])
  })

  it('開いていた手数に当てはまる問題がなくなれば、ある手数を開く', async () => {
    const { user } = setup(TEN)
    await user.selectOptions(screen.getByRole('combobox', { name: '難易度' }), '★4 難しい')
    expect(button(/^1手詰 \d+問中0/)).toBeDisabled()
    expect(button(/^3手詰 \d+問中0/)).toHaveAttribute('aria-pressed', 'true')
    expect(numbers().map((el) => el.getAttribute('aria-label'))).toEqual(['3手詰 第5問'])
  })

  it('選択肢には、問題がある難易度だけを出す', () => {
    setup(TEN)
    expect(screen.getAllByRole('option').map((el) => el.textContent)).toEqual([
      'すべて',
      '★1 とても易しい',
      '★2 易しい',
      '★3 普通',
      '★4 難しい'
    ])
  })

  it('1〜13 手詰で 100 問でも、1 度に 1 つの手数だけを出す', async () => {
    const { user } = setup(manyProblems({ 1: 20, 3: 30, 5: 20, 7: 15, 9: 8, 11: 4, 13: 3 }))
    expect(tabs()).toHaveLength(7)
    expect(numbers()).toHaveLength(20)
    await user.click(button(/^13手詰 \d+問中/))
    expect(numbers()).toHaveLength(3)
    expect(screen.queryByText(/ページ/)).toBeNull()
  })

  it('1 つの手数に 100 問あれば 40 問ずつに分け、いまの問題のページを開く', async () => {
    const { user } = setup(manyProblems({ 1: 100 }), { current: 44 })
    expect(screen.getByText('2 / 3 ページ')).toBeInTheDocument()
    expect(button('1手詰 第45問')).toHaveAttribute('aria-current', 'true')
    await user.click(button('次へ'))
    expect(numbers()).toHaveLength(20)
    expect(button('次へ')).toBeDisabled()

    // 絞り込むと、初めのページから出す
    await user.selectOptions(screen.getByRole('combobox', { name: '難易度' }), '★5 とても難しい')
    expect(numbers()).toHaveLength(20)
    expect(numbers()[0]).toHaveAccessibleName('1手詰 第5問')
  })

  it('300 問でも、どの手数も 2 ページまでに収まる', async () => {
    const { user } = setup(manyProblems({ 1: 60, 3: 80, 5: 60, 7: 40, 9: 30, 11: 20, 13: 10 }))
    await user.click(button(/^3手詰 \d+問中/))
    expect(screen.getByText('1 / 2 ページ')).toBeInTheDocument()
    await user.click(button(/^7手詰 \d+問中/))
    expect(screen.queryByText(/ページ/)).toBeNull()
  })
})
