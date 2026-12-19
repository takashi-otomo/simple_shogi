import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KifuExport } from './KifuExport'

const kif = '手数----指手---------消費時間--\n   1 ７六歩(77)'

describe('KifuExport', () => {
  const writeText = vi.fn()
  const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:test')
  const revokeObjectURL = vi.fn()

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('コピーすると KIF を書き込み、結果を出す（role は付けない）', async () => {
    render(<KifuExport getKif={() => kif} fileName="a.kifu" />)
    await userEvent.click(screen.getByRole('button', { name: '棋譜をコピー' }))
    expect(writeText).toHaveBeenCalledWith(kif)
    const message = await screen.findByText('コピーしました')
    expect(message).toHaveAttribute('aria-live', 'polite')
    expect(message).not.toHaveAttribute('role')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('コピーに失敗したら失敗を出す', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    render(<KifuExport getKif={() => kif} fileName="a.kifu" />)
    await userEvent.click(screen.getByRole('button', { name: '棋譜をコピー' }))
    expect(await screen.findByText('コピーできませんでした')).toBeInTheDocument()
  })

  it('結果は数秒で消え、消えた後も要素は空のまま残る', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { container } = render(<KifuExport getKif={() => kif} fileName="a.kifu" />)
    const live = container.querySelector('[aria-live="polite"]')
    expect(live).toBeEmptyDOMElement()
    await userEvent.click(screen.getByRole('button', { name: '棋譜をコピー' }))
    expect(await screen.findByText('コピーしました')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(live).toBeEmptyDOMElement()
  })

  it('保存すると .kifu のファイル名で UTF-8 の Blob をダウンロードする', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<KifuExport getKif={() => kif} fileName="shogi_20261219_1000.kifu" />)
    await userEvent.click(screen.getByRole('button', { name: '棋譜を保存' }))
    const blob = createObjectURL.mock.calls[0][0]
    expect(blob.type).toBe('text/plain;charset=utf-8')
    expect(await blob.text()).toBe(kif)
    expect(click).toHaveBeenCalledTimes(1)
    expect(click.mock.contexts[0]).toHaveProperty('download', 'shogi_20261219_1000.kifu')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test')
  })

  it('disabled のときは両方とも押せない', async () => {
    render(<KifuExport getKif={() => kif} fileName="a.kifu" disabled />)
    const copy = screen.getByRole('button', { name: '棋譜をコピー' })
    const save = screen.getByRole('button', { name: '棋譜を保存' })
    expect(copy).toBeDisabled()
    expect(save).toBeDisabled()
    await userEvent.click(copy)
    await userEvent.click(save)
    expect(writeText).not.toHaveBeenCalled()
    expect(createObjectURL).not.toHaveBeenCalled()
  })
})
