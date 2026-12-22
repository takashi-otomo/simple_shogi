import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TsumeScreen } from './TsumeScreen'

function setup() {
  render(<TsumeScreen />)
  return { user: userEvent.setup() }
}
type User = ReturnType<typeof userEvent.setup>

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const queryButton = (name: string | RegExp) => screen.queryByRole('button', { name })
const status = () => screen.getByRole('status')

const dropGold = async (user: User, square: string) => {
  await user.click(button('金 1枚'))
  await user.click(button(square))
}

describe('TsumeScreen', () => {
  it('開くと第 1 問の局面と、解き方の説明が出る', () => {
    setup()
    expect(screen.getByRole('region', { name: '詰将棋' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '1手詰 第1問' })).toBeInTheDocument()
    expect(button('２三 先手の歩')).toBeInTheDocument()
    expect(screen.getByText('持ち駒：残り全部')).toBeInTheDocument()
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    expect(button('1手詰 第1問')).toHaveAttribute('aria-current', 'true')
  })

  it('難易度の段階と、時間と級の目安が出て、問題を替えると変わる', async () => {
    const { user } = setup()
    expect(screen.getByText(/難易度/)).toHaveTextContent('難易度 ★☆☆☆☆ とても易しい')
    expect(screen.getByText('1分で解ければ 15級相当')).toBeInTheDocument()

    await user.click(button('1手詰 第4問'))
    expect(screen.getByText(/難易度/)).toHaveTextContent('難易度 ★★☆☆☆ 易しい')
    expect(screen.getByText('1分で解ければ 10級相当')).toBeInTheDocument()
  })

  it('正解すると、解いた印が付き、次の問題へ進める', async () => {
    const { user } = setup()
    await dropGold(user, '２二')
    expect(status()).toHaveTextContent('正解！ 相手の玉が詰みました。')
    expect(button('1手詰 第1問 正解済み')).toBeInTheDocument()
    expect(queryButton('もう一度')).toBeNull()

    await user.click(button('次の問題'))
    expect(screen.getByRole('heading', { name: '1手詰 第2問' })).toBeInTheDocument()
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    // 押したボタンが消えても、キーボードの位置を失わない
    expect(button('1手詰 第2問')).toHaveFocus()
  })

  it('不正解なら「もう一度」で初めの局面に戻り、解いた印は付かない', async () => {
    const { user } = setup()
    await dropGold(user, '９九')
    expect(status()).toHaveTextContent('まだ相手の玉は詰んでいません。')
    expect(queryButton('次の問題')).toBeNull()

    await user.click(button('もう一度'))
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    expect(button('９九')).toBeInTheDocument()
    expect(button('金 1枚')).toBeEnabled()
    expect(button('1手詰 第1問')).toHaveFocus()
  })

  it('成るかどうかを選ぶまでは判定しない', async () => {
    const { user } = setup()
    await user.click(button('1手詰 第4問'))
    await user.click(button('３三 先手の銀'))
    await user.click(button('２二'))
    const promotion = screen.getByRole('dialog', { name: '成りますか？' })
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')

    await user.click(within(promotion).getByRole('button', { name: '成る' }))
    expect(status()).toHaveTextContent('正解！')
  })

  it('1 手詰の最後の問題の次は、3 手詰の第 1 問に進む', async () => {
    const { user } = setup()
    await user.click(button('1手詰 第5問'))
    await user.click(button('３五 先手の桂'))
    await user.click(button('４三'))
    await user.click(button('成らない'))
    await user.click(button('次の問題'))
    expect(screen.getByRole('heading', { name: '3手詰 第1問' })).toBeInTheDocument()
    expect(screen.getByText('3手で相手の玉を詰ませましょう。')).toBeInTheDocument()
    expect(button('3手詰 第1問')).toHaveFocus()
    expect(button('1手詰 第5問 正解済み')).not.toHaveAttribute('aria-current')
  })

  it('3 手詰では、相手が応じた手を知らせ、続けて指して正解する', async () => {
    const { user } = setup()
    await user.click(button('3手詰 第1問'))
    // 一段目へ進む歩は必ず成るので、成るかどうかは聞かれない
    await user.click(button('２二 先手の歩'))
    await user.click(button('２一'))
    expect(status()).toHaveTextContent('相手は△同玉。続けて指してください')
    await user.click(button('銀 1枚'))
    await user.click(button('１二'))
    expect(status()).toHaveTextContent('正解！ 相手の玉が詰みました。')
  })

  it('3 手詰の初手を間違えると、3 手で詰まないと知らせる', async () => {
    const { user } = setup()
    await user.click(button('3手詰 第1問'))
    await user.click(button('銀 1枚'))
    await user.click(button('１二'))
    expect(status()).toHaveTextContent('その手では、3手で詰みません。')
    expect(button('もう一度')).toBeInTheDocument()
  })

  it('最後の問題の正解では「次の問題」を出さない', async () => {
    const { user } = setup()
    await user.click(button('3手詰 第5問'))
    await user.click(button('５四 先手の角'))
    await user.click(button('２一'))
    await user.click(button('成る'))
    await user.click(button('金 1枚'))
    await user.click(button('２二'))
    expect(status()).toHaveTextContent('正解！ 相手の玉が詰みました。')
    expect(screen.getByText('これが最後の問題です。')).toBeInTheDocument()
    expect(queryButton('次の問題')).toBeNull()
  })

  it('Escape で駒の選択を解除する', async () => {
    const { user } = setup()
    await user.click(button('金 1枚'))
    expect(button('金 1枚')).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{Escape}')
    expect(button('金 1枚')).toHaveAttribute('aria-pressed', 'false')
  })
})
