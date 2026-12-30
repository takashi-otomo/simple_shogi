import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CpuWatch } from './application/cpuWatch'
import { createGameSession, gameSessionReducer } from './application/gameSession'
import { listLegalMoves } from './domain/cpu/legalMoves'
import { renderApp } from './test/renderApp'
import { komorebiMember } from './domain/cpu/stories/komorebi'

const watch: CpuWatch = {
  sente: { level: 2, character: komorebiMember('ginta'), style: 'bougin' },
  gote: { level: 8, character: komorebiMember('yagura'), style: 'yagura' }
}
const button = (name: string) => screen.getByRole('button', { name })
const session = () => gameSessionReducer(createGameSession(), { type: 'START', cpu: watch })
// CPU の思考は動かさない
const services = { cpu: { choose: () => new Promise<never>(() => {}) } }

describe('観戦の画面', () => {
  afterEach(() => void vi.useRealTimers())

  it('先手を手前にし、両方のレベルと観戦の操作を出す。投了と待ったは使えない', () => {
    renderApp({ initialSession: session(), services })
    const board = screen.getByRole('grid', { name: '将棋盤' })
    expect(within(board).getAllByRole('button')[0]).toHaveAccessibleName('９一 後手の香')
    expect(screen.getByText('ギンタ（レベル 2）')).toBeInTheDocument()
    expect(screen.getByText('ヤグラ先生（レベル 8）')).toBeInTheDocument()
    expect(screen.getByText('先手の番です')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '投了' })).not.toBeInTheDocument()
    expect(button('待った')).toBeDisabled()
    expect(button('1手進める')).toBeDisabled()
    fireEvent.click(button('一時停止'))
    expect(button('再開')).toBeInTheDocument()
    expect(button('1手進める')).toBeEnabled()
    expect(screen.getByRole('combobox', { name: '速さ' })).toHaveValue('normal')
  })

  it('「観戦を終える」で、記録に残さず対局前に戻る', () => {
    localStorage.setItem('shogi_game_settings_v1', JSON.stringify({ opponent: 'watch' }))
    renderApp({ initialSession: session(), services })
    fireEvent.click(button('観戦を終える'))
    expect(screen.getByRole('dialog', { name: '観戦' })).toBeInTheDocument()
    expect(screen.getByText('対局前です')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '一時停止' })).not.toBeInTheDocument()
  })

  it('256手で打ち切ると知らせ、新しい対局を始められる', async () => {
    vi.useFakeTimers()
    const start = session()
    const move = listLegalMoves(start.game.position)[0]
    const entry = gameSessionReducer(start, {
      type: 'CPU_MOVE',
      game: start.game,
      command: move,
      fallback: false
    }).game.kifu[0]
    const initialSession = { ...start, game: { ...start.game, kifu: Array(255).fill(entry) } }
    const choose = () => Promise.resolve(move)
    renderApp({ initialSession, services: { cpu: { choose } } })
    await act(() => vi.advanceTimersByTimeAsync(1500))
    expect(screen.getByText('手数の上限で終わりました')).toBeInTheDocument()
    expect(screen.getByText('256手に達したので観戦を終えました。')).toBeInTheDocument()
    expect(button('新しい対局を始める')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '一時停止' })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
