import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Notices } from './Notices'

it('Markdown の太字・リンク・箇条書きを出し、タグは文字のまま出す', () => {
  const text =
    '**1 月 10 日**は休みます。[くわしく](https://example.com/a)\n- <b>一つ目</b>\n- 二つ目'
  render(<Notices notices={[{ id: 'a', text, important: true }]} />)
  const list = screen.getByRole('list', { name: '運営からのお知らせ' })
  expect(within(list).getByText('1 月 10 日').tagName).toBe('B')
  const link = within(list).getByRole('link', { name: 'くわしく' })
  expect(link).toHaveAttribute('href', 'https://example.com/a')
  expect(link).toHaveAttribute('rel', 'noreferrer')
  expect(within(list).getByText('<b>一つ目</b>').tagName).toBe('LI')
  expect(within(list).getByText('二つ目').tagName).toBe('LI')
})
