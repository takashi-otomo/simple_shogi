import { describe, expect, it } from 'vitest'
import type { GuideVideo } from '../../src/guide/types'
import { NOISE_PIXELS } from './compare'
import { CAMERA_DESIGN } from './camera'
import { CAPTION_DESIGN } from './caption'
import { TELOP_DESIGN } from './telop'
import {
  decideUpdate,
  definitionHash,
  structureHash,
  RECORDER_VERSION,
  isKeyframeStep,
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
    // 2026-12-16: マスの読みのアクセントの決まり（ACCENT_FIRST_HEADS）をハッシュに足した（#70）
    expect(definitionHash(video, env)).toBe(
      '4110ce3aacf7f6ab2f7cf583c9f2146e4971f7dcfeb696fe7a8585190beb0798'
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

  it('戦法の動画（id が tactic-）は、最初の画面と各チャプターの最後の手順のあとだけ（#70。クリックごとには撮らない）', () => {
    const tactic = {
      ...video,
      id: 'tactic-x',
      chapters: [
        {
          title: 'A',
          steps: [
            { action: { type: 'press', key: 'a' } },
            { action: { type: 'press', key: 'b' } },
            { action: { type: 'wait', seconds: 1 } }
          ]
        },
        { title: 'B', steps: [{ action: { type: 'wait', seconds: 1 } }] }
      ]
    } as GuideVideo
    expect(keyframeCount(tactic)).toBe(3)
    expect(isKeyframeStep(tactic, 0, 0)).toBe(false)
    expect(isKeyframeStep(tactic, 0, 2)).toBe(true)
    expect(isKeyframeStep(tactic, 1, 0)).toBe(true)
    expect(isKeyframeStep(video, 0, 0)).toBe(true)
  })
})

describe('structureHash', () => {
  const step = video.chapters[0].steps[0]
  const withStep = (patch: object): GuideVideo => ({
    ...video,
    chapters: [{ title: 'a', steps: [{ ...step, ...patch }] }]
  })

  it('テロップのない動画のハッシュは、テロップの対応を入れても変わらない', () => {
    // フェーズ 5 より前から続く値。変わると、既存の動画の --audio-only が止まる
    expect(structureHash(video)).toBe(
      'c8b9f64ab80fde3025a7fae9c8e061976ebe71a8064581eda32d2e67c9031094'
    )
  })

  it('字幕の文は動画に焼き込むので、字幕を付けたり変えたりすると変わる。チャプターの題名では変わらない', () => {
    const withNarration = structureHash(withStep({ narration: 'あ' }))
    expect(withNarration).not.toBe(structureHash(video))
    expect(structureHash(withStep({ narration: 'い' }))).not.toBe(withNarration)
    const retitled = { ...video, chapters: [{ ...video.chapters[0], title: '別の題名' }] }
    expect(structureHash(retitled)).toBe(structureHash(video))
    const withTelop = structureHash(withStep({ telop: { text: '要点' } }))
    expect(withTelop).not.toBe(structureHash(video))
    expect(structureHash(withStep({ telop: { text: '別の要点' } }))).not.toBe(withTelop)
    expect(structureHash(withStep({ telop: { text: '要点', position: 'middle' } }))).not.toBe(
      withTelop
    )
    expect(structureHash(withStep({ telop: { text: '要点', steps: 2 } }))).not.toBe(withTelop)
  })
})

describe('テロップの見た目と配置の決まり（TELOP_DESIGN）', () => {
  const withTelop: GuideVideo = {
    ...video,
    chapters: [{ title: 'a', steps: [{ ...video.chapters[0].steps[0], telop: { text: '要点' } }] }]
  }
  const changed = { ...TELOP_DESIGN, style: { ...TELOP_DESIGN.style, lemon: '#FFFFFF' } }

  it('テロップのある動画は、見た目や配置の決まりが変わると両方のハッシュが変わる', () => {
    expect(structureHash(withTelop, changed)).not.toBe(structureHash(withTelop))
    expect(definitionHash(withTelop, env, changed)).not.toBe(definitionHash(withTelop, env))
  })

  it('テロップのない動画は、見た目や配置の決まりが変わってもハッシュが変わらない', () => {
    expect(structureHash(video, changed)).toBe(structureHash(video))
    expect(definitionHash(video, env, changed)).toBe(definitionHash(video, env))
  })

  it('決まりには、版・見た目・左上の位置・手番の表示との余白・影の余白・フェードの秒数を含む', () => {
    expect(Object.keys(TELOP_DESIGN).sort()).toEqual(
      ['fadeSeconds', 'indicatorMarginPx', 'shadowPadPx', 'style', 'topLeft', 'version'].sort()
    )
    expect(TELOP_DESIGN.version).toBe(2)
  })
})

describe('字幕の見た目と配置の決まり（CAPTION_DESIGN）', () => {
  const withCaption: GuideVideo = {
    ...video,
    chapters: [{ title: 'a', steps: [{ ...video.chapters[0].steps[0], narration: 'あ' }] }]
  }
  const changed = { ...CAPTION_DESIGN, gapPx: CAPTION_DESIGN.gapPx + 1 }

  it('字幕のある動画は、決まりが変わると両方のハッシュが変わる', () => {
    expect(structureHash(withCaption, undefined, undefined, changed)).not.toBe(
      structureHash(withCaption)
    )
    expect(definitionHash(withCaption, env, undefined, undefined, changed)).not.toBe(
      definitionHash(withCaption, env)
    )
  })

  it('字幕もテロップもカメラもない動画は、決まりが変わってもハッシュが変わらない', () => {
    expect(structureHash(video, undefined, undefined, changed)).toBe(structureHash(video))
    expect(definitionHash(video, env, undefined, undefined, changed)).toBe(
      definitionHash(video, env)
    )
  })
})

describe('カメラの動きの決まり（CAMERA_DESIGN）', () => {
  const step = video.chapters[0].steps[0]
  const withCamera = (camera: GuideVideo['chapters'][0]['steps'][0]['camera']): GuideVideo => ({
    ...video,
    chapters: [{ title: 'a', steps: [{ ...step, camera }] }]
  })
  const cameraVideo = withCamera({ target: { css: '.board' } })
  const changed = { ...CAMERA_DESIGN, fill: CAMERA_DESIGN.fill + 0.1 }

  it('カメラのある動画は、決まりが変わると両方のハッシュが変わる', () => {
    expect(structureHash(cameraVideo, undefined, changed)).not.toBe(structureHash(cameraVideo))
    expect(definitionHash(cameraVideo, env, undefined, changed)).not.toBe(
      definitionHash(cameraVideo, env)
    )
  })

  it('カメラのない動画は、決まりが変わってもハッシュが変わらない', () => {
    expect(structureHash(video, undefined, changed)).toBe(structureHash(video))
    expect(definitionHash(video, env, undefined, changed)).toBe(definitionHash(video, env))
  })

  it('カメラの指定を変えると structureHash が変わる', () => {
    const base = structureHash(cameraVideo)
    expect(base).not.toBe(structureHash(video))
    expect(structureHash(withCamera({ target: { css: '.board' }, zoom: 1.5 }))).not.toBe(base)
    expect(structureHash(withCamera({ target: { css: '.hand' } }))).not.toBe(base)
    expect(structureHash(withCamera('reset'))).not.toBe(base)
  })
})
