import { describe, expect, it } from 'vitest'
import type { GuideVideo } from '../../src/guide/types'
import {
  buildCaptionHtml,
  CAPTION_BOTTOM_LIMIT_PX,
  CAPTION_DESIGN,
  CAPTION_GAP_PX,
  CAPTION_STYLE,
  captionIntervals,
  captionLineCount,
  captionPlacement,
  captionTop
} from './caption'
import { TELOP_STYLE } from './telop'
import type { TimelineStep } from './video-manifest'

describe('CAPTION_STYLE と CAPTION_DESIGN', () => {
  it('YouTube の字幕に近い見た目（黒い半透明の背景に白い文字、24px、行間 1.5、行ごとの背景）', () => {
    expect(CAPTION_STYLE.background).toBe('rgba(8, 8, 8, 0.75)')
    expect(CAPTION_STYLE.color).toBe('#ffffff')
    expect(CAPTION_STYLE.fontWeight).toBe(500)
    expect(CAPTION_STYLE.fontSizePx).toBe(24)
    expect(CAPTION_STYLE.lineHeight).toBe(1.5)
    expect(CAPTION_STYLE.padding).toBe('2px 8px')
    expect(CAPTION_STYLE.borderRadiusPx).toBe(2)
    expect(CAPTION_STYLE.fontFamily).toBe(TELOP_STYLE.fontFamily)
  })

  it('盤との間隔は 12px、下端の限界は 730px', () => {
    expect(CAPTION_GAP_PX).toBe(12)
    expect(CAPTION_BOTTOM_LIMIT_PX).toBe(730)
  })

  it('決まりには版 2 と、見た目・間隔・下端の限界を含む', () => {
    expect(CAPTION_DESIGN.version).toBe(2)
    expect(Object.keys(CAPTION_DESIGN).sort()).toEqual(
      ['bottomLimitPx', 'gapPx', 'style', 'version'].sort()
    )
  })
})

describe('buildCaptionHtml', () => {
  const html = buildCaptionHtml('歩は 1 マス前に進めます', 640)

  it('背景は透明で、幅を指定の値にし、文節で改行する。背景は行ごとに文字の幅だけ付ける', () => {
    expect(html).toContain('box-decoration-break: clone')
    expect(html).toContain('display: inline')
    expect(html).toContain('background: transparent')
    expect(html).toContain('width: 640px')
    expect(html).toContain('word-break: auto-phrase')
    expect(html).toContain('text-align: center')
  })

  it('見た目の値を含み、本文は #caption の中の #caption-text に入る（HTML はエスケープする）', () => {
    expect(html).toContain('rgba(8, 8, 8, 0.75)')
    expect(html).toContain('#ffffff')
    expect(html).toContain('font-size: 24px')
    expect(html).toContain('line-height: 1.5')
    expect(html).toContain('padding: 2px 8px')
    expect(html).toContain('border-radius: 2px')
    expect(html).toContain('<span id="caption-text">歩は 1 マス前に進めます</span>')
    expect(buildCaptionHtml('<b>&', 640)).toContain('&lt;b&gt;&amp;')
  })
})

describe('captionPlacement', () => {
  // 盤は x 340〜940（幅 600、中央 640）、下端 600
  const board = { x: 340, width: 600, bottom: 600 }

  it('上端は盤の下端 + 12、x は盤の中央にそろえる', () => {
    expect(captionTop(600)).toBe(612)
    expect(captionPlacement({ width: 600, height: 80 }, board, '文')).toEqual({ x: 340, y: 612 })
    expect(captionPlacement({ width: 500, height: 80 }, { ...board, x: 100 }, '文')).toEqual({
      x: 150,
      y: 612
    })
  })

  it('小数の盤でも位置は整数の画素に丸める', () => {
    const { x, y } = captionPlacement(
      { width: 601, height: 80 },
      { x: 340.2, width: 600.4, bottom: 600.4 },
      '文'
    )
    expect(Number.isInteger(x)).toBe(true)
    expect(Number.isInteger(y)).toBe(true)
  })

  it('下端がちょうど 730px なら置ける。超えれば文と理由が分かるエラー', () => {
    expect(() => captionPlacement({ width: 600, height: 118 }, board, '文')).not.toThrow()
    expect(() => captionPlacement({ width: 600, height: 119 }, board, '歩は前へ')).toThrow(
      /歩は前へ.*731.*730/
    )
  })
})

describe('captionLineCount', () => {
  it('高さ（行の高さ 24 × 1.5）から行数を数える', () => {
    expect(captionLineCount(36)).toBe(1)
    expect(captionLineCount(72)).toBe(2)
    expect(captionLineCount(108)).toBe(3)
  })
})

describe('captionIntervals', () => {
  const step = (chapter: number, index: number, startMs: number): TimelineStep => ({
    chapter,
    index,
    startMs,
    actionMs: startMs
  })
  const video: GuideVideo = {
    id: 'v',
    title: 'v',
    scenario: 'start',
    poster: 'p',
    chapters: [
      {
        title: 'a',
        steps: [
          { action: { type: 'press', key: 'a' }, narration: 'あ' },
          { action: { type: 'press', key: 'b' } }
        ]
      },
      { title: 'b', steps: [{ action: { type: 'press', key: 'c' }, narration: 'い' }] }
    ]
  }
  const timeline = [step(0, 0, 1000), step(0, 1, 3000), step(1, 0, 5000)]

  it('字幕の文がある手順だけ、字幕（VTT）と同じ開始・終わりの秒で返す', () => {
    expect(captionIntervals(video, { chapters: [], steps: timeline }, 9)).toEqual([
      { text: 'あ', startSeconds: 1, endSeconds: 3 },
      { text: 'い', startSeconds: 5, endSeconds: 9 }
    ])
  })
})
