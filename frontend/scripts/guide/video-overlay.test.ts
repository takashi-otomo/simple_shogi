// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CURSOR_MOVE_MS, OVERLAY_SCRIPT } from './video-overlay'

type GuideWindow = Window & {
  __guideMoveCursor?: (x: number, y: number) => void
  __guideRipple?: (x: number, y: number) => void
}

const run = () => new Function(OVERLAY_SCRIPT)()

describe('OVERLAY_SCRIPT', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    const w = window as GuideWindow
    delete w.__guideMoveCursor
    delete w.__guideRipple
    if (!Element.prototype.animate) {
      Element.prototype.animate = vi.fn(() => ({ onfinish: null })) as never
    }
  })

  it('カーソル移動の時間は 600ms', () => {
    expect(CURSOR_MOVE_MS).toBe(600)
  })

  it('評価すると関数ができ、カーソルが 1 つ置かれる', () => {
    run()
    const w = window as GuideWindow
    expect(typeof w.__guideMoveCursor).toBe('function')
    expect(typeof w.__guideRipple).toBe('function')
    expect(document.querySelectorAll('[data-guide-cursor]')).toHaveLength(1)
  })

  it('2 回評価しても要素は 1 つ', () => {
    run()
    run()
    expect(document.querySelectorAll('[data-guide-cursor]')).toHaveLength(1)
  })

  it('カーソル移動で位置が変わる', () => {
    run()
    ;(window as GuideWindow).__guideMoveCursor?.(100, 200)
    const cursor = document.querySelector<HTMLElement>('[data-guide-cursor]')
    expect(cursor?.style.transform).toContain('100px')
    expect(cursor?.style.transform).toContain('200px')
  })

  it('波紋を出すと要素が増える', () => {
    run()
    ;(window as GuideWindow).__guideRipple?.(10, 20)
    expect(document.querySelectorAll('[data-guide-ripple]')).toHaveLength(1)
  })
})
