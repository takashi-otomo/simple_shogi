import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { KOMOREBI_TEXT } from '../presentation/stories/komorebi'
import { GameResultDialog, type GameResultDialogProps } from './GameResultDialog'

function renderDialog(overrides: Partial<GameResultDialogProps> = {}) {
  const props: GameResultDialogProps = {
    open: true,
    winner: 'sente',
    endReason: 'checkmate',
    totalMoves: 87,
    elapsedSeconds: 2385,
    senteSeconds: 1258,
    goteSeconds: 1127,
    onViewBoard: vi.fn(),
    onNewGame: vi.fn(),
    ...overrides
  }
  render(<GameResultDialog {...props} />)
  return props
}

const button = (name: string) => screen.getByRole('button', { name })

describe('GameResultDialog', () => {
  it('記録が残る対局だけ「この一手を見る」を出す', async () => {
    const onViewKeyMove = vi.fn()
    renderDialog({ onViewKeyMove })
    await userEvent.click(button('この一手を見る'))
    expect(onViewKeyMove).toHaveBeenCalledOnce()
    cleanup()
    renderDialog()
    expect(screen.queryByRole('button', { name: 'この一手を見る' })).not.toBeInTheDocument()
  })

  it('open=false なら表示しない', () => {
    renderDialog({ open: false })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each([
    ['sente', 'checkmate', '先手の勝ち', '後手の玉が詰みました。'],
    ['gote', 'checkmate', '後手の勝ち', '先手の王が詰みました。'],
    ['sente', 'resign', '先手の勝ち', '後手が投了しました。'],
    ['gote', 'resign', '後手の勝ち', '先手が投了しました。'],
    ['sente', 'noMoves', '先手の勝ち', '後手の指せる手がなくなりました。']
  ] as const)('%s・%s のタイトルと本文', (winner, endReason, title, body) => {
    renderDialog({ winner, endReason })
    const dialog = screen.getByRole('dialog', { name: title })
    expect(dialog).toHaveTextContent(`${body}結果を対局履歴に保存しました。`)
  })

  it('千日手は引き分けとして表示する', () => {
    renderDialog({ winner: null, endReason: 'repetition' })
    const dialog = screen.getByRole('dialog', { name: '引き分け' })
    expect(dialog).toHaveTextContent(
      '同じ局面が4回現れたため、千日手で引き分けになりました。結果を対局履歴に保存しました。'
    )
  })

  it.each([
    ['sente', '先手の勝ち', '後手'],
    ['gote', '後手の勝ち', '先手']
  ] as const)('連続王手の千日手は %s の勝ちとして表示する', (winner, title, loser) => {
    renderDialog({ winner, endReason: 'perpetualCheck' })
    const dialog = screen.getByRole('dialog', { name: title })
    expect(dialog).toHaveTextContent(
      `${loser}が連続王手の千日手を指したため、反則負けになりました。結果を対局履歴に保存しました。`
    )
  })

  it.each([
    ['sente', '先手の勝ち', '後手'],
    ['gote', '後手の勝ち', '先手']
  ] as const)('時間切れは %s の勝ちとして表示する', (winner, title, loser) => {
    renderDialog({ winner, endReason: 'timeout' })
    const dialog = screen.getByRole('dialog', { name: title })
    expect(dialog).toHaveTextContent(
      `${loser}の持ち時間が切れました。結果を対局履歴に保存しました。`
    )
  })

  it('対局者名があれば、勝者と負けた側に添える', () => {
    renderDialog({
      winner: 'sente',
      endReason: 'timeout',
      players: { sente: '山田', gote: '佐藤' }
    })
    const dialog = screen.getByRole('dialog', { name: '先手（山田）の勝ち' })
    expect(dialog).toHaveTextContent('後手（佐藤）の持ち時間が切れました。')
  })

  it('名前が空の側は「先手」「後手」のまま', () => {
    renderDialog({ winner: 'gote', endReason: 'resign', players: { sente: '山田', gote: ' ' } })
    const dialog = screen.getByRole('dialog', { name: '後手の勝ち' })
    expect(dialog).toHaveTextContent('先手（山田）が投了しました。')
  })

  it.each([
    ['87手', '手数'],
    ['39分45秒', '対局時間'],
    ['20:58', '先手の使用時間'],
    ['18:47', '後手の使用時間']
  ])('統計 %s（%s）を表示する', (value, label) => {
    renderDialog()
    expect(screen.getByText(value)).toBeInTheDocument()
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('開いたら「新しい対局を始める」にフォーカスする', () => {
    renderDialog()
    expect(button('新しい対局を始める')).toHaveFocus()
  })

  it('「盤面を見る」で onViewBoard を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.click(button('盤面を見る'))
    expect(props.onViewBoard).toHaveBeenCalledTimes(1)
    expect(props.onNewGame).not.toHaveBeenCalled()
  })

  it('「新しい対局を始める」で onNewGame を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.click(button('新しい対局を始める'))
    expect(props.onNewGame).toHaveBeenCalledTimes(1)
    expect(props.onViewBoard).not.toHaveBeenCalled()
  })

  it('再戦できるときだけ「もう一度対局する」を出し、開いたらフォーカスする', async () => {
    const onRematch = vi.fn()
    const props = renderDialog({ onRematch })
    expect(button('もう一度対局する')).toHaveFocus()
    await userEvent.click(button('もう一度対局する'))
    expect(onRematch).toHaveBeenCalledOnce()
    expect(props.onNewGame).not.toHaveBeenCalled()
    cleanup()
    renderDialog()
    expect(screen.queryByRole('button', { name: 'もう一度対局する' })).not.toBeInTheDocument()
  })

  it('Esc で onViewBoard を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.keyboard('{Escape}')
    expect(props.onViewBoard).toHaveBeenCalledTimes(1)
    expect(props.onNewGame).not.toHaveBeenCalled()
  })

  it('観戦では、どちらが勝ったかだけを伝え、保存したとは書かない', () => {
    const seat = { level: 3, style: null } as const
    renderDialog({ winner: 'gote', cpu: { sente: seat, gote: seat } })
    const dialog = screen.getByRole('dialog', { name: '後手の勝ち' })
    expect(dialog).toHaveTextContent('先手の王が詰みました。')
    expect(dialog).not.toHaveTextContent('保存しました')
  })
})

describe('GameResultDialog の CPU のひとこと', () => {
  const cpu = {
    side: 'gote',
    level: 3,
    character: komorebiMember('yagura'),
    style: 'yagura'
  } as const
  const { win, lose, draw } = KOMOREBI_TEXT.characters.yagura

  it.each([
    ['gote', 'resign', win],
    ['sente', 'resign', lose],
    [null, 'repetition', draw]
  ] as const)('勝者 %s のひとことを、アバターと出す', (winner, endReason, text) => {
    renderDialog({ cpu, winner, endReason })
    const comment = screen.getByText(`ヤグラ先生「${text}」`)
    expect(comment.parentElement!.querySelector('img')).toHaveAttribute('aria-hidden', 'true')
  })

  it.each([
    ['人物なし', { ...cpu, character: null }],
    ['観戦', { sente: cpu, gote: cpu }],
    ['人どうし', null]
  ])('%sでは出さない', (_, value) => {
    renderDialog({ cpu: value })
    expect(screen.getByRole('dialog')).not.toHaveTextContent('「')
  })
})
