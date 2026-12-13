import { describe, expect, it } from 'vitest'
import type { GuideVideo } from '../../src/guide/types'
import { checkNarrationOverlap, stepEndMs } from './narration'

describe('stepEndMs', () => {
  it('音声が短ければ、操作 + 待ち時間', () => {
    expect(stepEndMs({ startMs: 1000, actionMs: 1700, pauseMs: 1500, voiceDurationMs: 1000 })).toBe(
      3200
    )
  })

  it('音声が長ければ、開始 + 音声の長さ + 0.3 秒', () => {
    expect(stepEndMs({ startMs: 1000, actionMs: 1700, pauseMs: 1500, voiceDurationMs: 4000 })).toBe(
      5300
    )
  })

  it('音声がなければ、操作 + 待ち時間', () => {
    expect(stepEndMs({ startMs: 0, actionMs: 600, pauseMs: 1500 })).toBe(2100)
  })

  it('wait の操作は、待つ時間の終わりから待ち時間を数える', () => {
    expect(stepEndMs({ startMs: 0, actionMs: 100, actionDurationMs: 2000, pauseMs: 1500 })).toBe(
      3600
    )
  })
})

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
const timelineWith = (voices: ({ startMs: number; durationMs: number } | undefined)[]) => ({
  chapters: [],
  steps: [
    { chapter: 0, index: 0, startMs: 0, actionMs: 0, voice: voices[0] },
    { chapter: 0, index: 1, startMs: 3000, actionMs: 3000 },
    { chapter: 1, index: 0, startMs: 5000, actionMs: 5000, voice: voices[1] }
  ]
})

describe('checkNarrationOverlap', () => {
  it('重ならず、動画の長さに収まれば問題なし', () => {
    const t = timelineWith([
      { startMs: 0, durationMs: 2500 },
      { startMs: 5000, durationMs: 2000 }
    ])
    expect(checkNarrationOverlap(video, t, 8000)).toEqual([])
  })

  it('次の音声の開始に食い込めば、場所付きで報告する', () => {
    const t = timelineWith([
      { startMs: 0, durationMs: 5200 },
      { startMs: 5000, durationMs: 1000 }
    ])
    const problems = checkNarrationOverlap(video, t, 8000)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('チャプター 1「最初」の手順 1')
    expect(problems[0]).toContain('チャプター 2「次」の手順 1')
  })

  it('最後の音声が動画の長さを超えれば報告する', () => {
    const t = timelineWith([
      { startMs: 0, durationMs: 1000 },
      { startMs: 5000, durationMs: 3500 }
    ])
    const problems = checkNarrationOverlap(video, t, 8000)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('チャプター 2「次」の手順 1')
    expect(problems[0]).toContain('動画の長さ')
  })

  it('ちょうど接するのは問題にしない', () => {
    const t = timelineWith([
      { startMs: 0, durationMs: 5000 },
      { startMs: 5000, durationMs: 3000 }
    ])
    expect(checkNarrationOverlap(video, t, 8000)).toEqual([])
  })

  it('台本があるのに音声の記録がなければ報告する', () => {
    const t = timelineWith([{ startMs: 0, durationMs: 1000 }, undefined])
    const problems = checkNarrationOverlap(video, t, 8000)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('チャプター 2「次」の手順 1')
  })
})
