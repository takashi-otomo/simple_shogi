import { describe, expect, it } from 'vitest'
import type { GuideVideo } from '../../src/guide/types'
import { NOISE_PIXELS } from './compare'
import {
  decideUpdate,
  definitionHash,
  RECORDER_VERSION,
  keyframeCount,
  type HashEnvironment,
  type Manifest
} from './video-manifest'

const video: GuideVideo = {
  id: 'basic',
  title: '基本',
  scenario: 'start',
  poster: 'p',
  chapters: [{ title: 'a', steps: [{ action: { type: 'press', key: 'Enter' } }] }]
}

const env: HashEnvironment = {
  voice: {
    engine: 'voicevox',
    styleId: 14,
    speakerName: '冥鳴ひまり',
    styleName: 'ノーマル',
    speedScale: 1,
    intonationScale: 1.3,
    pitchScale: 0,
    volumeScale: 1,
    sfxVolume: 0.35
  },
  pronunciation: [['玉', 'ぎょく']],
  engineVersion: '0.26.2'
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
    expect(definitionHash(reordered, env)).toBe(definitionHash(video, env))
  })

  it('内容が変われば変わる', () => {
    expect(definitionHash({ ...video, title: '違う' }, env)).not.toBe(definitionHash(video, env))
    expect(
      definitionHash(
        {
          ...video,
          chapters: [
            { title: 'a', steps: [{ action: video.chapters[0].steps[0].action, pauseAfter: 2 }] }
          ]
        },
        env
      )
    ).not.toBe(definitionHash(video, env))
  })

  it.each([
    ['話者', { voice: { ...env.voice, styleId: 8 } }],
    ['抑揚', { voice: { ...env.voice, intonationScale: 1.0 } }],
    ['効果音の音量', { voice: { ...env.voice, sfxVolume: 0.5 } }],
    ['読みの辞書', { pronunciation: [['玉', 'たま']] as HashEnvironment['pronunciation'] }],
    [
      '辞書の項目の追加',
      { pronunciation: [...env.pronunciation, ['歩', 'ふ']] as HashEnvironment['pronunciation'] }
    ],
    ['エンジンの版', { engineVersion: '0.27.0' }]
  ])('%s が変われば変わる', (_name, patch) => {
    expect(definitionHash(video, { ...env, ...patch })).not.toBe(definitionHash(video, env))
  })

  it('RECORDER_VERSION が 4 で、固定した定義のハッシュが決まっている', () => {
    // 4: 最初の画面のキーフレームを追加（2026-12-13 の H4 の試験で、開始ダイアログの変化を検出できないと分かった）
    expect(RECORDER_VERSION).toBe(4)
    expect(definitionHash(video, env)).toBe(
      'e71e536e42c434cedd32c4d2d0c33c2e0036039e070d48ab8fb9abcdbab9f7d5'
    )
  })

  it('sha256 の 16 進文字列', () => {
    expect(definitionHash(video, env)).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('decideUpdate', () => {
  const previous: Manifest = {
    version: RECORDER_VERSION,
    definitionHash: 'h',
    keyframes: 2,
    durationSeconds: 10,
    offsetMs: 0,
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

describe('keyframeCount', () => {
  it('最初の画面の 1 枚と、各手順のあとの 1 枚ずつ', () => {
    const twoChapters = {
      ...video,
      chapters: [
        { title: 'A', steps: [{ action: { type: 'wait', seconds: 1 } }] },
        {
          title: 'B',
          steps: [
            { action: { type: 'wait', seconds: 1 } },
            { action: { type: 'press', key: 'Enter' } }
          ]
        }
      ]
    } as GuideVideo
    expect(keyframeCount(twoChapters)).toBe(4)
  })
})
