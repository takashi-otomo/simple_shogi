import { describe, expect, it } from 'vitest'
import type { GuideVideo } from '../../src/guide/types'
import {
  buildChaptersVtt,
  buildFfmetadata,
  buildSubtitlesVtt,
  buildTimelineJson,
  chapterTimes,
  formatVttTime,
  stepLabel,
  subtitleCues
} from './vtt'

const click = { type: 'press', key: 'Enter' } as const

const video: GuideVideo = {
  id: 'demo',
  title: 'デモ',
  scenario: 'start',
  poster: 'p',
  chapters: [
    {
      title: '対局を始める',
      steps: [
        { action: click, narration: '始めます' },
        { action: click },
        { action: click, narration: '動かします' }
      ]
    },
    { title: '駒を動かす', steps: [{ action: click, narration: '最後です' }] }
  ]
}

const timeline = {
  chapters: [
    { title: '対局を始める', startMs: 800 },
    { title: '駒を動かす', startMs: 5000 }
  ],
  steps: [
    { chapter: 0, index: 0, startMs: 800, actionMs: 1500 },
    { chapter: 0, index: 1, startMs: 2500, actionMs: 3000 },
    { chapter: 0, index: 2, startMs: 4000, actionMs: 4200 },
    { chapter: 1, index: 0, startMs: 5000, actionMs: 5500 }
  ]
}

describe('formatVttTime', () => {
  it('0 秒', () => expect(formatVttTime(0)).toBe('00:00:00.000'))
  it('59.999 秒', () => expect(formatVttTime(59.999)).toBe('00:00:59.999'))
  it('1 時間以上', () => expect(formatVttTime(3725.5)).toBe('01:02:05.500'))
  it('ミリ秒に丸める', () => expect(formatVttTime(1.0004)).toBe('00:00:01.000'))
})

describe('chapterTimes', () => {
  it('最初は 0、最後は動画の長さで終わる', () => {
    expect(chapterTimes(video, timeline, 9)).toEqual([
      { title: '対局を始める', start: 0, end: 5 },
      { title: '駒を動かす', start: 5, end: 9 }
    ])
  })

  it('手順が見つからなければ失敗する', () => {
    expect(() => chapterTimes(video, { ...timeline, steps: [] }, 9)).toThrow()
  })
})

describe('subtitleCues', () => {
  it('narration のない手順を挟み、チャプターをまたいで次の手順の開始まで表示する', () => {
    expect(subtitleCues(video, timeline, 9)).toEqual([
      { start: 0.8, end: 2.5, text: '始めます' },
      { start: 4, end: 5, text: '動かします' },
      { start: 5, end: 9, text: '最後です' }
    ])
  })

  it('narration が 1 つもなければ空', () => {
    const silent: GuideVideo = {
      ...video,
      chapters: [{ title: 'a', steps: [{ action: click }] }]
    }
    expect(
      subtitleCues(
        silent,
        { chapters: [], steps: [{ chapter: 0, index: 0, startMs: 0, actionMs: 0 }] },
        5
      )
    ).toEqual([])
  })
})

describe('WebVTT', () => {
  it('字幕: WEBVTT で始まり、キューの番号なし、末尾は改行 1 つ', () => {
    expect(buildSubtitlesVtt(video, timeline, 9)).toBe(
      [
        'WEBVTT',
        '',
        '00:00:00.800 --> 00:00:02.500',
        '始めます',
        '',
        '00:00:04.000 --> 00:00:05.000',
        '動かします',
        '',
        '00:00:05.000 --> 00:00:09.000',
        '最後です',
        ''
      ].join('\n')
    )
  })

  it('チャプター', () => {
    expect(buildChaptersVtt(video, timeline, 9)).toBe(
      [
        'WEBVTT',
        '',
        '00:00:00.000 --> 00:00:05.000',
        '対局を始める',
        '',
        '00:00:05.000 --> 00:00:09.000',
        '駒を動かす',
        ''
      ].join('\n')
    )
  })
})

describe('buildFfmetadata', () => {
  it('チャプターごとにミリ秒で出す', () => {
    expect(buildFfmetadata(video, timeline, 9)).toBe(
      [
        ';FFMETADATA1',
        '[CHAPTER]',
        'TIMEBASE=1/1000',
        'START=0',
        'END=5000',
        'title=対局を始める',
        '[CHAPTER]',
        'TIMEBASE=1/1000',
        'START=5000',
        'END=9000',
        'title=駒を動かす',
        ''
      ].join('\n')
    )
  })

  it('title の = ; # \\ 改行をエスケープする', () => {
    const tricky: GuideVideo = {
      ...video,
      chapters: [{ title: 'a=b;c#d\\e\nf', steps: video.chapters[0].steps }]
    }
    const text = buildFfmetadata(tricky, { chapters: [], steps: timeline.steps.slice(0, 3) }, 9)
    expect(text).toContain('title=a\\=b\\;c\\#d\\\\e\\\nf\n')
  })
})

describe('buildTimelineJson', () => {
  it('動画の id の昇順、小数 3 桁、チャプターは start', () => {
    const json = buildTimelineJson([
      { id: 'b', durationSeconds: 12.28049, chapters: [{ title: 'x', start: 0 }] },
      {
        id: 'a',
        durationSeconds: 6,
        chapters: [
          { title: 'y', start: 0 },
          { title: 'z', start: 3.0856 }
        ]
      }
    ])
    expect(json.endsWith('}\n')).toBe(true)
    expect(Object.keys(JSON.parse(json))).toEqual(['a', 'b'])
    expect(JSON.parse(json)).toEqual({
      a: {
        durationSeconds: 6,
        chapters: [
          { title: 'y', startSeconds: 0 },
          { title: 'z', startSeconds: 3.086 }
        ]
      },
      b: { durationSeconds: 12.28, chapters: [{ title: 'x', startSeconds: 0 }] }
    })
  })
})

describe('stepLabel', () => {
  it('失敗した場所を日本語で示す（1 始まり）', () => {
    expect(stepLabel(0, '対局を始める', 1)).toBe('チャプター 1「対局を始める」の手順 2')
  })
})
