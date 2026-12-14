import type { Browser } from 'playwright'
import { describe, expect, it } from 'vitest'
import { GUIDE_TELOP_MAX_CHARS, GUIDE_VIDEO_SIZE, type GuideVideo } from '../../src/guide/types'
import {
  buildTelopHtml,
  renderTelopPng,
  TELOP_BOARD_GAP_PX,
  TELOP_SHADOW_PAD_PX,
  TELOP_STYLE,
  TELOP_SIDE_MARGIN_PX,
  TELOP_SUBTITLE_TOP_PX,
  telopIntervals,
  telopPlacement
} from './telop'
import type { TimelineStep } from './video-manifest'

const step = (chapter: number, index: number, startMs: number): TimelineStep => ({
  chapter,
  index,
  startMs,
  actionMs: startMs + 100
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
        { action: { type: 'press', key: 'Enter' } },
        { action: { type: 'press', key: 'Enter' }, telop: { text: '歩は 1 マス前' } }
      ]
    },
    {
      title: 'b',
      steps: [
        {
          action: { type: 'press', key: 'Enter' },
          telop: { text: '二つ進む', position: 'middle', steps: 2 }
        },
        { action: { type: 'press', key: 'Enter' } }
      ]
    }
  ]
}
// 手順は 0:0 → 0:1 → 1:0 → 1:1 の順
const timeline = [step(0, 0, 0), step(0, 1, 2000), step(1, 0, 5000), step(1, 1, 8000)]

describe('telopIntervals', () => {
  it('テロップのない動画は空', () => {
    const plain: GuideVideo = {
      ...video,
      chapters: [{ title: 'a', steps: [{ action: { type: 'press', key: 'Enter' } }] }]
    }
    expect(telopIntervals(plain, timeline, 10)).toEqual([])
  })

  it('開始は手順の startMs、終わりは steps 個あとの手順の startMs。既定は below-board・1 手順', () => {
    const [first] = telopIntervals(video, timeline, 10)
    expect(first).toEqual({
      text: '歩は 1 マス前',
      position: 'below-board',
      startSeconds: 2,
      endSeconds: 5
    })
  })

  it('チャプターをまたいで通しで数える', () => {
    const [, second] = telopIntervals(video, timeline, 10)
    // 1:0 から 2 手順あとは存在しない（1:1 の次がない）ので動画の長さまで
    expect(second).toEqual({
      text: '二つ進む',
      position: 'middle',
      startSeconds: 5,
      endSeconds: 10
    })
  })

  it('steps 個あとに手順があれば、その startMs で終わる', () => {
    const v: GuideVideo = {
      ...video,
      chapters: [
        {
          title: 'a',
          steps: [
            { action: { type: 'press', key: 'Enter' }, telop: { text: 'あ', steps: 2 } },
            { action: { type: 'press', key: 'Enter' } },
            { action: { type: 'press', key: 'Enter' } }
          ]
        }
      ]
    }
    const t = [step(0, 0, 1000), step(0, 1, 2000), step(0, 2, 4500)]
    expect(telopIntervals(v, t, 9)[0].endSeconds).toBe(4.5)
  })

  it('timeline の並びが順不同でも (chapter, index) 順で数える', () => {
    const shuffled = [timeline[3], timeline[0], timeline[2], timeline[1]]
    expect(telopIntervals(video, shuffled, 10)).toEqual(telopIntervals(video, timeline, 10))
  })
})

describe('telopPlacement', () => {
  // 本体は 640×76（影の余白 24px ×2 を足した PNG の大きさ）
  const size = { width: 688, height: 124 }
  const body = (y: number) => y + TELOP_SHADOW_PAD_PX

  it('below-board は、本体の上端が「盤の下端 + 12」。横は中央。影の余白の分だけ PNG の y を上にずらす', () => {
    expect(telopPlacement('below-board', size, { boardBottom: 600 })).toEqual({
      x: (GUIDE_VIDEO_SIZE.width - 688) / 2,
      y: 600 + TELOP_BOARD_GAP_PX - TELOP_SHADOW_PAD_PX
    })
  })

  it('盤の下端が小数でも、位置は整数の画素に丸める', () => {
    const { x, y } = telopPlacement(
      'below-board',
      { width: 689, height: 125 },
      { boardBottom: 600.4 }
    )
    expect(Number.isInteger(x)).toBe(true)
    expect(Number.isInteger(y)).toBe(true)
    expect(body(y)).toBe(612)
  })

  it('below-board で盤の下端がなければ、テロップの文つきのエラー', () => {
    expect(() => telopPlacement('below-board', size, { text: '歩は前へ' })).toThrow('歩は前へ')
  })

  it('middle は縦の中央（盤の下端は要らない）', () => {
    expect(telopPlacement('middle', size)).toEqual({
      x: (GUIDE_VIDEO_SIZE.width - 688) / 2,
      y: Math.round((GUIDE_VIDEO_SIZE.height - 124) / 2)
    })
  })

  describe('盤の左右の列との重なり', () => {
    // 本体は 640 幅（x は 320〜960）。盤の下端 600 なら本体は y 612〜688
    const wide = { width: 688, height: 124 }
    // 列とは TELOP_SIDE_MARGIN_PX（8px）以上離す。左の列は x 312 まで、右の列は x 968 からなら通る
    const left = { x: 100, y: 100, width: 212, height: 590 }
    const right = { x: 968, y: 100, width: 212, height: 590 }

    it('列との間が TELOP_SIDE_MARGIN_PX ちょうどなら通る', () => {
      expect(TELOP_SIDE_MARGIN_PX).toBe(8)
      expect(() =>
        telopPlacement('below-board', wide, { boardBottom: 600, sides: [right, left] })
      ).not.toThrow()
    })

    it('左の列との間が余白より 1px 狭ければ、テロップの文と「左の列」が分かるエラー', () => {
      const sides = [{ ...left, width: 213 }, right]
      expect(() =>
        telopPlacement('below-board', wide, { boardBottom: 600, sides, text: '歩は前へ' })
      ).toThrow(/歩は前へ.*左の列/)
    })

    it('右の列に重なれば「右の列」のエラー（渡す順に関係なく x の小さいほうが左）', () => {
      const sides = [{ ...right, x: 967 }, left]
      expect(() => telopPlacement('below-board', wide, { boardBottom: 600, sides })).toThrow(
        /右の列/
      )
    })

    it('縦に重ならない列は無視する', () => {
      const sides = [{ ...left, width: 400, y: 0, height: 600 }]
      expect(() => telopPlacement('below-board', wide, { boardBottom: 600, sides })).not.toThrow()
    })

    it('middle は列との重なりを調べない', () => {
      const sides = [{ x: 0, y: 0, width: 1280, height: 800 }]
      expect(() => telopPlacement('middle', wide, { sides })).not.toThrow()
    })
  })

  it('本体の下端がちょうど字幕の場所の上端なら置ける', () => {
    const boardBottom = TELOP_SUBTITLE_TOP_PX - TELOP_BOARD_GAP_PX - 76
    expect(() => telopPlacement('below-board', size, { boardBottom })).not.toThrow()
  })

  it('本体の下端が字幕の場所にかかるなら、文と理由が分かるエラー', () => {
    const boardBottom = TELOP_SUBTITLE_TOP_PX - TELOP_BOARD_GAP_PX - 75
    expect(() => telopPlacement('below-board', size, { boardBottom, text: '歩は前へ' })).toThrow(
      /歩は前へ.*字幕/
    )
  })
})

describe('buildTelopHtml', () => {
  it('札と本文の 2 区画があり、札の文字は「▶ ガイド」、本文は定義の text', () => {
    const html = buildTelopHtml('テスト')
    expect(html).toContain('id="telop-label">▶ ガイド</span>')
    expect(html).toContain('id="telop-text">テスト</span>')
  })

  it('見た目の値（色・縁・角丸・影・文字の大きさ）を含む', () => {
    const html = buildTelopHtml('テスト')
    expect(html).toContain('Zen Kaku Gothic New')
    expect(html).toContain('IPAGothic')
    expect(html).toContain('#202848')
    expect(html).toContain('#FFE14D')
    expect(html).toContain('border: 3px solid #202848')
    expect(html).toContain('border-radius: 12px')
    expect(html).toContain('overflow: hidden')
    expect(html).toContain(`box-shadow: ${TELOP_STYLE.shadow}`)
    expect(html).toContain('font-size: 18px')
    expect(html).toContain('letter-spacing: 0.08em')
    expect(html).toContain('font-size: 26px')
    expect(html).toContain('letter-spacing: 0.04em')
    expect(html).toContain('padding: 8px 20px')
    expect(html).toContain('padding: 0 12px')
  })

  it('影が切れないよう、本体を余白付きの枠（#frame）で囲む', () => {
    const html = buildTelopHtml('テスト')
    expect(html).toContain('id="frame"')
    expect(html).toContain(`padding: ${TELOP_SHADOW_PAD_PX}px`)
  })

  it('HTML の記号をエスケープする', () => {
    expect(buildTelopHtml('<b>&')).toContain('&lt;b&gt;&amp;')
  })
})

/** Playwright の Browser の代わり。描いた要素の textContent と撮った画像を差し替えられる */
function fakeBrowser(rendered: string) {
  const calls: {
    viewport?: unknown
    omitBackground?: boolean
    closed: boolean
    shot?: string
    text?: string
  } = { closed: false }
  const browser = {
    newContext: async (options: { viewport: unknown }) => {
      calls.viewport = options.viewport
      return {
        newPage: async () => ({
          setContent: async () => undefined,
          evaluate: async () => undefined,
          locator: (selector: string) => ({
            textContent: async () => {
              calls.text = selector
              return rendered
            },
            boundingBox: async () => ({ x: 0, y: 0, width: 640, height: 76 }),
            screenshot: async (o: { omitBackground?: boolean }) => {
              calls.shot = selector
              calls.omitBackground = o.omitBackground
              return Buffer.from('png')
            }
          })
        }),
        close: async () => {
          calls.closed = true
        }
      }
    }
  } as unknown as Browser
  return { browser, calls }
}

describe('renderTelopPng', () => {
  it('動画と同じ大きさの viewport で、背景を透明にして要素だけ撮り、大きさを返す', async () => {
    const { browser, calls } = fakeBrowser('歩は 1 マス前')
    const result = await renderTelopPng(browser, '歩は 1 マス前')
    expect(result).toEqual({ png: Buffer.from('png'), width: 640, height: 76 })
    expect(calls.viewport).toEqual(GUIDE_VIDEO_SIZE)
    expect(calls.omitBackground).toBe(true)
    expect(calls.shot).toBe('#frame')
    expect(calls.text).toBe('#telop-text')
    expect(calls.closed).toBe(true)
  })

  it('描いた本文が定義の text と違えばエラーにする（T1）', async () => {
    const { browser, calls } = fakeBrowser('歩は □ マス前')
    await expect(renderTelopPng(browser, '歩は 1 マス前')).rejects.toThrow('テロップ')
    expect(calls.closed).toBe(true)
  })
})

describe('文字数の上限', () => {
  it('13 文字（全角 13 文字の本体が、盤の左右の列の間に余白付きで収まる長さ）', () => {
    expect(GUIDE_TELOP_MAX_CHARS).toBe(13)
  })
})
