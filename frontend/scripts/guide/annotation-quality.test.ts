import { describe, expect, it } from 'vitest'
import { layoutAnnotations } from './annotation-layout'
import { checkAnnotationQuality, type TextBox } from './annotation-quality'

const viewport = { width: 1440, height: 900 }
const box = (x: number, y: number, width: number, height: number, label: number) => ({
  x,
  y,
  width,
  height,
  label
})
const text = (
  value: string,
  left: number,
  top: number,
  right: number,
  bottom: number
): TextBox => ({
  text: value,
  left,
  top,
  right,
  bottom
})

function check(items: ReturnType<typeof box>[], texts: TextBox[] = []) {
  return checkAnnotationQuality(layoutAnnotations(items, viewport), viewport, texts)
}

describe('checkAnnotationQuality', () => {
  it('問題がなければ警告なし', () => {
    expect(check([box(400, 300, 120, 40, 1)])).toEqual([])
  })

  it('赤枠が画面の外にはみ出したら警告する', () => {
    const warnings = check([box(1400, 300, 50, 40, 1)])
    expect(warnings).toEqual([
      expect.objectContaining({
        kind: 'outside',
        label: 1,
        message: expect.stringMatching(/画面の外/)
      })
    ])
  })

  it('丸数字が画面の文字にかかったら、その文字を添えて警告する', () => {
    // 丸数字は枠の左上の角（中心 396, 296、範囲 283〜309）に置かれる。文字は枠の線（294 から）より上
    const warnings = check([box(400, 300, 120, 40, 1)], [text('先手の番です', 380, 282, 470, 293)])
    expect(warnings).toEqual([
      expect.objectContaining({
        kind: 'badge-covers-text',
        label: 1,
        text: '先手の番です',
        message: expect.stringMatching(/丸数字 1 が文字「先手の番です」/)
      })
    ])
  })

  it('丸数字の縁にわずかに触れるだけの文字（2px 未満）は警告しない', () => {
    // 丸数字の範囲は 383〜409。文字の右端が 384 なら重なりは 1px
    expect(check([box(400, 300, 120, 40, 1)], [text('将', 360, 290, 384, 305)])).toEqual([])
  })

  it('長い文字は 20 文字で切って添える', () => {
    const long = 'あ'.repeat(30)
    const [warning] = check([box(400, 300, 120, 40, 1)], [text(long, 380, 282, 470, 293)])
    expect(warning.kind === 'badge-covers-text' && warning.text).toBe(`${'あ'.repeat(20)}…`)
  })

  it('赤枠の線が文字にかかったら、その文字を添えて警告する', () => {
    // 枠の左の線（x 392〜399）が、左隣の文字にかかる
    const warnings = check([box(400, 300, 120, 40, 1)], [text('7六', 380, 320, 398, 336)])
    expect(warnings).toEqual([
      expect.objectContaining({
        kind: 'frame-covers-text',
        label: 1,
        text: '7六',
        message: expect.stringMatching(/番号 1 の赤枠が文字「7六」/)
      })
    ])
  })

  it('枠を要素の内側へ下げても、線が文字にかからなければ警告しない（盤の隣り合うマス）', () => {
    // 間隔 4px の隣り合うマス。駒の字はマスの中央にある
    const warnings = check(
      [box(100, 100, 50, 50, 1), box(154, 100, 50, 50, 2)],
      [text('角', 113, 113, 137, 137), text('歩', 167, 113, 191, 137)]
    )
    expect(warnings.filter((w) => w.kind === 'frame-covers-text')).toEqual([])
  })
})
