import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { GameSettings } from '../domain/settings/types'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import { KOMOREBI_TEXT } from '../presentation/stories/komorebi'
import { GameStartDialog } from './GameStartDialog'

const SETTINGS: GameSettings = {
  ...DEFAULT_SETTINGS,
  players: { sente: '', gote: '' },
  timeControl: { mainSeconds: 0, byoyomiSeconds: 0 }
}

function renderDialog(open = true, settings: GameSettings = SETTINGS) {
  const onStart = vi.fn()
  const onCancel = vi.fn()
  const view = render(
    <GameStartDialog open={open} settings={settings} onStart={onStart} onCancel={onCancel} />
  )
  return { onStart, onCancel, view }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('GameStartDialog', () => {
  it('open=false なら表示しない', () => {
    renderDialog(false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('タイトルと本文を表示する', () => {
    renderDialog()
    const dialog = screen.getByRole('dialog', { name: '対局を始めますか？' })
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

  it('キャンセルと対局を始めるボタンがあり、対局を始めるにフォーカスする', () => {
    renderDialog()
    expect(button('キャンセル')).toBeInTheDocument()
    expect(button('対局を始める')).toHaveFocus()
  })

  it('「対局を始める」で onStart を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    await user.click(button('対局を始める'))
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onStart).toHaveBeenCalledWith(SETTINGS)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('「キャンセル」で onCancel を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    await user.click(button('キャンセル'))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
  })

  it('Enter で onStart を 1 回だけ呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    await user.keyboard('{Enter}')
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('ボタン以外にフォーカスがあるときの Enter でも onStart を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    button('対局を始める').blur()
    await user.keyboard('{Enter}')
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('キャンセルにフォーカスがあるときの Enter は onCancel だけを呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    button('キャンセル').focus()
    await user.keyboard('{Enter}')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
  })

  it('Esc で onCancel を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledTimes(1)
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
        ...DEFAULT_SETTINGS,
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
        <GameStartDialog open={false} settings={SETTINGS} onStart={vi.fn()} onCancel={vi.fn()} />
      )
      view.rerender(
        <GameStartDialog open settings={SETTINGS} onStart={vi.fn()} onCancel={vi.fn()} />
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

    it('CPU とは、手番の代わりに駒を落とす側を選ぶ', async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog(true, { ...SETTINGS, opponent: 'cpu', handicap: 'two' })
      expect(screen.queryByLabelText('あなたの手番')).not.toBeInTheDocument()
      expect(screen.getByText(/CPU が飛車と角を落とし、先に指します/)).toBeInTheDocument()
      // 飛車も角もない CPU では、それを使う人物を選べない
      await user.click(button('相手を変える'))
      expect(screen.getByRole('button', { name: /フウタ/ })).toBeEnabled()
      for (const name of [/ナオ/, /カクロウ/, /ギンタ/]) {
        expect(screen.getByRole('button', { name })).toBeDisabled()
      }
      await user.click(button('戻る'))

      await user.selectOptions(screen.getByLabelText('駒を落とす側'), 'あなた')
      expect(screen.getByText(/あなたが飛車と角を落とし、先に指します/)).toBeInTheDocument()
      await user.click(button('対局を始める'))
      expect(onStart.mock.calls[0][0].cpu.handicapSide).toBe('human')
    })
  })

  describe('CPU と対局', () => {
    const chooseCpu = async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog()
      await user.click(screen.getByRole('radio', { name: 'CPU' }))
      return { user, onStart }
    }

    it('最初は「人」を選んでいて、CPU の欄は出さない', () => {
      renderDialog()
      expect(screen.getByRole('radio', { name: '人' })).toBeChecked()
      expect(screen.queryByRole('radio', { name: 'レベル 1' })).not.toBeInTheDocument()
    })

    it('CPU を選ぶと、人物・20 レベルの強さ・手番・名前を選べる', async () => {
      const { user, onStart } = await chooseCpu()
      expect(screen.getAllByRole('radio', { name: /^レベル/ })).toHaveLength(20)
      expect(screen.queryByLabelText('先手の名前')).not.toBeInTheDocument()

      await user.click(button('相手を変える'))
      await user.click(screen.getByRole('button', { name: /フリ子/ }))
      expect(screen.getByRole('radio', { name: 'レベル 4' })).toBeChecked()
      await user.click(screen.getByRole('radio', { name: 'レベル 8' }))
      await user.selectOptions(screen.getByLabelText('あなたの手番'), '後手')
      await user.type(screen.getByLabelText('あなたの名前'), '山田')
      await user.click(screen.getByRole('button', { name: '対局を始める' }))
      expect(onStart).toHaveBeenCalledWith({
        ...DEFAULT_SETTINGS,
        opponent: 'cpu',
        cpu: {
          level: 8,
          character: 'furiko',
          side: 'gote',
          handicapSide: 'cpu',
          humanName: '山田'
        }
      })
    })

    it('選んだレベルが、どんな相手かを出す', async () => {
      const { user } = await chooseCpu()
      await user.click(button('相手を変える'))
      await user.click(screen.getByRole('button', { name: /ギンタ/ }))
      expect(screen.getByRole('status')).toHaveTextContent('金銀は守るが、桂香を落とす')
      await user.click(screen.getByRole('radio', { name: 'レベル 10' }))
      expect(screen.getByRole('status')).toHaveTextContent('5手先まで読む')
    })

    it('手番の選び方に合わせて説明が変わる', async () => {
      const { user } = await chooseCpu()
      expect(screen.getByText(/振り駒で先手と後手を決めます/)).toBeInTheDocument()
      await user.selectOptions(screen.getByLabelText('あなたの手番'), '後手')
      expect(screen.getByText(/CPU が先手で、最初に指します/)).toBeInTheDocument()
    })
  })

  describe('CPU どうし（観戦）', () => {
    const chooseWatch = async () => {
      const user = userEvent.setup()
      const { onStart } = renderDialog()
      await user.click(screen.getByRole('radio', { name: 'CPU どうし（観戦）' }))
      return { user, onStart }
    }

    it('先手と後手の強さ・人物と速さを選ぶ。手合割・持ち時間・手番・名前は出さない', async () => {
      const { user, onStart } = await chooseWatch()
      for (const label of ['手合割', '持ち時間', 'あなたの手番', 'あなたの名前', '先手の名前']) {
        expect(screen.queryByLabelText(label)).not.toBeInTheDocument()
      }
      expect(screen.getByRole('radio', { name: 'ふつう（1.5 秒）' })).toBeChecked()

      expect(screen.getByLabelText('先手の強さ')).toBeDisabled()
      expect(screen.getByLabelText('先手の強さ')).toHaveDisplayValue('おまかせ')
      await user.selectOptions(screen.getByLabelText('先手の相手'), 'ヤグラ先生（矢倉）')
      expect(screen.getByLabelText('先手の強さ')).toHaveDisplayValue('レベル 7')
      await user.selectOptions(screen.getByLabelText('先手の強さ'), 'レベル 8')
      await user.selectOptions(screen.getByLabelText('後手の相手'), 'ギンタ（棒銀）')
      await user.selectOptions(screen.getByLabelText('後手の強さ'), 'レベル 2')
      await user.click(screen.getByRole('radio', { name: 'ゆっくり（3 秒）' }))
      await user.click(button('対局を始める'))
      expect(onStart).toHaveBeenCalledWith({
        ...DEFAULT_SETTINGS,
        opponent: 'watch',
        watch: {
          sente: { level: 8, character: 'yagura' },
          gote: { level: 2, character: 'ginta' },
          speed: 'slow'
        }
      })
    })
  })
})

describe('GameStartDialog の CPU の相手', () => {
  const settings: GameSettings = { ...SETTINGS, opponent: 'cpu' }
  const profile = () => screen.queryByTestId('cpu-profile')

  const pick = async (name: RegExp) => {
    await userEvent.click(button('相手を変える'))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }))
  }

  it('人物を選ぶと、絵・名前・本来のレベルと戦法・ひとことを出し、強さを合わせる', async () => {
    renderDialog(true, settings)
    await pick(/ヤグラ先生/)
    expect(profile()).toHaveTextContent(
      `ヤグラ先生レベル 7・矢倉${KOMOREBI_TEXT.characters.yagura.choice}`
    )
    expect(profile()!.querySelector('img')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('radio', { name: 'レベル 7' })).toBeChecked()
  })

  it('一覧は選んだ人物を示し、「戻る」と Esc では変えずに戻る。Enter で対局を始めない', async () => {
    const { onStart, onCancel } = renderDialog(true, settings)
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
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('「おまかせ」では、だれが来るかを伏せ、強さは来た相手のレベルになる', async () => {
    renderDialog(true, settings)
    expect(profile()).toHaveTextContent('だれが来るかは、始まってからのお楽しみ')
    expect(profile()!.querySelector('img')).not.toBeInTheDocument()
    await pick(/ヤグラ先生/)
    expect(screen.getByRole('radio', { name: 'レベル 7' })).toBeEnabled()
    await pick(/おまかせ/)
    expect(screen.getByRole('status')).toHaveTextContent('来た相手のレベルになります')
    for (const level of screen.getAllByRole('radio', { name: /^レベル/ })) {
      expect(level).toBeDisabled()
      expect(level).not.toBeChecked()
    }
  })

  it('駒落ちで得意の戦法を指せない人物は選べず、平手に戻すと元の人物になる', async () => {
    renderDialog(true, settings)
    await pick(/ヤグラ先生/)
    await userEvent.selectOptions(screen.getByLabelText('手合割'), '角落ち')
    expect(profile()).toHaveTextContent('おまかせ')
    await userEvent.click(button('相手を変える'))
    expect(screen.getByRole('button', { name: /ヤグラ先生/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /ギンタ/ })).toBeEnabled()
    await userEvent.click(button('戻る'))
    await userEvent.selectOptions(screen.getByLabelText('手合割'), '平手')
    expect(profile()).toHaveTextContent('ヤグラ先生')
  })

  it('人・観戦では出さない', async () => {
    renderDialog(true, settings)
    await userEvent.click(screen.getByRole('radio', { name: '人' }))
    expect(profile()).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'CPU どうし（観戦）' }))
    expect(profile()).not.toBeInTheDocument()
  })
})
