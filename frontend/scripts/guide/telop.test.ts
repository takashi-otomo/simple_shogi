import type { Browser } from 'playwright'
import { describe, expect, it } from 'vitest'
import { GUIDE_VIDEO_SIZE, type GuideVideo } from '../../src/guide/types'
import {
  buildTelopHtml,
  renderTelopPng,
  TELOP_SHADOW_PAD_PX,
  TELOP_STYLE,
  TELOP_TOP_PX,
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

  it('開始は手順の startMs、終わりは steps 個あとの手順の startMs。既定は top・1 手順', () => {
    const [first] = telopIntervals(video, timeline, 10)
    expect(first).toEqual({
      text: '歩は 1 マス前',
      position: 'top',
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
  const size = { width: 700, height: 76 }

  it('top は、影の余白を除いた本体が上から 48px。横は中央', () => {
    expect(telopPlacement('top', size)).toEqual({
      x: (GUIDE_VIDEO_SIZE.width - 700) / 2,
      y: TELOP_TOP_PX - TELOP_SHADOW_PAD_PX
    })
  })

  it('位置は整数の画素に丸める', () => {
    const { x, y } = telopPlacement('middle', { width: 701, height: 77 })
    expect(Number.isInteger(x)).toBe(true)
    expect(Number.isInteger(y)).toBe(true)
  })

  it('middle は縦の中央', () => {
    expect(telopPlacement('middle', size)).toEqual({
      x: (GUIDE_VIDEO_SIZE.width - 700) / 2,
      y: Math.round((GUIDE_VIDEO_SIZE.height - 76) / 2)
    })
  })

  it('どの位置でも、字幕の場所（画面の下 2 割）にかからない', () => {
    const subtitleTop = GUIDE_VIDEO_SIZE.height * 0.8
    for (const position of ['top', 'middle'] as const) {
      const { y } = telopPlacement(position, size)
      // 影の余白は透明なので、本体の下端で比べる
      expect(y + size.height - TELOP_SHADOW_PAD_PX).toBeLessThan(subtitleTop)
    }
  })
})

describe('buildTelopHtml', () => {
  it('見た目の定義（背景・文字・角丸・影）を含む', () => {
    const html = buildTelopHtml('テスト')
    expect(html).toContain('Zen Kaku Gothic New')
    expect(html).toContain('IPAGothic')
    expect(html).toContain(TELOP_STYLE.background)
    expect(html).toContain('border-radius: 12px')
    expect(html).toContain('font-size: 34px')
    expect(html).toContain('テスト')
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
    expect(calls.text).toBe('#telop')
    expect(calls.closed).toBe(true)
  })

  it('描いた文字が定義の text と違えばエラーにする（T1）', async () => {
    const { browser, calls } = fakeBrowser('歩は □ マス前')
    await expect(renderTelopPng(browser, '歩は 1 マス前')).rejects.toThrow('テロップ')
    expect(calls.closed).toBe(true)
  })
})
