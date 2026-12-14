import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Logo, LOGO_SRC } from './Logo'

describe('Logo', () => {
  it('ロゴの元は favicon と同じ 1 つの SVG（public/favicon.svg）', () => {
    expect(LOGO_SRC).toBe(`${import.meta.env.BASE_URL}favicon.svg`)
  })

  it('飾りとして描く（読み上げでは隣のブランド名を読む）', () => {
    const { container } = render(<Logo />)
    const img = container.querySelector('img')
    expect(img).not.toBeNull()
    expect(img).toHaveAttribute('src', LOGO_SRC)
    expect(img).toHaveAttribute('alt', '')
    expect(img).toHaveClass('logo')
  })

  it('大きさは高さで指定し、幅は駒の縦横比（64:64 の画像）で決まる', () => {
    const { container } = render(<Logo size={40} />)
    const img = container.querySelector('img')
    expect(img).toHaveAttribute('width', '40')
    expect(img).toHaveAttribute('height', '40')
  })

  it('大きさを指定しなければ 32px', () => {
    const { container } = render(<Logo />)
    expect(container.querySelector('img')).toHaveAttribute('height', '32')
  })
})
