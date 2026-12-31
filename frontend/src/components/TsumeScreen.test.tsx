import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { TsumeBestTimes } from '../domain/tsume/bestTimes'
import { REPLY_MS } from '../hooks/useTsumeSession'
import { parseMoveCode } from '../domain/shogi/moveCode'
import { handPieceChar } from '../domain/shogi/pieces'
import { squareName } from '../domain/shogi/square'
import { ONE_MOVE_PROBLEMS } from '../domain/tsume/problems'
import { createLocalStorageAchievementRepository } from '../infrastructure/storage/localStorageAchievementRepository'
import { memoryStorage } from '../test/memoryStorage'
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

/** 詰まない王手に、相手が受け終わるのを待つ */
const waitRefuted = () => screen.findByText(/詰みません。$/, undefined, { timeout: 3000 })

/** 開始のダイアログの「始める」を押す */
const begin = (user: User) =>
  user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '始める' }))
/** 番号を押して問題を開き、始める */
const openProblem = async (user: User, name: string) => {
  await user.click(button('一覧から選ぶ'))
  const [moves] = name.split(' ')
  await user.click(button(new RegExp(`^${moves} \\d+問中`)))
  await user.click(button(new RegExp(`^${name}`)))
  await begin(user)
}

const dropGold = async (user: User, square: string) => {
  await user.click(button('金 1枚'))
  await user.click(button(square))
}

describe('TsumeScreen の達成', () => {
  it('10 問目を解くと、結果の近くに達成を出し、保存する', async () => {
    const solved = Object.fromEntries(
      ONE_MOVE_PROBLEMS.slice(1, 10).map(({ id }) => [id, { ms: 1, hints: 0 }])
    )
    const achievements = createLocalStorageAchievementRepository(memoryStorage())
    const user = userEvent.setup()
    render(
      <TsumeScreen
        clock={{ now: () => new Date(0) }}
        bestTimeRepository={{ load: () => solved, save: () => {} }}
        achievementRepository={achievements}
      />
    )
    await begin(user)
    await dropGold(user, '２二')
    expect(screen.getByText('達成: 詰将棋を 10 問解く')).toBeInTheDocument()
    expect(achievements.load()?.achieved['tsume-10']).toBeDefined()

    await user.click(button('次の問題'))
    expect(screen.queryByText(/^達成:/)).not.toBeInTheDocument()
  })
})

describe('TsumeScreen の人数の合計', () => {
  it('始めたことと、解いたこと・ヒントの数・これまでに解いた問題を渡す', async () => {
    const [first, second] = ONE_MOVE_PROBLEMS
    const tally = { started: vi.fn(), solved: vi.fn() }
    const user = userEvent.setup()
    render(
      <TsumeScreen
        clock={{ now: () => new Date(0) }}
        bestTimeRepository={{ load: () => ({ [second.id]: { ms: 1, hints: 0 } }), save: () => {} }}
        tally={tally}
      />
    )
    expect(tally.started).not.toHaveBeenCalled()
    await begin(user)
    expect(tally.started).toHaveBeenCalledExactlyOnceWith(first.id)
    await dropGold(user, '２二')
    expect(tally.solved).toHaveBeenCalledExactlyOnceWith(first.id, 0, [second.id, first.id])
  })
})

describe('TsumeScreen', () => {
  it('始めると第 1 問の局面と、解き方の説明が出る', async () => {
    const { user } = setup()
    await begin(user)
    expect(screen.getByRole('region', { name: '詰将棋' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '1手詰 第1問' })).toBeInTheDocument()
    expect(button('２三 先手の歩')).toBeInTheDocument()
    expect(screen.getByText('持ち駒：残り全部')).toBeInTheDocument()
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    expect(screen.getByText('1手詰 0 / 35問 正解')).toBeInTheDocument()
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

  it('正解すると、解いた数が増え、次の問題へ進める', async () => {
    const { user } = setup()
    await begin(user)
    await dropGold(user, '２二')
    expect(status()).toHaveTextContent('正解！ 相手の玉が詰みました。')
    expect(screen.getByText('1手詰 1 / 35問 正解')).toBeInTheDocument()
    expect(queryButton('もう一度')).toBeNull()
    expect(button('次の問題')).toHaveAttribute('data-kind', 'primary')

    await user.click(button('次の問題'))
    await begin(user)
    expect(screen.getByRole('heading', { name: '1手詰 第2問' })).toBeInTheDocument()
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    expect(button('次の問題')).toHaveFocus()
    expect(button('次の問題')).toHaveAttribute('data-kind', 'secondary')
  })

  it('不正解なら「もう一度」で初めの局面に戻り、解いた数は増えない', async () => {
    const { user } = setup()
    await begin(user)
    await dropGold(user, '９九')
    expect(status()).toHaveTextContent('王手になっていません。王手を続けて詰ませましょう。')
    expect(button('次の問題')).toHaveAttribute('data-kind', 'secondary')
    expect(screen.getByText('1手詰 0 / 35問 正解')).toBeInTheDocument()

    await user.click(button('もう一度'))
    expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    expect(button('９九')).toBeInTheDocument()
    expect(button('金 1枚')).toBeEnabled()
    // 押したボタンが消えても、キーボードの位置を失わない
    expect(button('一覧から選ぶ')).toHaveFocus()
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
    await openProblem(user, '1手詰 第35問')
    await user.click(button('次の問題'))
    await begin(user)
    expect(screen.getByRole('heading', { name: '3手詰 第1問' })).toBeInTheDocument()
    expect(screen.getByText('3手で相手の玉を詰ませましょう。')).toBeInTheDocument()
    expect(screen.getByText('3手詰 0 / 35問 正解')).toBeInTheDocument()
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

  it('3 手詰の初手を間違えると、相手が受けて詰まないと知らせる', async () => {
    const { user } = setup()
    await openProblem(user, '3手詰 第1問')
    await user.click(button('銀 1枚'))
    await user.click(button('１二'))
    await waitRefuted()
    expect(status()).toHaveTextContent('△同玉と取られて、詰みません。')
    expect(button('もう一度')).toBeInTheDocument()
  })

  describe('詰まない王手への、相手の受け', () => {
    it('相手が指すまでは「もう一度」を出さず、受けた駒のマスを示す', async () => {
      const { user } = setup()
      await begin(user)
      await dropGold(user, '３二')
      expect(status()).toHaveTextContent('相手が指しています')
      expect(queryButton('もう一度')).toBeNull()

      await waitRefuted()
      expect(status()).toHaveTextContent('△同玉と取られて、詰みません。')
      expect(button('３二 後手の玉')).toHaveAttribute('data-refuted', 'true')

      await user.click(button('もう一度'))
      expect(button('３二')).not.toHaveAttribute('data-refuted')
      expect(button('２一 後手の玉')).toBeInTheDocument()
    })

    it('玉が逃げる受け', async () => {
      const { user } = setup()
      await openProblem(user, '1手詰 第3問')
      await user.click(button('銀 1枚'))
      await user.click(button('２二'))
      await waitRefuted()
      expect(status()).toHaveTextContent('△４一玉と逃げられて、詰みません。')
    })

    it('持ち駒を打って合駒する受け', async () => {
      const { user } = setup()
      await openProblem(user, '1手詰 第30問')
      await user.click(button('５二 先手の飛'))
      await user.click(button('５一'))
      await user.click(button('成る'))
      await waitRefuted()
      expect(status()).toHaveTextContent('△４一歩打と合駒されて、詰みません。')
      expect(button('４一 後手の歩')).toHaveAttribute('data-refuted', 'true')
    })

    it('相手が受ける前に別の問題を開いても、その問題は動かない', async () => {
      const { user } = setup()
      await begin(user)
      await dropGold(user, '３二')
      await openProblem(user, '1手詰 第2問')
      await new Promise((resolve) => setTimeout(resolve, REPLY_MS + 200))
      expect(status()).toHaveTextContent('駒を選んで、行き先を押してください')
    })
  })

  it('前の問題と次の問題へ移り、最初と最後では押せない', async () => {
    const { user } = setup()
    await begin(user)
    expect(button('前の問題')).toBeDisabled()
    await user.click(button('次の問題'))
    await begin(user)
    await user.click(button('前の問題'))
    // 押したボタンが押せなくなっても、キーボードの位置を失わない
    await user.click(button('キャンセル'))
    expect(screen.getByRole('heading', { name: '1手詰 第1問' })).toBeInTheDocument()
    expect(button('一覧から選ぶ')).toHaveFocus()
  })

  it('一覧で選ぶと一覧が閉じて開始のダイアログに替わり、やめると元のボタンに戻る', async () => {
    const { user } = setup()
    await begin(user)
    await user.click(button('一覧から選ぶ'))
    await user.click(button('1手詰 第3問'))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('dialog', { name: '1手詰 第3問' })).toBeInTheDocument()
    await user.click(button('キャンセル'))
    expect(button('一覧から選ぶ')).toHaveFocus()
  })

  it('一覧を見て閉じるだけなら、解いている問題は変わらない', async () => {
    const { user } = setup()
    await begin(user)
    await user.click(button('一覧から選ぶ'))
    await user.click(button('閉じる'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button('２三 先手の歩')).toBeInTheDocument()
  })

  it('最後の問題では「次の問題」を押せない', async () => {
    const { user } = setup()
    await openProblem(user, '13手詰 第30問')
    expect(screen.getByText('13手で相手の玉を詰ませましょう。')).toBeInTheDocument()
    expect(button('次の問題')).toBeDisabled()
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
    expect(status()).toHaveTextContent('0:03.4 / 目安1分 ◎ 優秀・ヒントなし・最短記録')
    expect(screen.getByText('最短 0:03.4 / 目安1分 ◎ 優秀・ヒントなし')).toBeInTheDocument()
    expect(store.best).toEqual({ 'one-move-01': { ms: 3400, hints: 0 } })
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
    expect(store.best).toEqual({ 'one-move-01': { ms: 5000, hints: 0 } })
  })

  it('前の記録より遅ければ最短の時間を替えず、今回の時間は今回の評価で出す', async () => {
    const { user, time, store } = setup({ 'one-move-01': { ms: 2000, hints: 0 } })
    expect(screen.getByRole('dialog')).toHaveTextContent('0:02.0 / 目安1分 ◎ 優秀')
    await begin(user)
    time.ms = 63_000
    await dropGold(user, '２二')
    expect(status()).toHaveTextContent('1:03.0 / 目安1分 △ 目安超え')
    expect(status()).not.toHaveTextContent('最短記録')
    expect(screen.getByText('最短 0:02.0 / 目安1分 ◎ 優秀・ヒントなし')).toBeInTheDocument()
    expect(store.best).toEqual({ 'one-move-01': { ms: 2000, hints: 0 } })
  })

  describe('ヒント', () => {
    const hinted = (el: HTMLElement) => el.getAttribute('data-hinted')

    it('押したときだけ、動かす駒、行き先の順に出し、使った数を結果と記録に残す', async () => {
      const { user, store } = setup()
      expect(queryButton('ヒントを見る')).toBeNull()
      await begin(user)
      expect(screen.getByText('ヒント 0/2')).toBeInTheDocument()
      expect(hinted(button('金 1枚'))).toBeNull()

      await user.click(button('ヒントを見る'))
      expect(status()).toHaveTextContent('ヒント：持ち駒の金を使います')
      expect(hinted(button('金 1枚'))).toBe('true')
      expect(hinted(button('２二'))).toBeNull()

      await user.click(button('行き先も見る'))
      expect(status()).toHaveTextContent('ヒント：次の手は▲２二金打')
      expect(hinted(button('２二'))).toBe('true')
      expect(screen.getByText('ヒント 2/2')).toBeInTheDocument()
      expect(queryButton(/ヒントを見る|行き先も見る/)).toBeNull()
      // 押したボタンが消えても、キーボードの位置を失わない
      expect(button('一覧から選ぶ')).toHaveFocus()

      await dropGold(user, '２二')
      expect(status()).toHaveTextContent('◎ 優秀・ヒント 2/2・最短記録')
      expect(hinted(button(/^２二/))).toBeNull()
      expect(store.best).toEqual({ 'one-move-01': { ms: 0, hints: 2 } })
    })

    it('盤の駒を動かす手では、その駒のマスを示す', async () => {
      const { user } = setup()
      await openProblem(user, '1手詰 第4問')
      await user.click(button('ヒントを見る'))
      expect(status()).toHaveTextContent('ヒント：３三の銀を動かします')
      expect(hinted(button('３三 先手の銀'))).toBe('true')
    })

    it('3 手詰では、相手が応じたあとにまた 1 段階目から選べる', async () => {
      const { user } = setup()
      await openProblem(user, '3手詰 第1問')
      await user.click(button('ヒントを見る'))
      await user.click(button('２二 先手の歩'))
      await user.click(button('２一'))
      expect(queryButton(/ヒントを見る|行き先も見る/)).toBeNull()
      await waitReply()
      expect(screen.getByText('ヒント 1/4')).toBeInTheDocument()
      await user.click(button('ヒントを見る'))
      expect(status()).toHaveTextContent('ヒント：持ち駒の銀を使います')
      expect(screen.getByText('ヒント 2/4')).toBeInTheDocument()
    })
  })

  describe('難易度での絞り込み', () => {
    /** 一覧で難易度を選び、番号を押さずに閉じる */
    const filterBy = async (user: User, level: string) => {
      await user.click(button('一覧から選ぶ'))
      await user.selectOptions(screen.getByRole('combobox', { name: '難易度' }), level)
      await user.click(button('閉じる'))
    }

    it('絞り込んでいることを右の欄に出し、解いている問題は変えない', async () => {
      const { user } = setup()
      await begin(user)
      await filterBy(user, '★3 普通')
      expect(screen.getByText('★3 普通 だけを出題中')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: '1手詰 第1問' })).toBeInTheDocument()
      await filterBy(user, 'すべて')
      expect(screen.queryByText(/だけを出題中/)).toBeNull()
    })

    it('「次の問題」は、絞り込んだ中の次へ、手数をまたいで進む', async () => {
      const { user } = setup()
      await begin(user)
      await filterBy(user, '★3 普通')
      await user.click(button('次の問題'))
      await begin(user)
      expect(screen.getByRole('heading', { name: '3手詰 第2問' })).toBeInTheDocument()
      expect(button('前の問題')).toBeDisabled()
    })

    it('絞り込んだ中に次がなければ、最後の問題と知らせる', async () => {
      const { user } = setup()
      await begin(user)
      await filterBy(user, '★1 とても易しい')
      // ★1 の最後の問題を、データにある正解の手で解く
      const last = ONE_MOVE_PROBLEMS.findLastIndex(({ level }) => level === 1)
      await openProblem(user, `1手詰 第${last + 1}問`)
      const move = parseMoveCode(ONE_MOVE_PROBLEMS[last].solution[0])
      await user.click(
        button(
          move.kind === 'drop'
            ? `${handPieceChar(move.pieceType)} 1枚`
            : new RegExp(`^${squareName(move.from)} 先手`)
        )
      )
      await user.click(button(new RegExp(`^${squareName(move.to)}`)))
      if (move.kind === 'move' && move.promote !== undefined) {
        await user.click(button(move.promote ? '成る' : '成らない'))
      }
      expect(screen.getByText('これが最後の問題です。')).toBeInTheDocument()
      expect(button('次の問題')).toBeDisabled()
    })
  })
})
