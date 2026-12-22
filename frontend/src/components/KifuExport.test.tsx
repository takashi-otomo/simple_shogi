import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KifuExport } from './KifuExport'

describe('KifuExport', () => {
  const onCopy = vi.fn<() => Promise<void>>()
  const onSave = vi.fn()

  beforeEach(() => {
    onCopy.mockReset().mockResolvedValue(undefined)
    onSave.mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('コピーすると onCopy を呼び、結果を出す（role は付けない）', async () => {
    render(<KifuExport onCopy={onCopy} onSave={onSave} />)
    await userEvent.click(screen.getByRole('button', { name: '棋譜をコピー' }))
    expect(onCopy).toHaveBeenCalledTimes(1)
    const message = await screen.findByText('コピーしました')
    expect(message).toHaveAttribute('aria-live', 'polite')
    expect(message).not.toHaveAttribute('role')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('コピーに失敗したら失敗を出す', async () => {
    onCopy.mockRejectedValue(new Error('denied'))
    render(<KifuExport onCopy={onCopy} onSave={onSave} />)
    await userEvent.click(screen.getByRole('button', { name: '棋譜をコピー' }))
    expect(await screen.findByText('コピーできませんでした')).toBeInTheDocument()
  })

  it('結果は数秒で消え、消えた後も要素は空のまま残る', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { container } = render(<KifuExport onCopy={onCopy} onSave={onSave} />)
    const live = container.querySelector('[aria-live="polite"]')
    expect(live).toBeEmptyDOMElement()
    await userEvent.click(screen.getByRole('button', { name: '棋譜をコピー' }))
    expect(await screen.findByText('コピーしました')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(live).toBeEmptyDOMElement()
  })

  it('保存すると onSave を呼ぶ', async () => {
    render(<KifuExport onCopy={onCopy} onSave={onSave} />)
    await userEvent.click(screen.getByRole('button', { name: '棋譜を保存' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onCopy).not.toHaveBeenCalled()
  })

  it('disabled のときは両方とも押せない', async () => {
    render(<KifuExport onCopy={onCopy} onSave={onSave} disabled />)
    const copy = screen.getByRole('button', { name: '棋譜をコピー' })
    const save = screen.getByRole('button', { name: '棋譜を保存' })
    expect(copy).toBeDisabled()
    expect(save).toBeDisabled()
    await userEvent.click(copy)
    await userEvent.click(save)
    expect(onCopy).not.toHaveBeenCalled()
    expect(onSave).not.toHaveBeenCalled()
  })
})
