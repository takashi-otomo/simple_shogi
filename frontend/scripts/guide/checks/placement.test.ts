import { describe, expect, it } from 'vitest'
import { runChecks } from './index'
import { box, makeContext, text } from './fixtures'

const layer1 = (context: ReturnType<typeof makeContext>) =>
  runChecks(context).filter((f) =>
    [
      'outside',
      'badge-covers-text',
      'frame-covers-text',
      'adjust-stale',
      'adjust-unneeded'
    ].includes(f.check)
  )

describe('層 1: 配置', () => {
  it('問題がなければ指摘なし', () => {
    expect(layer1(makeContext([box(400, 300, 120, 40, 1)]))).toEqual([])
  })

  it('outside: 赤枠が画面の外にはみ出したら警告する', () => {
    expect(layer1(makeContext([box(1400, 300, 50, 40, 1)]))).toEqual([
      expect.objectContaining({
        check: 'outside',
        level: 'warning',
        label: 1,
        message: expect.stringMatching(/画面の外/)
      })
    ])
  })

  it('badge-covers-text: 丸数字が文字にかかったら、その文字を添えて警告する', () => {
    // 丸数字は枠の左上の角（範囲 383〜409）に置かれる。文字は枠の線（294 から）より上
    const context = makeContext([box(400, 300, 120, 40, 1)], {
      texts: [text('先手の番です', 380, 282, 470, 293)]
    })
    expect(layer1(context)).toEqual([
      expect.objectContaining({
        check: 'badge-covers-text',
        label: 1,
        message: expect.stringMatching(/丸数字 1 が文字「先手の番です」/)
      })
    ])
  })

  it('badge-covers-text: 縁にわずかに触れるだけ（2px 未満）なら警告しない', () => {
    const context = makeContext([box(400, 300, 120, 40, 1)], {
      texts: [text('将', 360, 290, 384, 305)]
    })
    expect(layer1(context)).toEqual([])
  })

  it('長い文字は 20 文字で切って添える', () => {
    const context = makeContext([box(400, 300, 120, 40, 1)], {
      texts: [text('あ'.repeat(30), 380, 282, 470, 293)]
    })
    expect(layer1(context)[0].message).toContain(`「${'あ'.repeat(20)}…」`)
  })

  it('frame-covers-text: 赤枠の線が文字にかかったら警告する', () => {
    const context = makeContext([box(400, 300, 120, 40, 1)], {
      texts: [text('7六', 380, 320, 398, 336)]
    })
    expect(layer1(context)).toEqual([
      expect.objectContaining({
        check: 'frame-covers-text',
        label: 1,
        message: expect.stringMatching(/番号 1 の赤枠が文字「7六」/)
      })
    ])
  })

  it('frame-covers-text: 隣り合うマスの駒の字に線がかからなければ警告しない', () => {
    const context = makeContext([box(100, 100, 50, 50, 1), box(154, 100, 50, 50, 2)], {
      texts: [text('角', 113, 113, 137, 137), text('歩', 167, 113, 191, 137)]
    })
    expect(layer1(context).filter((f) => f.check === 'frame-covers-text')).toEqual([])
  })

  it('adjust-stale / adjust-unneeded: 調整の判定の結果を指摘にする', () => {
    const context = makeContext([box(400, 300, 120, 40, 1), box(700, 300, 120, 40, 2)], {
      adjust: {
        stale: [{ label: 1, message: '番号 1 の adjust は、要素の大きさが違います' }],
        unneeded: [2]
      }
    })
    expect(layer1(context)).toEqual([
      expect.objectContaining({
        check: 'adjust-stale',
        label: 1,
        message: '番号 1 の adjust は、要素の大きさが違います'
      }),
      expect.objectContaining({
        check: 'adjust-unneeded',
        label: 2,
        message: expect.stringMatching(/番号 2 の adjust は不要です/)
      })
    ])
  })
})
