import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { GameRecord } from '../domain/record/types'
import { HistoryPanel } from './HistoryPanel'

/** index が大きいほど古い対局（1 分ずつ前） */
function makeRecord(index: number, overrides: Partial<GameRecord> = {}): GameRecord {
  const startedAt = new Date(2026, 11, 10, 21, 48 - index)
  return {
    id: `game_${index}`,
    startedAt: startedAt.toISOString(),
    endedAt: new Date(startedAt.getTime() + 382_000).toISOString(),
    winner: 'sente',
    endReason: 'checkmate',
    totalMoves: 80,
    elapsedSeconds: 382,
    senteSeconds: 200,
    goteSeconds: 182,
    ...overrides
  }
}

function makeRecords(count: number): GameRecord[] {
  return Array.from({ length: count }, (_, i) => makeRecord(i))
}

/** 先手 7 勝・後手 5 勝、詰み 7・投了 5、平均手数 85.5、平均対局時間 1130 秒 */
function statsRecords(): GameRecord[] {
  return Array.from({ length: 12 }, (_, i) =>
    makeRecord(i, {
      winner: i < 7 ? 'sente' : 'gote',
      endReason: i < 7 ? 'checkmate' : 'resign',
      totalMoves: 80 + i,
      elapsedSeconds: 1020 + i * 20
    })
  )
}

function renderPanel(records: GameRecord[]) {
  const onRequestDelete = vi.fn()
  const onRequestClearAll = vi.fn()
  const element = (next: GameRecord[]) => (
    <HistoryPanel
      records={next}
      onRequestDelete={onRequestDelete}
      onRequestClearAll={onRequestClearAll}
    />
  )
  const view = render(element(records))
  return {
    onRequestDelete,
    onRequestClearAll,
    update: (next: GameRecord[]) => view.rerender(element(next))
  }
}

const deleteButtons = () => screen.queryAllByRole('button', { name: /の対局を削除$/ })
const prevButton = () => screen.getByRole('button', { name: '前へ' })
const nextButton = () => screen.getByRole('button', { name: '次へ' })

/** 統計 1 項目: ラベルと値が同じ親要素に入っている */
function expectStat(label: string, value: string) {
  const item = screen.getByText(label).parentElement as HTMLElement
  expect(within(item).getByText(value)).toBeInTheDocument()
}

const STAT_LABELS = [
  '先手の勝率',
  '後手の勝率',
  '引き分け',
  '詰み',
  '投了',
  '連続王手',
  '時間切れ',
  '平均手数',
  '平均対局時間'
]

describe('HistoryPanel: 記録なし', () => {
  it('空の文言を表示する', () => {
    renderPanel([])

    expect(screen.getByText('まだ対局の記録がありません')).toBeInTheDocument()
    expect(screen.getByText('対局が終わると、結果と統計がここに表示されます')).toBeInTheDocument()
  })

  it('見出し・統計・ボタン・ページ送りを出さない', () => {
    renderPanel([])

    expect(screen.queryByText(/これまでの/)).not.toBeInTheDocument()
    STAT_LABELS.forEach((label) => {
      expect(screen.queryByText(label)).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByText(/ページ/)).not.toBeInTheDocument()
  })
})

describe('HistoryPanel: 見出しと統計', () => {
  it('見出しに局数を表示する', () => {
    renderPanel(statsRecords())

    expect(screen.getByRole('heading', { name: 'これまでの12局' })).toBeInTheDocument()
  })

  it('統計 9 項目を順に表示する', () => {
    renderPanel(statsRecords())

    const labels = Array.from(document.querySelectorAll('.history-panel__stat-label'))
    expect(labels.map((el) => el.textContent)).toEqual(STAT_LABELS)
  })

  it('統計は「勝敗」「終局の理由」「平均」の見出し付きの 3 つのまとまりに分ける（リデザイン #100）', () => {
    renderPanel(statsRecords())

    const groups = screen.getAllByRole('group')
    expect(groups.map((group) => group.getAttribute('aria-labelledby') && group)).toHaveLength(3)
    expect(groups.map((group) => within(group).getByRole('heading').textContent)).toEqual([
      '勝敗',
      '終局の理由',
      '平均'
    ])
    expect(groups[0]).toHaveAccessibleName('勝敗')
    const labelsOf = (group: HTMLElement) =>
      Array.from(group.querySelectorAll('.history-panel__stat-label')).map((el) => el.textContent)
    expect(labelsOf(groups[0])).toEqual(['先手の勝率', '後手の勝率', '引き分け'])
    expect(labelsOf(groups[1])).toEqual(['詰み', '投了', '連続王手', '時間切れ'])
    expect(labelsOf(groups[2])).toEqual(['平均手数', '平均対局時間'])
  })

  it('引き分けと連続王手の局数を表示する', () => {
    renderPanel([
      makeRecord(0, { winner: null, endReason: 'repetition' }),
      makeRecord(1, { winner: null, endReason: 'repetition' }),
      makeRecord(2, { winner: 'gote', endReason: 'perpetualCheck' })
    ])

    expectStat('引き分け', '2局')
    expectStat('連続王手', '1局')
    expectStat('投了', '0局')
  })

  it('時間切れの局数を表示する', () => {
    renderPanel([
      makeRecord(0, { winner: 'gote', endReason: 'timeout' }),
      makeRecord(1, { winner: 'sente', endReason: 'timeout' }),
      makeRecord(2)
    ])

    expectStat('時間切れ', '2局')
  })

  it('統計の値を表示する', () => {
    renderPanel(statsRecords())

    expectStat('先手の勝率', '58%')
    expectStat('後手の勝率', '42%')
    expectStat('詰み', '7局')
    expectStat('平均手数', '86手')
    expectStat('平均対局時間', '19分')
    expectStat('投了', '5局')
  })

  it('「統計を隠す」で統計を隠し、「統計を表示」で戻す', async () => {
    const user = userEvent.setup()
    renderPanel(statsRecords())

    await user.click(screen.getByRole('button', { name: '統計を隠す' }))

    STAT_LABELS.forEach((label) => {
      expect(screen.queryByText(label)).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('button', { name: '統計を隠す' })).not.toBeInTheDocument()
    expect(deleteButtons()).toHaveLength(10)

    await user.click(screen.getByRole('button', { name: '統計を表示' }))

    expectStat('先手の勝率', '58%')
    expect(screen.getByRole('button', { name: '統計を隠す' })).toBeInTheDocument()
  })
})

describe('HistoryPanel: 一覧と削除', () => {
  const sente = makeRecord(0, { totalMoves: 113, elapsedSeconds: 2385 })
  const gote = makeRecord(1, {
    startedAt: new Date(2026, 0, 5, 9, 7).toISOString(),
    winner: 'gote',
    endReason: 'resign',
    totalMoves: 42,
    elapsedSeconds: 382
  })

  function rowOf(deleteLabel: string) {
    return screen.getByRole('button', { name: deleteLabel }).closest('li') as HTMLElement
  }

  it('行に結果・日時・手数・時間を表示する', () => {
    renderPanel([sente, gote])

    const first = within(rowOf('12月10日 21:48 の対局を削除'))
    expect(first.getByText('先手の勝ち（詰み）')).toBeInTheDocument()
    expect(first.getByText('12月10日 21:48')).toBeInTheDocument()
    expect(first.getByText('113手')).toBeInTheDocument()
    expect(first.getByText('39分45秒')).toBeInTheDocument()

    const second = within(rowOf('1月5日 09:07 の対局を削除'))
    expect(second.getByText('後手の勝ち（投了）')).toBeInTheDocument()
    expect(second.getByText('1月5日 09:07')).toBeInTheDocument()
    expect(second.getByText('42手')).toBeInTheDocument()
    expect(second.getByText('6分22秒')).toBeInTheDocument()
  })

  it('引き分けと連続王手の千日手の行を表示し、引き分けは中立の印にする', () => {
    renderPanel([
      makeRecord(0, { winner: null, endReason: 'repetition' }),
      makeRecord(1, { winner: 'gote', endReason: 'perpetualCheck' })
    ])

    const draw = rowOf('12月10日 21:48 の対局を削除')
    expect(within(draw).getByText('引き分け（千日手）')).toBeInTheDocument()
    expect(draw.querySelector('.history-panel__mark')).toHaveAttribute('data-winner', 'draw')

    const lost = rowOf('12月10日 21:47 の対局を削除')
    expect(within(lost).getByText('後手の勝ち（連続王手の千日手）')).toBeInTheDocument()
    expect(lost.querySelector('.history-panel__mark')).toHaveAttribute('data-winner', 'gote')
  })

  it('削除の操作は「×」ではなく「削除」の文字で示す（リデザイン #100）', () => {
    renderPanel([makeRecord(0)])

    const button = screen.getByRole('button', { name: /の対局を削除$/ })
    expect(button).toHaveTextContent(/^削除$/)
  })

  it('結果の文が欄に収まらず切れても読めるよう、全文を title に持つ', () => {
    renderPanel([makeRecord(0, { winner: 'gote', endReason: 'perpetualCheck' })])

    const result = document.querySelector('.history-panel__result') as HTMLElement
    expect(result.title).toBe(result.textContent)
  })

  it('records の順に並べる', () => {
    renderPanel([sente, gote])

    const buttons = deleteButtons()
    expect(buttons).toHaveLength(2)
    expect(buttons[0]).toHaveAccessibleName('12月10日 21:48 の対局を削除')
    expect(buttons[1]).toHaveAccessibleName('1月5日 09:07 の対局を削除')
  })

  it('削除ボタンで onRequestDelete(その record) を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onRequestDelete, onRequestClearAll } = renderPanel([sente, gote])

    await user.click(screen.getByRole('button', { name: '1月5日 09:07 の対局を削除' }))

    expect(onRequestDelete).toHaveBeenCalledTimes(1)
    expect(onRequestDelete).toHaveBeenCalledWith(gote)
    expect(onRequestClearAll).not.toHaveBeenCalled()
  })

  it('「履歴をすべて削除」で onRequestClearAll を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onRequestDelete, onRequestClearAll } = renderPanel([sente, gote])

    await user.click(screen.getByRole('button', { name: '履歴をすべて削除' }))

    expect(onRequestClearAll).toHaveBeenCalledTimes(1)
    expect(onRequestDelete).not.toHaveBeenCalled()
  })
})

describe('HistoryPanel: ページ送り', () => {
  it.each([1, 10])('%i 件ならページ送りを出さない', (count) => {
    renderPanel(makeRecords(count))

    expect(deleteButtons()).toHaveLength(count)
    expect(screen.queryByRole('button', { name: '前へ' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '次へ' })).not.toBeInTheDocument()
    expect(screen.queryByText(/ページ/)).not.toBeInTheDocument()
  })

  it('12 件なら 1 ページ目に 10 件を表示し、「前へ」は disabled', () => {
    renderPanel(makeRecords(12))

    expect(deleteButtons()).toHaveLength(10)
    expect(screen.getByText('1 / 2 ページ')).toBeInTheDocument()
    expect(prevButton()).toBeDisabled()
    expect(nextButton()).toBeEnabled()
  })

  it('「次へ」「前へ」でページを移動し、端では disabled', async () => {
    const user = userEvent.setup()
    renderPanel(makeRecords(12))

    await user.click(nextButton())

    expect(screen.getByText('2 / 2 ページ')).toBeInTheDocument()
    expect(deleteButtons()).toHaveLength(2)
    expect(deleteButtons()[0]).toHaveAccessibleName('12月10日 21:38 の対局を削除')
    expect(nextButton()).toBeDisabled()
    expect(prevButton()).toBeEnabled()

    await user.click(prevButton())

    expect(screen.getByText('1 / 2 ページ')).toBeInTheDocument()
    expect(deleteButtons()).toHaveLength(10)
    expect(deleteButtons()[0]).toHaveAccessibleName('12月10日 21:48 の対局を削除')
  })

  it('records が減ってページが範囲外になったら最終ページに丸める', async () => {
    const user = userEvent.setup()
    const records = makeRecords(21)
    const { update } = renderPanel(records)
    await user.click(nextButton())
    await user.click(nextButton())
    expect(screen.getByText('3 / 3 ページ')).toBeInTheDocument()

    update(records.slice(0, 20))

    expect(screen.getByText('2 / 2 ページ')).toBeInTheDocument()
    expect(deleteButtons()).toHaveLength(10)
    expect(nextButton()).toBeDisabled()

    // 丸めた後の「前へ」は 1 回で 1 ページ目に戻る
    await user.click(prevButton())
    expect(screen.getByText('1 / 2 ページ')).toBeInTheDocument()
  })

  it('records が 1 ページ分まで減ったらページ送りを消して全件を表示する', async () => {
    const user = userEvent.setup()
    const records = makeRecords(11)
    const { update } = renderPanel(records)
    await user.click(nextButton())

    update(records.slice(0, 10))

    expect(deleteButtons()).toHaveLength(10)
    expect(screen.queryByRole('button', { name: '前へ' })).not.toBeInTheDocument()
    expect(screen.queryByText(/ページ/)).not.toBeInTheDocument()
  })
})

describe('HistoryPanel: 小さいボタン', () => {
  it('「統計を隠す」は Button の quiet・sm で表示する', () => {
    renderPanel(statsRecords())
    const toggle = screen.getByRole('button', { name: '統計を隠す' })
    expect(toggle).toHaveAttribute('data-kind', 'quiet')
    expect(toggle).toHaveAttribute('data-size', 'sm')
  })

  it('「履歴をすべて削除」は Button の danger-quiet・sm で表示する', () => {
    renderPanel(statsRecords())
    const clear = screen.getByRole('button', { name: '履歴をすべて削除' })
    expect(clear).toHaveAttribute('data-kind', 'danger-quiet')
    expect(clear).toHaveAttribute('data-size', 'sm')
  })

  describe('再生ボタン', () => {
    const withMoves = makeRecord(0, { moves: ['7776', '3334'] })
    const withoutMoves = makeRecord(1)

    it('moves のある行だけに出て、押すとその記録が渡される', async () => {
      const onReplay = vi.fn()
      render(
        <HistoryPanel
          records={[withMoves, withoutMoves]}
          onRequestDelete={vi.fn()}
          onRequestClearAll={vi.fn()}
          onReplay={onReplay}
        />
      )
      const buttons = screen.getAllByRole('button', { name: /の対局を再生$/ })
      expect(buttons).toHaveLength(1)
      expect(deleteButtons()).toHaveLength(2)
      await userEvent.click(buttons[0])
      expect(onReplay).toHaveBeenCalledWith(withMoves)
    })

    it('onReplay が無ければ出ない', () => {
      renderPanel([withMoves])
      expect(screen.queryByRole('button', { name: /の対局を再生$/ })).toBeNull()
    })
  })
})

describe('記録がないときの、最初の 1 局への入口', () => {
  const button = () => screen.queryByRole('button', { name: '最初の1局を指す' })
  const panel = (records: GameRecord[], onStartFirst?: () => void) => (
    <HistoryPanel
      records={records}
      onRequestDelete={vi.fn()}
      onRequestClearAll={vi.fn()}
      onStartFirst={onStartFirst}
    />
  )

  it('押すと、対局を始める流れに進む', async () => {
    const onStartFirst = vi.fn()
    render(panel([], onStartFirst))
    await userEvent.click(button()!)
    expect(onStartFirst).toHaveBeenCalledOnce()
  })

  it('対局中（始める流れを渡さないとき）と、記録があるときは出さない', () => {
    const { rerender } = render(panel([]))
    expect(button()).not.toBeInTheDocument()
    rerender(panel(makeRecords(1), vi.fn()))
    expect(button()).not.toBeInTheDocument()
  })
})
