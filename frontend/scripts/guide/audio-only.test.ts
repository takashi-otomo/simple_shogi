import { describe, expect, it } from 'vitest'
import type { GuideVideo } from '../../src/guide/types'
import { applyAudioOnly, checkAudioOnly, type NewDurations } from './audio-only'
import { buildRemuxArgs } from './encode'
import { structureHash } from './video-manifest'
import type { Manifest } from './video-manifest'

const press = { type: 'press', key: 'Enter' } as const
const video: GuideVideo = {
  id: 'demo',
  title: 'デモ',
  scenario: 'start',
  poster: 'p',
  chapters: [
    { title: '最初', steps: [{ action: press, narration: 'あ' }, { action: press }] },
    { title: '次', steps: [{ action: press, narration: 'い' }] }
  ]
}

const manifest: Manifest = {
  version: 3,
  definitionHash: 'old',
  structureHash: structureHash(video),
  keyframes: 3,
  durationSeconds: 10,
  offsetMs: 12,
  timeline: {
    chapters: [
      { title: '最初', startMs: 0 },
      { title: '次', startMs: 5000 }
    ],
    steps: [
      { chapter: 0, index: 0, startMs: 0, actionMs: 100, voice: { startMs: 0, durationMs: 2000 } },
      { chapter: 0, index: 1, startMs: 3000, actionMs: 3100, sfx: 'click', sfxMs: 3100 },
      {
        chapter: 1,
        index: 0,
        startMs: 5000,
        actionMs: 5100,
        voice: { startMs: 5000, durationMs: 2000 }
      }
    ]
  }
}

const durations = (a: number, b: number): NewDurations =>
  new Map([
    ['0:0', a],
    ['1:0', b]
  ])
const check = (v: GuideVideo, m: Manifest, d: NewDurations) =>
  checkAudioOnly({ video: v, manifest: m, structureHash: structureHash(v), durations: d })

describe('structureHash', () => {
  it('チャプターの題名を変えても同じ。字幕の文は動画に焼き込むので、変えると違う', () => {
    const retitled: GuideVideo = {
      ...video,
      chapters: [
        { title: '別の題', steps: video.chapters[0].steps },
        { title: '次の題', steps: video.chapters[1].steps }
      ]
    }
    expect(structureHash(retitled)).toBe(structureHash(video))
    const reworded: GuideVideo = {
      ...video,
      chapters: [
        { title: '最初', steps: [{ action: press, narration: '違う文' }, { action: press }] },
        video.chapters[1]
      ]
    }
    expect(structureHash(reworded)).not.toBe(structureHash(video))
  })

  it.each([
    [
      '操作',
      (v: GuideVideo) => ({
        ...v,
        chapters: [
          {
            ...v.chapters[0],
            steps: [
              { ...v.chapters[0].steps[0], action: { type: 'press', key: 'a' } as const },
              v.chapters[0].steps[1]
            ]
          },
          v.chapters[1]
        ]
      })
    ],
    [
      'pauseAfter',
      (v: GuideVideo) => ({
        ...v,
        chapters: [
          {
            ...v.chapters[0],
            steps: [{ ...v.chapters[0].steps[0], pauseAfter: 3 }, v.chapters[0].steps[1]]
          },
          v.chapters[1]
        ]
      })
    ],
    [
      'sfx',
      (v: GuideVideo) => ({
        ...v,
        chapters: [
          {
            ...v.chapters[0],
            steps: [{ ...v.chapters[0].steps[0], sfx: 'success' as const }, v.chapters[0].steps[1]]
          },
          v.chapters[1]
        ]
      })
    ],
    ['シナリオ', (v: GuideVideo) => ({ ...v, scenario: 'other' as GuideVideo['scenario'] })],
    [
      '手順の数',
      (v: GuideVideo) => ({
        ...v,
        chapters: [
          v.chapters[0],
          { ...v.chapters[1], steps: [...v.chapters[1].steps, { action: press }] }
        ]
      })
    ]
  ])('%s を変えると変わる', (_name, change) => {
    expect(structureHash(change(video))).not.toBe(structureHash(video))
  })

  it('RECORDER_VERSION が入っている（固定した値が決まっている）', () => {
    expect(structureHash(video)).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('checkAudioOnly', () => {
  it('収まれば ok', () => {
    expect(check(video, manifest, durations(2000, 2000))).toEqual({ ok: true })
  })

  it('ぴったり収まる境界は ok、1ms 超えると不可', () => {
    // 手順 1 は 0 + 2700 + 300 = 3000 = 次の手順の開始
    expect(check(video, manifest, durations(2700, 2000))).toEqual({ ok: true })
    const result = check(video, manifest, durations(2701, 2000))
    expect(result.ok).toBe(false)
  })

  it('structureHash が違えば操作・間・テロップ・字幕の文が変わったと報告する', () => {
    const result = check(video, { ...manifest, structureHash: 'x' }, durations(2000, 2000))
    expect(result).toMatchObject({ ok: false })
    if (!result.ok) {
      expect(result.problems.join()).toContain('操作・間・テロップ・カメラ・字幕の文が変わりました')
      expect(result.problems.join()).toContain('npm run guide:video -- --only demo')
    }
  })

  it('structureHash がなければ録画からやり直す', () => {
    const rest: Manifest = { ...manifest, structureHash: undefined }
    const result = check(video, rest, durations(2000, 2000))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.problems.join()).toContain('録画からやり直してください')
  })

  it('長さ不足は手順ごとに差を全部出す', () => {
    const result = check(video, manifest, durations(3420, 3000))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.problems).toEqual([
        'チャプター 1「最初」の手順 1: 0.72 秒足りません（読み上げ 2.00 秒→3.42 秒）'
      ])
    }
  })

  it('最後の手順は動画の長さまでに収まる必要がある', () => {
    // 5000 + 4800 + 300 = 10100 > 10000
    const result = check(video, manifest, durations(2000, 4800))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.problems).toEqual([
        'チャプター 2「次」の手順 1: 0.10 秒足りません（読み上げ 2.00 秒→4.80 秒）'
      ])
    }
    expect(check(video, manifest, durations(2000, 4700))).toEqual({ ok: true })
  })

  it('複数の手順が足りなければまとめて出す', () => {
    const result = check(video, manifest, durations(3000, 5000))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.problems).toHaveLength(2)
  })

  it('字幕の文があるのに読み上げの記録がなければ不可', () => {
    const broken: Manifest = {
      ...manifest,
      timeline: {
        ...manifest.timeline,
        steps: manifest.timeline.steps.map((s) =>
          s.chapter === 1 ? { ...s, voice: undefined } : s
        )
      }
    }
    const result = check(video, broken, durations(2000, 2000))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.problems.join()).toContain('読み上げの記録がありません')
  })

  it('字幕の文がないのに読み上げの記録があれば不可', () => {
    const silent: GuideVideo = {
      ...video,
      chapters: [
        { ...video.chapters[0], steps: [{ action: press }, video.chapters[0].steps[1]] },
        video.chapters[1]
      ]
    }
    const result = check(
      silent,
      { ...manifest, structureHash: structureHash(silent) },
      durations(2000, 2000)
    )
    expect(result.ok).toBe(false)
  })
})

describe('applyAudioOnly', () => {
  it('definitionHash と voice.durationMs だけが変わる', () => {
    const next = applyAudioOnly(manifest, {
      definitionHash: 'new',
      durations: durations(2500, 1800)
    })
    expect(next.definitionHash).toBe('new')
    expect(next.timeline.steps[0].voice).toEqual({ startMs: 0, durationMs: 2500 })
    expect(next.timeline.steps[2].voice).toEqual({ startMs: 5000, durationMs: 1800 })
    expect({ ...next, definitionHash: 'old', timeline: manifest.timeline }).toEqual(manifest)
    expect(next.timeline.steps[1]).toEqual(manifest.timeline.steps[1])
    expect(manifest.definitionHash).toBe('old')
  })
})

describe('buildRemuxArgs', () => {
  it('映像をコピーし、音声を作り直してチャプターを付ける', () => {
    const args = buildRemuxArgs({
      video: 'in.mp4',
      audio: 'a.wav',
      metadata: 'm.txt',
      output: 'out.mp4'
    })
    expect(args.slice(args.indexOf('-i'), args.indexOf('-i') + 2)).toEqual(['-i', 'in.mp4'])
    expect(args.join(' ')).toContain('-map 0:v')
    expect(args.join(' ')).toContain('-map 1:a')
    expect(args.join(' ')).toContain('-c:v copy')
    expect(args.join(' ')).toContain('-c:a aac -b:a 96k -ar 48000 -ac 1')
    expect(args.join(' ')).toContain('-map_metadata 2 -map_chapters 2')
    expect(args).not.toContain('libx264')
    expect(args.at(-1)).toBe('out.mp4')
  })
})
