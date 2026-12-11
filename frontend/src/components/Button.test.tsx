import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'

describe('Button', () => {
  it('子要素をアクセシブル名にする', () => {
    render(<Button>投了</Button>)
    expect(screen.getByRole('button', { name: '投了' })).toBeInTheDocument()
  })

  it('既定は kind=secondary、type=button', () => {
    render(<Button>ボタン</Button>)
    const button = screen.getByRole('button')
    expect(button).toHaveAttribute('data-kind', 'secondary')
    expect(button).toHaveAttribute('type', 'button')
  })

  it.each(['primary', 'secondary', 'danger', 'danger-outline', 'quiet', 'danger-quiet'] as const)(
    'kind=%s を data-kind に出す',
    (kind) => {
      render(<Button kind={kind}>ボタン</Button>)
      expect(screen.getByRole('button')).toHaveAttribute('data-kind', kind)
    }
  )

  it('既定の大きさは md', () => {
    render(<Button>ボタン</Button>)
    expect(screen.getByRole('button')).toHaveAttribute('data-size', 'md')
  })

  it('size=sm を data-size に出す', () => {
    render(<Button size="sm">小さいボタン</Button>)
    expect(screen.getByRole('button')).toHaveAttribute('data-size', 'sm')
  })

  it('type を上書きできる', () => {
    render(<Button type="submit">送信</Button>)
    expect(screen.getByRole('button')).toHaveAttribute('type', 'submit')
  })

  it('button の属性（aria-label など）を引き継ぐ', () => {
    render(<Button aria-label="削除する">×</Button>)
    expect(screen.getByRole('button', { name: '削除する' })).toBeInTheDocument()
  })

  it('クリックで onClick を呼ぶ', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<Button onClick={onClick}>ボタン</Button>)
    await user.click(screen.getByRole('button'))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('disabled のときは onClick を呼ばない', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        ボタン
      </Button>
    )
    expect(screen.getByRole('button')).toBeDisabled()
    await user.click(screen.getByRole('button'))
    expect(onClick).not.toHaveBeenCalled()
  })
})
