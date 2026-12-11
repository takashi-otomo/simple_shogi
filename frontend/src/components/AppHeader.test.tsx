import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AppHeader, type AppHeaderProps } from './AppHeader'

function renderHeader(overrides: Partial<AppHeaderProps> = {}) {
  const props: AppHeaderProps = {
    status: 'playing',
    turn: { state: 'turn', label: '先手の番です', detail: '3手目' },
    elapsedSeconds: 272,
    onStart: vi.fn(),
    onResign: vi.fn(),
    onReset: vi.fn(),
    ...overrides
  }
  render(<AppHeader {...props} />)
  return props
}

const button = (name: string) => screen.getByRole('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })

describe('AppHeader', () => {
  it('ブランド名を表示する', () => {
    renderHeader()
    expect(screen.getByText('シンプル将棋')).toBeInTheDocument()
  })

  it('TurnIndicator に手番を表示する', () => {
    renderHeader({ turn: { state: 'check', label: '王手されています', detail: '12手目' } })
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('王手されています')
    expect(status).toHaveTextContent('12手目')
    expect(status).toHaveAttribute('data-state', 'check')
  })

  it.each([
    [0, '0:00'],
    [272, '4:32'],
    [3600, '1:00:00']
  ])('経過時間 %i 秒を %s と表示する', (seconds, text) => {
    renderHeader({ elapsedSeconds: seconds })
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it('idle: 「対局を始める」(primary) があり、投了は disabled', () => {
    renderHeader({ status: 'idle' })
    expect(button('対局を始める')).toHaveAttribute('data-kind', 'primary')
    expect(queryButton('新しい対局を始める')).not.toBeInTheDocument()
    expect(button('投了')).toBeDisabled()
    expect(button('局面リセット')).toBeEnabled()
  })

  it('playing: 開始ボタンは出さず、投了と局面リセットが有効', () => {
    renderHeader({ status: 'playing' })
    expect(queryButton('対局を始める')).not.toBeInTheDocument()
    expect(queryButton('新しい対局を始める')).not.toBeInTheDocument()
    expect(button('投了')).toBeEnabled()
    expect(button('局面リセット')).toBeEnabled()
  })

  it('finished: 「新しい対局を始める」(primary) があり、投了は disabled', () => {
    renderHeader({ status: 'finished' })
    expect(button('新しい対局を始める')).toHaveAttribute('data-kind', 'primary')
    expect(queryButton('対局を始める')).not.toBeInTheDocument()
    expect(button('投了')).toBeDisabled()
    expect(button('局面リセット')).toBeEnabled()
  })

  it('投了は danger-outline、局面リセットは secondary', () => {
    renderHeader()
    expect(button('投了')).toHaveAttribute('data-kind', 'danger-outline')
    expect(button('局面リセット')).toHaveAttribute('data-kind', 'secondary')
  })

  it.each([
    ['idle', '対局を始める'],
    ['finished', '新しい対局を始める']
  ] as const)('%s の「%s」で onStart を呼ぶ', async (status, name) => {
    const user = userEvent.setup()
    const props = renderHeader({ status })
    await user.click(button(name))
    expect(props.onStart).toHaveBeenCalledTimes(1)
    expect(props.onResign).not.toHaveBeenCalled()
    expect(props.onReset).not.toHaveBeenCalled()
  })

  it('投了で onResign を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderHeader()
    await user.click(button('投了'))
    expect(props.onResign).toHaveBeenCalledTimes(1)
    expect(props.onReset).not.toHaveBeenCalled()
  })

  it('局面リセットで onReset を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderHeader()
    await user.click(button('局面リセット'))
    expect(props.onReset).toHaveBeenCalledTimes(1)
    expect(props.onResign).not.toHaveBeenCalled()
  })

  it.each(['idle', 'playing', 'finished'] as const)(
    '%s: 「遊び方」(quiet) でガイドを開き、「閉じる」で閉じる',
    async (status) => {
      const user = userEvent.setup()
      const props = renderHeader({ status })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(button('遊び方')).toHaveAttribute('data-kind', 'quiet')

      await user.click(button('遊び方'))
      expect(screen.getByRole('dialog', { name: '遊び方' })).toBeInTheDocument()

      await user.click(button('閉じる'))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(button('遊び方')).toHaveFocus()
      expect(props.onReset).not.toHaveBeenCalled()
    }
  )
})
