import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { GameSettings } from '../domain/settings/types'
import { createCast, NOTHING_HIDDEN } from '../domain/cpu/cast'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import { KOMOREBI_TEXT } from '../presentation/stories/komorebi'
import { GameStartDialog } from './GameStartDialog'
import type { StoryBadges, StoryWins } from '../domain/record/storyProgress'
import { winsUpTo } from '../test/storyProgress'

const SETTINGS: GameSettings = {
  ...DEFAULT_SETTINGS,
  cpu: { ...DEFAULT_SETTINGS.cpu, character: 'random' },
  players: { sente: '', gote: '' },
  timeControl: { mainSeconds: 0, byoyomiSeconds: 0 }
}

const CAST = createCast(['komorebi'], NOTHING_HIDDEN)

const STORY: GameSettings = { ...SETTINGS, opponent: 'cpu' }
const VS_CPU: GameSettings = { ...STORY, mode: 'free' }
const WATCH: GameSettings = { ...SETTINGS, opponent: 'watch' }

function renderDialog(
  open = true,
  settings: GameSettings = SETTINGS,
  wins: StoryWins = winsUpTo(),
  badges: StoryBadges = {}
) {
  const onStart = vi.fn()
  const onBack = vi.fn()
  const onChooseStory = vi.fn()
  const view = render(
    <GameStartDialog
      open={open}
      settings={settings}
      wins={wins}
      badges={badges}
      cast={CAST}
      onStart={onStart}
      onResetStory={vi.fn()}
      onBack={onBack}
      onChooseStory={onChooseStory}
    />
  )
  return { onStart, onBack, onChooseStory, view }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('GameStartDialog', () => {
  it('open=false なら表示しない', () => {
    renderDialog(false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('タイトルと本文を表示する', () => {
    renderDialog()
    const dialog = screen.getByRole('dialog', { name: '対人戦' })
    expect(dialog).toHaveTextContent(
      '先手（手前側）から指します。「対局を始める」を押すと時計が動き出します。'
    )
  })

  it.each([
    '▲ 先手',
    '手前側。最初に指します',
    '△ 後手',
    '奥側',
    '持ち時間はなく、使った時間を記録します'
  ])('説明の「%s」を表示する', (text) => {
    renderDialog()
    expect(screen.getByRole('dialog')).toHaveTextContent(text)
  })

  it('設定を「対局者」と「持ち時間」の 2 組にまとめる（リデザイン #98）', () => {
    renderDialog()
    const players = screen.getByRole('group', { name: '対局者' })
    expect(within(players).getByLabelText('先手の名前')).toBeInTheDocument()
    expect(within(players).getByLabelText('後手の名前')).toBeInTheDocument()
    const time = screen.getByRole('group', { name: '持ち時間' })
    expect(within(time).getByRole('combobox', { name: '持ち時間' })).toBeInTheDocument()
    expect(within(time).getByRole('combobox', { name: '秒読み' })).toBeInTheDocument()
  })

  it('選んだ時間のルールは、先手・後手の説明のあと（ボタンのすぐ上）に 1 行で出す', () => {
    renderDialog()
    const dialog = screen.getByRole('dialog')
    const rule = within(dialog).getByText('持ち時間はなく、使った時間を記録します')
    const sides = within(dialog).getByText('奥側')
    // 説明の欄（dl）には入れない
    expect(rule.closest('dl')).toBeNull()
    expect(sides.compareDocumentPosition(rule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const start = within(dialog).getByRole('button', { name: '対局を始める' })
    expect(rule.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('戻ると対局を始めるボタンがあり、対局を始めるにフォーカスする', () => {
    renderDialog()
    expect(button('戻る')).toBeInTheDocument()
    expect(button('対局を始める')).toHaveFocus()
  })

  it('「対局を始める」で onStart を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onBack } = renderDialog()
    await user.click(button('対局を始める'))
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onStart).toHaveBeenCalledWith(SETTINGS)
    expect(onBack).not.toHaveBeenCalled()
  })

  it('「戻る」で onBack を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onBack } = renderDialog()
    await user.click(button('戻る'))
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
  })

  it('Enter で onStart を 1 回だけ呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onBack } = renderDialog()
    await user.keyboard('{Enter}')
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onBack).not.toHaveBeenCalled()
  })

  it('ボタン以外にフォーカスがあるときの Enter でも onStart を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onBack } = renderDialog()
    button('対局を始める').blur()
    await user.keyboard('{Enter}')
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onBack).not.toHaveBeenCalled()
  })

  it('戻るにフォーカスがあるときの Enter は onBack だけを呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onBack } = renderDialog()
    button('戻る').focus()
    await user.keyboard('{Enter}')
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
  })

  it('Esc で onBack を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onBack } = renderDialog()
    await user.keyboard('{Escape}')
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
  })

  describe('設定の入力', () => {
    it('名前・持ち時間・秒読みの欄を、props の設定で初期表示する', () => {
      renderDialog(true, {
        ...DEFAULT_SETTINGS,
        players: { sente: '山田', gote: '佐藤' },
        timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }
      })
      expect(screen.getByLabelText('先手の名前')).toHaveValue('山田')
      expect(screen.getByLabelText('後手の名前')).toHaveValue('佐藤')
      expect(screen.getByLabelText('持ち時間')).toHaveValue('600')
      expect(screen.getByLabelText('秒読み')).toHaveValue('30')
    })

    it('名前の欄の placeholder は「先手」「後手」', () => {
      renderDialog()
      expect(screen.getByLabelText('先手の名前')).toHaveAttribute('placeholder', '先手')
      expect(screen.getByLabelText('後手の名前')).toHaveAttribute('placeholder', '後手')
    })

    it('入力した設定を onStart に渡す（名前は前後の空白を除く）', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog()
      await user.type(screen.getByLabelText('先手の名前'), ' 山田 ')
      await user.type(screen.getByLabelText('後手の名前'), '佐藤')
      await user.selectOptions(screen.getByLabelText('持ち時間'), '10分')
      await user.selectOptions(screen.getByLabelText('秒読み'), '30秒')
      await user.click(button('対局を始める'))
      expect(onStart).toHaveBeenCalledWith({
        ...SETTINGS,
        players: { sente: '山田', gote: '佐藤' },
        timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }
      })
    })

    it('名前の入力中の Enter でも開始する', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog()
      await user.type(screen.getByLabelText('先手の名前'), '山田{Enter}')
      expect(onStart).toHaveBeenCalledTimes(1)
      expect(onStart.mock.calls[0][0].players.sente).toBe('山田')
    })

    it('select 上の Enter では開始しない', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog()
      screen.getByLabelText('持ち時間').focus()
      await user.keyboard('{Enter}')
      expect(onStart).not.toHaveBeenCalled()
    })

    it.each([
      [0, 0, '持ち時間はなく、使った時間を記録します'],
      [600, 0, '持ち時間 10分。使い切ると負けです（切れ負け）'],
      [600, 30, '持ち時間 10分、使い切ったら 1 手 30 秒以内（秒読み）'],
      [0, 30, '持ち時間なし。1 手 30 秒以内に指します（秒読み）']
    ])('持ち時間 %i 秒・秒読み %i 秒の説明', (mainSeconds, byoyomiSeconds, text) => {
      renderDialog(true, { ...SETTINGS, timeControl: { mainSeconds, byoyomiSeconds } })
      expect(screen.getByRole('dialog')).toHaveTextContent(text)
    })

    it('考慮時間と計り方を選んで始められ、説明にも出る', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog(true, {
        ...SETTINGS,
        timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }
      })
      await user.selectOptions(screen.getByLabelText('考慮時間'), '1分×10回')
      await user.selectOptions(screen.getByLabelText('計り方'), 'ストップウォッチ')
      expect(screen.getByRole('dialog')).toHaveTextContent(
        '1 手 30 秒以内（秒読み）。考慮時間 1 分×10 回。1 手ごとに 1 分未満は切り捨て'
      )
      await user.click(button('対局を始める'))
      expect(onStart.mock.calls[0][0].timeControl).toEqual({
        mainSeconds: 600,
        byoyomiSeconds: 30,
        considerationCount: 10,
        counting: 'stopwatch'
      })
    })

    it('秒読みがなければ考慮時間は選べず、持ち時間がなければ計り方は選べない', () => {
      renderDialog()
      expect(screen.getByLabelText('考慮時間')).toBeDisabled()
      expect(screen.getByLabelText('計り方')).toBeDisabled()
    })

    it('選び直すと「時間」の説明が変わる', async () => {
      const user = userEvent.setup()
      renderDialog()
      await user.selectOptions(screen.getByLabelText('持ち時間'), '5分')
      expect(screen.getByRole('dialog')).toHaveTextContent(
        '持ち時間 5分。使い切ると負けです（切れ負け）'
      )
    })

    it('開き直すと props の設定から始める', async () => {
      const user = userEvent.setup()
      const { view } = renderDialog()
      await user.type(screen.getByLabelText('先手の名前'), '山田')
      view.rerender(
        <GameStartDialog
          open={false}
          settings={SETTINGS}
          wins={winsUpTo()}
          cast={CAST}
          onStart={vi.fn()}
          onResetStory={vi.fn()}
          onBack={vi.fn()}
          onChooseStory={vi.fn()}
        />
      )
      view.rerender(
        <GameStartDialog
          open
          settings={SETTINGS}
          wins={winsUpTo()}
          cast={CAST}
          onStart={vi.fn()}
          onResetStory={vi.fn()}
          onBack={vi.fn()}
          onChooseStory={vi.fn()}
        />
      )
      expect(screen.getByLabelText('先手の名前')).toHaveValue('')
    })
  })

  describe('駒落ち', () => {
    it('手合割を選ぶと、呼び方と説明が下手・上手に変わる', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog()
      await user.selectOptions(screen.getByLabelText('手合割'), '二枚落ち')
      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveTextContent('上手（奥側）から指します。')
      expect(dialog).toHaveTextContent('△ 上手奥側。飛車と角を落とし、最初に指します')
      expect(screen.getByLabelText('上手の名前')).toBeInTheDocument()
      await user.click(button('対局を始める'))
      expect(onStart.mock.calls[0][0].handicap).toBe('two')
    })

    it('対 CPU 戦では、手番の代わりに駒を落とす側を選ぶ', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog(true, {
        ...SETTINGS,
        opponent: 'cpu',
        mode: 'free',
        handicap: 'two'
      })
      expect(screen.queryByLabelText('あなたの手番')).not.toBeInTheDocument()
      expect(screen.getByText(/CPU が飛車と角を落とし、先に指します/)).toBeInTheDocument()
      await user.selectOptions(screen.getByLabelText('駒を落とす側'), 'あなた')
      expect(screen.getByText(/あなたが飛車と角を落とし、先に指します/)).toBeInTheDocument()
      await user.click(button('対局を始める'))
      expect(onStart.mock.calls[0][0].cpu.handicapSide).toBe('human')
    })
  })

  describe('ストーリー', () => {
    it('相手・手番・名前だけを選び、いつもその人のレベル・平手で始める', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog(true, STORY)
      for (const label of ['手合割', '先手の名前']) {
        expect(screen.queryByLabelText(label)).not.toBeInTheDocument()
      }
      await user.click(button('相手を変える'))
      await user.click(screen.getByRole('button', { name: /フリ子/ }))
      expect(screen.getByTestId('cpu-profile')).toHaveTextContent('レベル 4・四間飛車・平手')
      await user.selectOptions(screen.getByLabelText('あなたの手番'), '後手')
      await user.type(screen.getByLabelText('あなたの名前'), '山田')
      await user.click(button('対局を始める'))
      expect(onStart).toHaveBeenCalledWith({
        ...STORY,
        cpu: { ...STORY.cpu, character: 'furiko', side: 'gote', humanName: '山田' }
      })
    })

    it('手番の選び方に合わせて説明が変わる', async () => {
      const user = userEvent.setup()
      renderDialog(true, STORY)
      expect(screen.getByText(/振り駒で先手と後手を決めます/)).toBeInTheDocument()
      await user.selectOptions(screen.getByLabelText('あなたの手番'), '後手')
      expect(screen.getByText(/CPU が先手で、最初に指します/)).toBeInTheDocument()
    })
  })

  describe('ストーリーの縛り', () => {
    it('全員に勝つまでは選べず、開く条件を知らせる。持ち時間は、いつも選べない', () => {
      renderDialog(true, STORY, winsUpTo(19))
      expect(screen.getByRole('region', { name: 'ミッション' })).toHaveTextContent('平手で勝つ')
      expect(screen.getByText(/全員に勝つと、早指しと駒落ちの縛りが開きます/)).toBeVisible()
      expect(screen.queryByRole('radio')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('秒読み')).not.toBeInTheDocument()
    })

    it('縛りを選ぶと、相手のレベルに合う条件と、手番のない設定になる', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog(true, STORY)
      await user.click(screen.getByRole('radio', { name: '駒落ち' }))
      const mission = screen.getByRole('region', { name: 'ミッション' })
      expect(mission).toHaveTextContent('四枚落ちで勝つ')
      expect(mission).toHaveTextContent('待ったを使えません')
      expect(mission).toHaveTextContent('駒落ちのバッジ 0 / 37 人')
      for (const label of ['あなたの手番', '駒を落とす側', '手合割']) {
        expect(screen.queryByLabelText(label)).not.toBeInTheDocument()
      }
      await user.click(button('対局を始める'))
      expect(onStart.mock.calls[0][0]).toMatchObject({
        challenge: 'handicap',
        cpu: { character: 'fuuta' }
      })
    })

    it('バッジが 2 つそろった人物がいなければ、達人は押せず、開く条件を出す', () => {
      renderDialog(true, STORY)
      expect(screen.getByRole('radio', { name: '達人' })).toBeDisabled()
      expect(screen.getByText(/1 人に早指しと駒落ちのバッジがそろうと/)).toBeVisible()
      expect(screen.queryByText(/鬼|名人/)).not.toBeInTheDocument()
    })

    it('達人を選ぶと、挑める相手になり、条件と達成したレベルを出す。その先は名前を伏せる', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog(true, STORY, undefined, {
        komorebi: { quick: ['miharu'], handicap: ['miharu'] }
      })
      await user.click(screen.getByRole('radio', { name: '達人' }))
      const mission = screen.getByRole('region', { name: 'ミッション' })
      expect(mission).toHaveTextContent('1 手 30 秒以内で、考慮時間はありません')
      expect(mission).toHaveTextContent('達人を達成したレベル 0 / 20')
      expect(mission).toHaveTextContent('Coming soon')
      expect(mission).not.toHaveTextContent(/鬼|名人/)
      await user.click(button('対局を始める'))
      expect(onStart.mock.calls[0][0]).toMatchObject({
        challenge: 'master',
        cpu: { character: 'miharu' }
      })
    })
  })

  describe('対 CPU 戦', () => {
    it('勝った相手だけから選び、手合割も選べる。ストーリーの相手は変えない', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog(true, VS_CPU, winsUpTo(4))
      await user.click(button('相手を変える'))
      expect(screen.queryByRole('button', { name: /ヤグラ先生/ })).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: /ギンタ/ }))
      expect(screen.getByTestId('cpu-profile')).toHaveTextContent('レベル 4・棒銀')
      expect(screen.getByTestId('cpu-profile')).not.toHaveTextContent('平手')
      await user.selectOptions(screen.getByLabelText('手合割'), '香落ち')
      await user.click(button('対局を始める'))
      expect(onStart).toHaveBeenCalledWith({
        ...VS_CPU,
        handicap: 'lance',
        cpu: { ...VS_CPU.cpu, practice: 'ginta' }
      })
    })
  })

  describe.each([
    ['対 CPU 戦', 'その相手と対局できます'],
    ['観戦', 'CPU どうしの対局を見られます']
  ])('%s: まだだれにも勝っていないとき', (title, text) => {
    const settings = title === '観戦' ? WATCH : VS_CPU

    it('始められず、ストーリーへ案内する', async () => {
      const { onStart, onBack, onChooseStory } = renderDialog(true, settings, {})
      expect(screen.getByRole('dialog', { name: title })).toHaveTextContent(text)
      expect(screen.queryByRole('button', { name: /を始める$/ })).not.toBeInTheDocument()
      fireEvent.keyDown(document.body, { key: 'Enter' })
      expect(onStart).not.toHaveBeenCalled()
      await userEvent.click(button('ストーリーへ'))
      expect(onChooseStory).toHaveBeenCalledOnce()
      await userEvent.click(button('戻る'))
      expect(onBack).toHaveBeenCalledOnce()
    })
  })

  describe('観戦', () => {
    it('先手と後手の人物と速さを選ぶ。手合割・持ち時間・手番・名前は出さない', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog(true, WATCH)
      for (const label of ['手合割', '持ち時間', 'あなたの手番', 'あなたの名前', '先手の名前']) {
        expect(screen.queryByLabelText(label)).not.toBeInTheDocument()
      }
      expect(screen.getByRole('radio', { name: 'ふつう（1.5 秒）' })).toBeChecked()
      await user.selectOptions(screen.getByLabelText('先手の相手'), 'ヤグラ先生（レベル 18・矢倉）')
      await user.selectOptions(screen.getByLabelText('後手の相手'), 'ギンタ（レベル 4・棒銀）')
      await user.click(screen.getByRole('radio', { name: 'ゆっくり（3 秒）' }))
      await user.click(button('観戦を始める'))
      expect(onStart).toHaveBeenCalledWith({
        ...WATCH,
        watch: { sente: { character: 'yagura' }, gote: { character: 'ginta' }, speed: 'slow' }
      })
    })
  })
})

describe('GameStartDialog の CPU の相手', () => {
  const settings = STORY
  const profile = () => screen.queryByTestId('cpu-profile')

  const pick = async (name: RegExp) => {
    await userEvent.click(button('相手を変える'))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }))
  }

  it('人物を選ぶと、絵・名前・本来のレベルと戦法・平手・ひとことを出す', async () => {
    renderDialog(true, settings)
    await pick(/ヤグラ先生/)
    expect(profile()).toHaveTextContent(
      `ヤグラ先生レベル 18・矢倉・平手${KOMOREBI_TEXT.characters.yagura.choice}`
    )
    expect(profile()!.querySelector('img')).toHaveAttribute('aria-hidden', 'true')
  })

  it('一覧は選んだ人物を示し、「戻る」と Esc では変えずに戻る。Enter で対局を始めない', async () => {
    const { onStart, onBack } = renderDialog(true, settings)
    await pick(/クマ吉/)
    await userEvent.click(button('相手を変える'))
    expect(screen.getByRole('dialog', { name: '相手を選ぶ' })).toBeInTheDocument()
    expect(screen.getByRole('button', { pressed: true })).toHaveTextContent('クマ吉レベル 9')
    await userEvent.click(button('戻る'))
    expect(profile()).toHaveTextContent('クマ吉')
    await userEvent.click(button('相手を変える'))
    fireEvent.keyDown(document.body, { key: 'Enter' })
    await userEvent.keyboard('{Escape}')
    expect(profile()).toHaveTextContent('クマ吉')
    expect(onStart).not.toHaveBeenCalled()
    expect(onBack).not.toHaveBeenCalled()
  })

  it('「おまかせ」では、だれが来るかを伏せる', async () => {
    renderDialog(true, settings)
    expect(profile()).toHaveTextContent('だれが来るかは、始まってからのお楽しみ')
    expect(profile()!.querySelector('img')).not.toBeInTheDocument()
    await pick(/ヤグラ先生/)
    expect(profile()).toHaveTextContent('ヤグラ先生')
    await pick(/おまかせ/)
    expect(profile()).not.toHaveTextContent('ヤグラ先生')
  })

  it('対人戦と観戦では出さない', () => {
    renderDialog(true, SETTINGS)
    renderDialog(true, WATCH)
    expect(profile()).not.toBeInTheDocument()
  })
})
