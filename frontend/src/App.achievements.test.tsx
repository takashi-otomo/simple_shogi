import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { CpuPlayer } from './application/ports/cpuPlayer'
import type { CpuMode } from './domain/settings/types'
import { createLocalStorageGameRecordRepository } from './infrastructure/storage/localStorageGameRecordRepository'
import { cpuRecord } from './test/records'
import { renderApp } from './test/renderApp'

/** 指し手を返さない CPU */
const idleCpu: CpuPlayer = { choose: () => new Promise(() => {}) }

describe('達成の一覧', () => {
  afterEach(() => localStorage.clear())

  it('履歴が空でも開けて、達成した数と全種類を出す', async () => {
    renderApp({ services: { cpu: idleCpu } })
    await userEvent.click(screen.getByRole('button', { name: 'キャンセル' }))
    await userEvent.click(screen.getByRole('button', { name: '達成を見る' }))
    const dialog = screen.getByRole('dialog', { name: '達成' })
    expect(dialog).toHaveTextContent('達成 0 / 26')
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(26)
    expect(within(dialog).getAllByText('未達成')).toHaveLength(26)
    await userEvent.click(within(dialog).getByRole('button', { name: '閉じる' }))
    expect(screen.queryByRole('dialog', { name: '達成' })).not.toBeInTheDocument()
  })

  it('前からの履歴をさかのぼって達成にし、待ったを使った勝ちは分かるようにする', async () => {
    const records = createLocalStorageGameRecordRepository()
    records.add(cpuRecord({ level: 3, usedUndo: true }))
    renderApp({ services: { cpu: idleCpu } })
    await act(async () => {})
    await userEvent.click(screen.getByRole('button', { name: 'キャンセル' }))
    await userEvent.click(screen.getByRole('button', { name: '達成を見る' }))
    const dialog = screen.getByRole('dialog', { name: '達成' })
    expect(dialog).toHaveTextContent('達成 1 / 26')
    expect(within(dialog).getByText('レベル 3 に初勝利').closest('li')).toHaveTextContent(
      '達成済み（待ったあり・'
    )
  })
})

describe('結果のダイアログ', () => {
  afterEach(() => localStorage.clear())

  const playAndResignAsCpu = async (cpu: CpuPlayer, mode: CpuMode) => {
    localStorage.setItem(
      'shogi_game_settings_v1',
      JSON.stringify({
        opponent: 'cpu',
        mode,
        cpu: { level: 4, side: 'sente', character: 'ginta' }
      })
    )
    renderApp({ services: { cpu } })
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: '対局を始める' })
    )
    await userEvent.click(screen.getByRole('button', { name: /７七/ }))
    await userEvent.click(screen.getByRole('button', { name: /^７六/ }))
    return screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
  }

  it.each([
    ['story', '次はレベル 5 のシルヴィかミミに挑戦してみませんか。'],
    ['free', '次はレベル 5 の CPU に挑戦してみませんか。']
  ] as const)('CPU に勝つと、新しい達成と次の相手のすすめを出す（%s）', async (mode, next) => {
    createLocalStorageGameRecordRepository().add(cpuRecord({ level: 4 }))
    // さかのぼりでレベル 4 は達成済みになるので、保存を先に作っておく
    localStorage.setItem('shogi_achievements_v1', '{}')
    const dialog = await playAndResignAsCpu({ choose: async () => 'resign' }, mode)
    // 記録と達成は、ダイアログが出た直後の effect で足される
    expect(await within(dialog).findByText('達成: レベル 4 に初勝利')).toBeInTheDocument()
    expect(dialog).toHaveTextContent(next)
  })
})
