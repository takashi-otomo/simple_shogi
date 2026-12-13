import { describe, expect, it } from 'vitest'
import { GUIDE } from './content'
import { SCENARIOS } from './scenarios'
import { stepPauseSeconds, type GuideVideoTimeline } from './types'
import timelineJson from './videoTimeline.json'

const timeline = timelineJson as Record<string, GuideVideoTimeline>

const steps = GUIDE.sections.flatMap((section) => section.steps)
const shots = steps.flatMap((step) => (step.shot ? [step.shot] : []))

describe('GUIDE', () => {
  it('主な操作のセクションがそろっている', () => {
    expect(GUIDE.sections.map((section) => section.title)).toEqual([
      '対局を始める',
      '駒を動かす',
      '持ち駒を打つ',
      '成る',
      '王手と詰み',
      '待った・投了・やり直し',
      '千日手',
      '棋譜と対局履歴'
    ])
  })

  it('セクションの id と shot の id が一意', () => {
    for (const ids of [GUIDE.sections.map((s) => s.id), shots.map((s) => s.id)]) {
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  describe('音声', () => {
    const { voice } = GUIDE

    it('VOICEVOX の話者が決まっている', () => {
      expect(voice.engine).toBe('voicevox')
      expect(voice.speakerName).not.toBe('')
    })

    it('速さ・抑揚・音量が範囲内', () => {
      expect(voice.speedScale).toBeGreaterThanOrEqual(0.5)
      expect(voice.speedScale).toBeLessThanOrEqual(2)
      expect(voice.intonationScale).toBeGreaterThanOrEqual(0)
      expect(voice.intonationScale).toBeLessThanOrEqual(2)
      expect(voice.volumeScale).toBeGreaterThan(0)
    })

    it('効果音の音量は 0 より大きく、読み上げより小さい（1 未満）', () => {
      expect(voice.sfxVolume).toBeGreaterThan(0)
      expect(voice.sfxVolume).toBeLessThan(1)
    })
  })

  describe('動画', () => {
    const videos = GUIDE.sections.flatMap((s) => (s.video ? [s.video] : []))

    it('3 本あり、セクション start・drop・promotion にある', () => {
      expect(GUIDE.sections.filter((s) => s.video).map((s) => [s.id, s.video!.id])).toEqual([
        ['start', 'start-and-move'],
        ['drop', 'drop-piece'],
        ['promotion', 'promotion-choice']
      ])
    })

    it('動画の id は一意で、shot の id とも重ならない', () => {
      const ids = videos.map((v) => v.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const shot of shots) expect(ids).not.toContain(shot.id)
    })

    it.each(videos.map((v) => [v.id, v] as const))(
      '%s: すべての手順に、40 文字以下で「。」で終わる字幕がある',
      (_, video) => {
        for (const step of video.chapters.flatMap((c) => c.steps)) {
          expect(step.narration?.trim()).toBeTruthy()
          expect(step.narration!.length).toBeLessThanOrEqual(40)
          expect(step.narration!.endsWith('。')).toBe(true)
        }
      }
    )

    it.each(videos.map((v) => [v.id, v] as const))('%s: 合計時間の目安が 40 秒未満', (_, video) => {
      const steps = video.chapters.flatMap((c) => c.steps)
      const total =
        steps.reduce((sum, step) => sum + stepPauseSeconds(step), 0) + steps.length * 0.65
      expect(total).toBeLessThan(40)
    })

    it.each(videos.map((v) => [v.id, v] as const))(
      '%s: videoTimeline.json のチャプターの数と題名が一致する',
      (_, video) => {
        expect(timeline[video.id]).toBeDefined()
        expect(timeline[video.id].chapters.map((c) => c.title)).toEqual(
          video.chapters.map((c) => c.title)
        )
      }
    )

    it.each(videos.map((v) => [v.id, v] as const))(
      '%s: scenario と poster が存在し、チャプターと操作がある',
      (_, video) => {
        expect(Object.keys(SCENARIOS)).toContain(video.scenario)
        expect(shots.map((s) => s.id)).toContain(video.poster)
        expect(video.title.trim()).not.toBe('')
        expect(video.chapters.length).toBeGreaterThan(0)
        for (const chapter of video.chapters) {
          expect(chapter.title.trim()).not.toBe('')
          expect(chapter.steps.length).toBeGreaterThan(0)
          for (const step of chapter.steps) {
            if (step.action.type === 'wait') expect(step.action.seconds).toBeGreaterThan(0)
            if (step.pauseAfter !== undefined) expect(step.pauseAfter).toBeGreaterThan(0)
          }
        }
      }
    )
  })

  it('すべての shot の scenario が SCENARIOS にある', () => {
    for (const shot of shots) expect(Object.keys(SCENARIOS)).toContain(shot.scenario)
  })

  it.each(shots.map((shot) => [shot.id, shot] as const))(
    '%s: 番号は 1 から連番で、説明と代替テキストが空でない',
    (_, shot) => {
      expect(shot.highlights.length).toBeGreaterThan(0)
      expect(shot.highlights.map((h) => h.label)).toEqual(shot.highlights.map((_, i) => i + 1))
      for (const h of shot.highlights) expect(h.caption.trim()).not.toBe('')
      expect(shot.alt.trim()).not.toBe('')
    }
  )

  it('すべてのステップに見出しと本文がある', () => {
    for (const step of steps) {
      expect(step.title).not.toBe('')
      expect(step.body.length).toBeGreaterThan(0)
    }
  })
})
