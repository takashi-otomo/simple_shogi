import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NoticeToast } from './NoticeToast'

const first = {
  title: '自動で成りました',
  body: '歩は一段目では動けないため、成りを選ばずに「と」になりました（▲９一歩成）。'
}
const second = {
  title: '自動で成りました',
  body: '香は九段目では動けないため、成りを選ばずに「成香」になりました（△１九香成）。'
}

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('NoticeToast', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('notice が null なら何も出さず、onDismiss も呼ばない', () => {
    const onDismiss = vi.fn()
    const { container } = render(<NoticeToast notice={null} onDismiss={onDismiss} />)
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    advance(10000)
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('role=status で title と body を表示する', () => {
    render(<NoticeToast notice={first} onDismiss={vi.fn()} />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent(first.title)
    expect(status).toHaveTextContent(first.body)
  })

  it('既定では 5000ms 後に onDismiss を 1 回呼ぶ', () => {
    const onDismiss = vi.fn()
    render(<NoticeToast notice={first} onDismiss={onDismiss} />)
    advance(4999)
    expect(onDismiss).not.toHaveBeenCalled()
    advance(1)
    expect(onDismiss).toHaveBeenCalledTimes(1)
    advance(10000)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('durationMs を指定できる', () => {
    const onDismiss = vi.fn()
    render(<NoticeToast notice={first} onDismiss={onDismiss} durationMs={1000} />)
    advance(999)
    expect(onDismiss).not.toHaveBeenCalled()
    advance(1)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('notice が変わったらタイマーを掛け直す', () => {
    const onDismiss = vi.fn()
    const { rerender } = render(<NoticeToast notice={first} onDismiss={onDismiss} />)
    advance(3000)
    rerender(<NoticeToast notice={second} onDismiss={onDismiss} />)
    expect(screen.getByRole('status')).toHaveTextContent(second.body)
    advance(4999)
    expect(onDismiss).not.toHaveBeenCalled()
    advance(1)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('onDismiss や同じ内容の notice が作り直されてもタイマーは延びず、最新の onDismiss を呼ぶ', () => {
    const oldDismiss = vi.fn()
    const newDismiss = vi.fn()
    const { rerender } = render(<NoticeToast notice={first} onDismiss={oldDismiss} />)
    advance(3000)
    rerender(<NoticeToast notice={{ ...first }} onDismiss={newDismiss} />)
    advance(2000)
    expect(newDismiss).toHaveBeenCalledTimes(1)
    expect(oldDismiss).not.toHaveBeenCalled()
  })

  it('notice が null になったらタイマーを止めて表示を消す', () => {
    const onDismiss = vi.fn()
    const { rerender } = render(<NoticeToast notice={first} onDismiss={onDismiss} />)
    rerender(<NoticeToast notice={null} onDismiss={onDismiss} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    advance(10000)
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('アンマウント後は onDismiss を呼ばない', () => {
    const onDismiss = vi.fn()
    const { unmount } = render(<NoticeToast notice={first} onDismiss={onDismiss} />)
    unmount()
    advance(10000)
    expect(onDismiss).not.toHaveBeenCalled()
  })
})
