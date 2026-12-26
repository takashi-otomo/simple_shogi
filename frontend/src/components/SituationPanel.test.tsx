import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Evaluation, GameAnalysis } from '../domain/cpu/analysis'
import { replayMoveCodes } from '../domain/game/replay'
import { SituationPanel } from './SituationPanel'

const { positions } = replayMoveCodes(['7776', '3334'])

function setup(analysis?: GameAnalysis, step = 2, findsKeyMove = false) {
  const answers: { resolve(e: Evaluation): void; reject(e: Error): void; signal: AbortSignal }[] =
    []
  const analyze = vi.fn(
    (_: unknown, signal: AbortSignal) =>
      new Promise<Evaluation>((resolve, reject) => answers.push({ resolve, reject, signal }))
  )
  const onAnalyzed = vi.fn()
  const onSelect = vi.fn()
  const view = render(
    <SituationPanel
      positions={positions}
      analysis={analysis}
      analyst={{ analyze }}
      onAnalyzed={onAnalyzed}
      step={step}
      onSelect={onSelect}
      findsKeyMove={findsKeyMove}
    />
  )
  const start = () => userEvent.click(screen.getByRole('button', { name: '形勢を調べる' }))
  return { answers, analyze, onAnalyzed, onSelect, view, start }
}

const analysis = (...evaluations: Evaluation[]): GameAnalysis => ({ version: 1, evaluations })

describe('SituationPanel', () => {
  it('ボタンを押すまで調べない', () => {
    expect(setup().analyze).not.toHaveBeenCalled()
  })

  it('「この一手」から開くと、すぐに調べ始め、途中でやめられる', async () => {
    const { answers } = setup(undefined, 2, true)
    expect(screen.getByText('形勢を調べています（0 / 3）')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'やめる' }))
    expect(answers[0].signal.aborted).toBe(true)
  })

  it.each<[string, Evaluation[], string]>([
    [
      '大きく損をした手',
      [{ score: 0 }, { score: 0 }, { score: 900 }],
      '2手目で形勢が大きく動きました'
    ],
    ['詰みを逃した手', [{ score: 3000, mate: 'sente' }, { score: 0 }], '1手目に詰みがありました'],
    ['なし', [{ score: 0 }, { score: 0 }, { score: 0 }], '大きく動いた手はありません']
  ])('いちばん大きく動いた手を説明する（%s）', (_name, evaluations, text) => {
    const { analyze } = setup(analysis(...evaluations), 0, true)
    expect(screen.getByRole('status')).toHaveTextContent(text)
    expect(analyze).not.toHaveBeenCalled()
  })

  it('進み具合を出し、最後まで調べたら結果を渡す', async () => {
    const { answers, onAnalyzed, start } = setup()
    await start()
    expect(screen.getByText('形勢を調べています（0 / 3）')).toBeInTheDocument()
    await act(async () => answers[0].resolve({ score: 0 }))
    expect(screen.getByText('形勢を調べています（1 / 3）')).toBeInTheDocument()
    await act(async () => answers[1].resolve({ score: 10 }))
    await act(async () => answers[2].resolve({ score: 20 }))
    expect(onAnalyzed).toHaveBeenCalledWith(analysis({ score: 0 }, { score: 10 }, { score: 20 }))
  })

  it('「やめる」と、画面を閉じたときに計算を止める', async () => {
    const first = setup()
    await first.start()
    await userEvent.click(screen.getByRole('button', { name: 'やめる' }))
    expect(first.answers[0].signal.aborted).toBe(true)
    await act(async () => first.answers[0].reject(new Error('中止')))
    expect(screen.queryByRole('alert')).toBeNull()

    await first.start()
    first.view.unmount()
    expect(first.answers[1].signal.aborted).toBe(true)
  })

  it('失敗したら知らせ、もう一度試せる', async () => {
    const { answers, start, onAnalyzed } = setup()
    await start()
    await act(async () => answers[0].reject(new Error('動かない')))
    expect(screen.getByRole('alert')).toHaveTextContent('形勢を調べられませんでした')
    expect(screen.getByRole('button', { name: '形勢を調べる' })).toBeInTheDocument()
    expect(onAnalyzed).not.toHaveBeenCalled()
  })

  it('いまの手の形勢と、大きく動いた手を出し、押すとその手に移る', async () => {
    const { onSelect } = setup(analysis({ score: 0 }, { score: 0 }, { score: 1200 }))
    expect(screen.getByText('2手目: ▲ 大きく有利')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /形勢のグラフ/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '2手目' }))
    expect(onSelect).toHaveBeenCalledWith(2)
  })

  it('詰みを逃した手は、そう分かるように出す', () => {
    setup(analysis({ score: 3000, mate: 'sente' }, { score: 3000 }, { score: 3000 }), 0)
    expect(screen.getByText('0手目: ▲ の詰み')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1手目（詰みを逃した）' })).toBeInTheDocument()
  })
})
