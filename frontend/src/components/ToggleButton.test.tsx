import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ToggleButton } from './ToggleButton'

describe('ToggleButton', () => {
  it.each([
    [true, '音 あり'],
    [false, '音 なし']
  ])('pressed=%s を、文字・つまみの位置・aria-pressed で示す', (pressed, text) => {
    render(<ToggleButton label="音" pressed={pressed} onToggle={vi.fn()} />)
    const button = screen.getByRole('button', { name: '音' })
    expect(button).toHaveTextContent(text)
    expect(button).toHaveAttribute('aria-pressed', String(pressed))
    expect(button.querySelector('.toggle__switch')).not.toBeNull()
  })

  it('読み上げる名前を、画面の文字と別に付けられる', () => {
    render(<ToggleButton label="動き" name="駒の動き" pressed onToggle={vi.fn()} />)
    expect(screen.getByRole('button', { name: '駒の動き' })).toHaveTextContent('動き あり')
  })

  it('名前の側を押しても切り替わる', async () => {
    const onToggle = vi.fn()
    render(<ToggleButton label="利き" pressed={false} onToggle={onToggle} />)
    await userEvent.click(screen.getByText('利き'))
    expect(onToggle).toHaveBeenCalledOnce()
  })
})
