import { describe, expect, it } from 'vitest'
import type { GuideVideo } from '../../src/guide/types'
import { NOISE_PIXELS } from './compare'
import { decideUpdate, definitionHash, RECORDER_VERSION, type Manifest } from './video-manifest'

const video: GuideVideo = {
  id: 'basic',
  title: '基本',
  scenario: 'start',
  poster: 'p',
  chapters: [{ title: 'a', steps: [{ action: { type: 'press', key: 'Enter' } }] }]
}

describe('definitionHash', () => {
  it('キーの順序に左右されない', () => {
    const reordered = {
      chapters: [{ steps: [{ action: { key: 'Enter', type: 'press' } }], title: 'a' }],
      poster: 'p',
      scenario: 'start',
      title: '基本',
      id: 'basic'
    } as GuideVideo
    expect(definitionHash(reordered)).toBe(definitionHash(video))
  })

  it('内容が変われば変わる', () => {
    expect(definitionHash({ ...video, title: '違う' })).not.toBe(definitionHash(video))
    expect(
      definitionHash({
        ...video,
        chapters: [
          { title: 'a', steps: [{ action: video.chapters[0].steps[0].action, pauseAfter: 2 }] }
        ]
      })
    ).not.toBe(definitionHash(video))
  })

  it('RECORDER_VERSION が 2 で、固定した定義のハッシュが決まっている', () => {
    expect(RECORDER_VERSION).toBe(2)
    expect(definitionHash(video)).toBe(
      'f1b25959f387bd9b65da0759e8148a2092cde97003392ee03e403a3767205d1f'
    )
  })

  it('sha256 の 16 進文字列', () => {
    expect(definitionHash(video)).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('decideUpdate', () => {
  const previous: Manifest = {
    version: RECORDER_VERSION,
    definitionHash: 'h',
    keyframes: 2,
    durationSeconds: 10,
    timeline: { chapters: [], steps: [] }
  }
  const base = { previous, nextHash: 'h', keyframeDiffs: [0, NOISE_PIXELS], videoExists: true }

  it('すべて同じなら keep', () => {
    expect(decideUpdate(base).action).toBe('keep')
  })

  it.each([
    ['前のマニフェストがない', { previous: null }],
    ['動画ファイルがない', { videoExists: false }],
    ['ハッシュが違う', { nextHash: 'x' }],
    ['キーフレームの枚数が違う', { keyframeDiffs: null }],
    ['差が揺れを超える', { keyframeDiffs: [0, NOISE_PIXELS + 1] }]
  ])('%s と replace', (_name, patch) => {
    const result = decideUpdate({ ...base, ...patch })
    expect(result.action).toBe('replace')
    expect(result.reason.length).toBeGreaterThan(0)
  })
})
