import { describe, expect, it } from 'vitest'
import { summarizePlan } from './plan'

describe('summarizePlan（撮る計画のまとめ）', () => {
  it('撮る画像も録画する動画も無ければ、撮影の準備は要らない', () => {
    const plan = summarizePlan({ images: 0, totalImages: 255, videos: 0, totalVideos: 3 })
    expect(plan.needed).toBe(false)
    expect(plan.line).toBe('計画: 画像 0/255 枚・動画 0/3 本を撮る（撮影の準備を省く）')
  })

  it.each([
    [{ images: 2, videos: 0 }, '計画: 画像 2/255 枚・動画 0/3 本を撮る'],
    [{ images: 0, videos: 1 }, '計画: 画像 0/255 枚・動画 1/3 本を撮る']
  ])('どちらかがあれば準備が要る %#', (counts, line) => {
    const plan = summarizePlan({ totalImages: 255, totalVideos: 3, ...counts })
    expect(plan.needed).toBe(true)
    expect(plan.line).toBe(line)
  })

  it('GitHub Actions の出力の形でも出せる', () => {
    const plan = summarizePlan({ images: 3, totalImages: 255, videos: 0, totalVideos: 3 })
    expect(plan.output).toBe('needed=true\nimages=3\nvideos=0\n')
  })
})
