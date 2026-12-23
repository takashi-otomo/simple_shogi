import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { TsumeBestTimes } from '../domain/tsume/bestTimes'
import { REPLY_MS } from '../hooks/useTsumeSession'
import { TsumeScreen } from './TsumeScreen'

/** 進めた時刻だけを返す時計と、保存した値を覚える保存先を渡して描画する */
function setup(saved: TsumeBestTimes = {}) {
  const time = { ms: 0 }
  const store = { best: saved }
  render(
    <TsumeScreen
      clock={{ now: () => new Date(time.ms) }}
      bestTimeRepository={{ load: () => store.best, save: (best) => void (store.best = best) }}
    />
  )
  return { user: userEvent.setup(), time, store }
}
type User = ReturnType<typeof userEvent.setup>

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const queryButton = (name: string | RegExp) => screen.queryByRole('button', { name })
const status = () => screen.getByRole('status')

/** 相手の駒が動き終わるのを待つ */
const waitReply = () => screen.findByText(/^相手は/, undefined, { timeout: 3000 })

/** 開始のダイアログの「始める」を押す */
const begin = (user: User) =>
  user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '始める' }))
/** 番号を押して問題を開き、始める */
const openProblem = async (user: User, name: string) => {
  await user.click(button(name))
  await begin(user)
}

const dropGold = async (user: User, square: string) => {
  await user.click(button('金 1枚'))
  await user.click(button(square))
}

describe('TsumeScreen', () => {
  it('始めると第 1 問の局面と、解き方の説明が出る', async () => {
    const { user } = setup()
    await begin(user)
    expect(screen.getByRole('region', { name: '詰将棋' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '1手詰 第1問' })).toBeInTheDocument()
    expect(button('２三 先手の歩')).toBeInTheDocument()
    expect(screen.getByText('持ち駒：残り全部')).toBeInTheDocument()
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    expect(button('1手詰 第1問')).toHaveAttribute('aria-current', 'true')
  })

  it('難易度の段階と、時間と級の目安が出て、問題を替えると変わる', async () => {
    const { user } = setup()
    await begin(user)
    expect(screen.getByText(/^難易度 ./)).toHaveTextContent('難易度 ★☆☆☆☆ とても易しい')
    expect(screen.getByText('1分で解ければ 15級相当')).toBeInTheDocument()

    await openProblem(user, '1手詰 第4問')
    expect(screen.getByText(/^難易度 ./)).toHaveTextContent('難易度 ★★☆☆☆ 易しい')
    expect(screen.getByText('1分で解ければ 10級相当')).toBeInTheDocument()
  })

  it('正解すると、解いた印が付き、次の問題へ進める', async () => {
    const { user } = setup()
    await begin(user)
    await dropGold(user, '２二')
    expect(status()).toHaveTextContent('正解！ 相手の玉が詰みました。')
    expect(button('1手詰 第1問 正解済み')).toBeInTheDocument()
    expect(queryButton('もう一度')).toBeNull()

    await user.click(button('次の問題'))
    await begin(user)
    expect(screen.getByRole('heading', { name: '1手詰 第2問' })).toBeInTheDocument()
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    // 押したボタンが消えても、キーボードの位置を失わない
    expect(button('1手詰 第2問')).toHaveFocus()
  })

  it('不正解なら「もう一度」で初めの局面に戻り、解いた印は付かない', async () => {
    const { user } = setup()
    await begin(user)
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
    await openProblem(user, '1手詰 第4問')
    await user.click(button('３三 先手の銀'))
    await user.click(button('２二'))
    const promotion = screen.getByRole('dialog', { name: '成りますか？' })
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')

    await user.click(within(promotion).getByRole('button', { name: '成る' }))
    expect(status()).toHaveTextContent('正解！')
  })

  it('1 手詰の最後の問題の次は、3 手詰の第 1 問に進む', async () => {
    const { user } = setup()
    await openProblem(user, '1手詰 第5問')
    await user.click(button('３五 先手の桂'))
    await user.click(button('４三'))
    await user.click(button('成らない'))
    await user.click(button('次の問題'))
    await begin(user)
    expect(screen.getByRole('heading', { name: '3手詰 第1問' })).toBeInTheDocument()
    expect(screen.getByText('3手で相手の玉を詰ませましょう。')).toBeInTheDocument()
    expect(button('3手詰 第1問')).toHaveFocus()
    expect(button('1手詰 第5問 正解済み')).not.toHaveAttribute('aria-current')
  })

  it('3 手詰では、相手が応じた手を知らせ、続けて指して正解する', async () => {
    const { user } = setup()
    await openProblem(user, '3手詰 第1問')
    // 一段目へ進む歩は必ず成るので、成るかどうかは聞かれない
    await user.click(button('２二 先手の歩'))
    await user.click(button('２一'))
    // 自分の手がまず盤に出て、相手の玉が動いている間は指せない
    expect(status()).toHaveTextContent('相手が指しています')
    expect(button('２一 先手のと')).toBeInTheDocument()
    expect(button('銀 1枚')).toBeDisabled()
    const king = within(button('１一 後手の玉')).getByRole('img')
    expect(king).toHaveAttribute('data-sliding', 'true')
    expect(king.style.getPropertyValue('--slide-cols')).toBe('-1')
    expect(king.style.getPropertyValue('--slide-rows')).toBe('0')

    await waitReply()
    expect(status()).toHaveTextContent('相手は△同玉。続けて指してください')
    expect(within(button('２一 後手の玉')).getByRole('img')).not.toHaveAttribute('data-sliding')
    await user.click(button('銀 1枚'))
    await user.click(button('１二'))
    expect(status()).toHaveTextContent('正解！ 相手の玉が詰みました。')
  })

  it('相手の駒が動いている途中で別の問題を開いても、その問題は動かない', async () => {
    const { user } = setup()
    await openProblem(user, '3手詰 第1問')
    await user.click(button('２二 先手の歩'))
    await user.click(button('２一'))
    await openProblem(user, '1手詰 第1問')
    await new Promise((resolve) => setTimeout(resolve, REPLY_MS + 100))
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    expect(button('２三 先手の歩')).toBeInTheDocument()
  })

  it('3 手詰の初手を間違えると、3 手で詰まないと知らせる', async () => {
    const { user } = setup()
    await openProblem(user, '3手詰 第1問')
    await user.click(button('銀 1枚'))
    await user.click(button('１二'))
    expect(status()).toHaveTextContent('その手では、3手で詰みません。')
    expect(button('もう一度')).toBeInTheDocument()
  })

  it('最後の問題の正解では「次の問題」を出さない', async () => {
    const { user } = setup()
    await openProblem(user, '3手詰 第5問')
    await user.click(button('５四 先手の角'))
    await user.click(button('２一'))
    await user.click(button('成る'))
    await waitReply()
    await user.click(button('金 1枚'))
    await user.click(button('２二'))
    expect(status()).toHaveTextContent('正解！ 相手の玉が詰みました。')
    expect(screen.getByText('これが最後の問題です。')).toBeInTheDocument()
    expect(queryButton('次の問題')).toBeNull()
  })

  it('Escape で駒の選択を解除する', async () => {
    const { user } = setup()
    await begin(user)
    await user.click(button('金 1枚'))
    expect(button('金 1枚')).toHaveAttribute('aria-pressed', 'true')
    await user.keyboard('{Escape}')
    expect(button('金 1枚')).toHaveAttribute('aria-pressed', 'false')
  })

  it('始めるまでは、盤にも持ち駒にも駒を出さず、時間も進まない', async () => {
    const { user } = setup()
    const dialog = screen.getByRole('dialog', { name: '1手詰 第1問' })
    expect(within(dialog).getByText('1分で解ければ 15級相当')).toBeInTheDocument()
    expect(within(dialog).getByText('記録なし')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /の歩$/, hidden: true })).toBeNull()

    await user.click(within(dialog).getByRole('button', { name: 'キャンセル' }))
    expect(status()).toHaveTextContent('「始める」を押すと、問題が出ます')
    expect(screen.getByRole('timer')).toHaveTextContent('0:00')
    // 閉じても、右の列の「始める」からもう一度開ける
    await user.click(button('始める'))
    await begin(user)
    expect(button('２三 先手の歩')).toBeInTheDocument()
  })

  it('詰むと時間が止まり、最短の時間を保存する', async () => {
    const { user, time, store } = setup()
    time.ms = 1000
    await begin(user)
    time.ms = 4400
    await dropGold(user, '２二')
    expect(screen.getByRole('timer')).toHaveTextContent('0:03.4')
    expect(status()).toHaveTextContent('0:03.4 最短記録')
    expect(screen.getByText('最短 0:03.4')).toBeInTheDocument()
    expect(store.best).toEqual({ 'one-move-01': 3400 })
  })

  it('不正解のあとの「もう一度」でも、初めからの時間を計り続ける', async () => {
    const { user, time, store } = setup()
    await begin(user)
    time.ms = 2000
    await dropGold(user, '９九')
    time.ms = 5000
    await user.click(button('もう一度'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await dropGold(user, '２二')
    expect(store.best).toEqual({ 'one-move-01': 5000 })
  })

  it('前の記録より遅ければ、最短の時間を替えない', async () => {
    const { user, time, store } = setup({ 'one-move-01': 2000 })
    expect(button('1手詰 第1問 正解済み')).toBeInTheDocument()
    await begin(user)
    time.ms = 3000
    await dropGold(user, '２二')
    expect(status()).toHaveTextContent('0:03.0')
    expect(status()).not.toHaveTextContent('最短記録')
    expect(screen.getByText('最短 0:02.0')).toBeInTheDocument()
    expect(store.best).toEqual({ 'one-move-01': 2000 })
  })

  describe('絞り込み', () => {
    const select = (name: string) => screen.getByRole('combobox', { name })
    const numbers = () =>
      screen
        .getAllByRole('button', { name: /手詰 第\d問/ })
        .map((el) => el.getAttribute('aria-label'))

    it('手数か難易度で一覧を絞り込み、解いている問題と時間は変えない', async () => {
      const { user } = setup()
      await begin(user)
      await user.selectOptions(select('手数'), '3手詰')
      expect(numbers()).toEqual([1, 2, 3, 4, 5].map((n) => `3手詰 第${n}問`))
      expect(screen.getByRole('heading', { name: '1手詰 第1問' })).toBeInTheDocument()
      expect(button('２三 先手の歩')).toBeInTheDocument()

      await user.selectOptions(select('手数'), 'すべて')
      await user.selectOptions(select('難易度'), '★3 普通')
      expect(numbers()).toEqual(['3手詰 第2問', '3手詰 第3問', '3手詰 第4問'])
    })

    it('選択肢には、問題がある難易度だけを出す', () => {
      setup()
      const options = within(screen.getByLabelText('難易度')).getAllByRole('option', {
        hidden: true
      })
      expect(options.map((el) => el.textContent)).toEqual([
        'すべて',
        '★1 とても易しい',
        '★2 易しい',
        '★3 普通',
        '★4 難しい'
      ])
    })

    it('両方に当てはまる問題がなければ、そう知らせる', async () => {
      const { user } = setup()
      await begin(user)
      await user.selectOptions(select('手数'), '1手詰')
      await user.selectOptions(select('難易度'), '★4 難しい')
      expect(screen.getByText('当てはまる問題はありません。')).toBeInTheDocument()
    })

    it('「次の問題」は、絞り込んだ中の次へ進む', async () => {
      const { user } = setup()
      await begin(user)
      await user.selectOptions(select('難易度'), '★2 易しい')
      await dropGold(user, '２二')
      await user.click(button('次の問題'))
      await begin(user)
      expect(screen.getByRole('heading', { name: '1手詰 第4問' })).toBeInTheDocument()
      expect(button('1手詰 第4問')).toHaveFocus()
    })

    it('絞り込んだ中に次がなければ「次の問題」を出さない', async () => {
      const { user } = setup()
      await begin(user)
      await user.selectOptions(select('難易度'), '★1 とても易しい')
      await openProblem(user, '1手詰 第3問')
      await user.click(button('銀 1枚'))
      await user.click(button('４二'))
      expect(screen.getByText('これが最後の問題です。')).toBeInTheDocument()
      expect(queryButton('次の問題')).toBeNull()
    })
  })
})
