import { describe, expect, it } from 'vitest'
import { revealOffset } from './revealOffset'

describe('revealOffset', () => {
  it('図も説明も見えていれば、動かさない', () => {
    expect(revealOffset({ picture: 20, frame: 60, bubble: -80, guide: -30 })).toBe(0)
  })

  it('下が隠れていれば、必要な分だけ下へ動かす', () => {
    expect(revealOffset({ picture: 200, frame: 240, bubble: 50, guide: 100 })).toBe(100)
  })

  it('図の上が隠れていれば、上へ戻す', () => {
    expect(revealOffset({ picture: -120, frame: -60, bubble: -400, guide: -350 })).toBe(-120)
  })

  it('図の全体が入らなければ、説明している枠から下を見せる', () => {
    expect(revealOffset({ picture: 10, frame: 60, bubble: 0, guide: 50 })).toBe(50)
    // ボタンだけが入らないときも、枠を切らない
    expect(revealOffset({ picture: 10, frame: 40, bubble: 0, guide: 50 })).toBe(40)
  })

  it('図の全体が入らず、上に隠れていれば、説明の下端にそろうまで戻す', () => {
    expect(revealOffset({ picture: -260, frame: -121, bubble: -300, guide: -227 })).toBe(-227)
  })

  it('枠と吹き出しが一緒に入らなければ、説明とボタンを見せる', () => {
    expect(revealOffset({ picture: 10, frame: 40, bubble: 200, guide: 250 })).toBe(250)
  })
})
