import type { Browser } from 'playwright'
import { describe, expect, it } from 'vitest'
import { GUIDE_TELOP_MAX_CHARS, GUIDE_VIDEO_SIZE } from '../../src/guide/config'
import type { GuideVideo } from '../../src/guide/types'
import {
  buildTelopHtml,
  renderTelopPng,
  TELOP_INDICATOR_MARGIN_PX,
  TELOP_SHADOW_PAD_PX,
  TELOP_STYLE,
  TELOP_TOP_LEFT,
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

  it('開始は手順の startMs、終わりは steps 個あとの手順の startMs。既定は top-left・1 手順', () => {
    const [first] = telopIntervals(video, timeline, 10)
    expect(first).toEqual({
      text: '歩は 1 マス前',
      position: 'top-left',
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

  it('top-left は、本体の左上が動画の (12, 4)。影の余白の分だけ PNG の位置を左上にずらす', () => {
    expect(TELOP_TOP_LEFT).toEqual({ x: 12, y: 4 })
    expect(telopPlacement('top-left', size)).toEqual({
      x: 12 - TELOP_SHADOW_PAD_PX,
      y: 4 - TELOP_SHADOW_PAD_PX
    })
  })

  describe('top-left と手番の表示（.turn-indicator）', () => {
    // 本体は x 12〜652、y 4〜80。手番の表示とは 8px 以上離す
    const indicator = { x: 660, y: 20, width: 100, height: 40 }

    it('ちょうど 8px 離れていれば通る', () => {
      expect(TELOP_INDICATOR_MARGIN_PX).toBe(8)
      expect(() => telopPlacement('top-left', size, { turnIndicator: indicator })).not.toThrow()
    })

    it('1px でも近ければ、文と理由が分かるエラー（文を短くするよう促す）', () => {
      expect(() =>
        telopPlacement('top-left', size, {
          turnIndicator: { ...indicator, x: 659 },
          text: '歩は前へ'
        })
      ).toThrow(/歩は前へ.*手番.*文を短くしてください/)
    })

    it('縦に離れていれば、横が重なっても通る', () => {
      expect(() =>
        telopPlacement('top-left', size, { turnIndicator: { ...indicator, x: 300, y: 88 } })
      ).not.toThrow()
      expect(() =>
        telopPlacement('top-left', size, { turnIndicator: { ...indicator, x: 300, y: 87 } })
      ).toThrow(/手番/)
    })

    it('手番の表示を測っていなくても置ける（middle は調べない）', () => {
      expect(() => telopPlacement('top-left', size)).not.toThrow()
      expect(() =>
        telopPlacement('middle', size, { turnIndicator: { x: 0, y: 0, width: 1280, height: 800 } })
      ).not.toThrow()
    })
  })

  it('middle は横も縦も中央（字幕の上端を渡さなければ字幕とは比べない）', () => {
    expect(telopPlacement('middle', size)).toEqual({
      x: (GUIDE_VIDEO_SIZE.width - 688) / 2,
      y: Math.round((GUIDE_VIDEO_SIZE.height - 124) / 2)
    })
  })

  it('middle の本体の上端がちょうど字幕の下端なら置ける（字幕は盤の上に重ねる）', () => {
    // 本体は y 362〜438（PNG は 338〜462）
    expect(() => telopPlacement('middle', size, { captionBottom: 362 })).not.toThrow()
  })

  it('middle の本体の上端が字幕の下端より上にかかるなら、文と理由が分かるエラー', () => {
    expect(() => telopPlacement('middle', size, { captionBottom: 363, text: '歩は前へ' })).toThrow(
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
