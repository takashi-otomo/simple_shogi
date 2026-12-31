import { describe, expect, it } from 'vitest'
import { adjustProblems } from './adjust'
import { GUIDE } from './content'
import { SCENARIOS } from './scenarios'
import { GUIDE_CAMERA_MAX_ZOOM, GUIDE_TELOP_MAX_CHARS, GUIDE_TELOP_MAX_PER_VIDEO } from './config'
import { stepPauseSeconds } from './steps'
import type { GuideVideoStep, GuideVideoTimeline } from './types'
import timelineJson from './videoTimeline.json'

const timeline = timelineJson as Record<string, GuideVideoTimeline>

/** カメラの指定の問題を日本語の文で返す（なければ空）。手順は動画の通し順（チャプターをまたぐ） */
function checkCameras(steps: GuideVideoStep[]): string[] {
  const problems: string[] = []
  let zoomed = false
  let used = false
  steps.forEach((step, i) => {
    const camera = step.camera
    if (camera === undefined) return
    const label = `手順 ${i + 1}`
    if (camera === 'reset') {
      if (!zoomed) problems.push(`${label}: 全体のまま 'reset' しています`)
      zoomed = false
      return
    }
    used = true
    zoomed = true
    const zoom = camera.zoom
    if (zoom !== undefined && !(zoom >= 1 && zoom <= GUIDE_CAMERA_MAX_ZOOM)) {
      problems.push(`${label}: zoom が 1〜${GUIDE_CAMERA_MAX_ZOOM} の範囲外です（${zoom}）`)
    }
  })
  if (used && zoomed) problems.push("最後の camera が 'reset' ではありません")
  return problems
}

const steps = GUIDE.sections.flatMap((section) => section.steps)
const shots = steps.flatMap((step) => (step.shot ? [step.shot] : []))

describe('GUIDE', () => {
  it('主な操作のセクションがそろっている', () => {
    expect(GUIDE.sections.map((section) => section.title)).toEqual([
      '対局を始める',
      'スマートフォンで広く使う',
      'CPU と対局する',
      '駒を動かす',
      '駒ごとの動き方',
      '持ち駒を打つ',
      '成る',
      '王手と詰み',
      '待った・投了・やり直し',
      '利きを見る',
      '千日手',
      '棋譜と対局履歴',
      '詰将棋を解く'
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

    describe('テロップ', () => {
      const withTelops = videos.map((v) => {
        const steps = v.chapters.flatMap((c) => c.steps)
        return [v.id, steps] as const
      })

      it('少なくとも 1 本の動画にテロップがある', () => {
        expect(withTelops.some(([, steps]) => steps.some((s) => s.telop))).toBe(true)
      })

      it.each(withTelops)(
        '%s: テロップの文字が空でなく、改行がなく、文字数の上限以内',
        (_, steps) => {
          for (const step of steps) {
            if (!step.telop) continue
            const { text } = step.telop
            expect(text.trim()).not.toBe('')
            expect(text).not.toMatch(/[\r\n]/)
            expect([...text].length).toBeLessThanOrEqual(GUIDE_TELOP_MAX_CHARS)
          }
        }
      )

      it.each(withTelops)('%s: テロップの数が 1 本あたりの上限以内', (_, steps) => {
        expect(steps.filter((s) => s.telop).length).toBeLessThanOrEqual(GUIDE_TELOP_MAX_PER_VIDEO)
      })

      it.each(withTelops)('%s: steps が 1 以上の整数で、最後の手順を越えない', (_, steps) => {
        steps.forEach((step, i) => {
          const n = step.telop?.steps
          if (n === undefined) return
          expect(Number.isInteger(n)).toBe(true)
          expect(n).toBeGreaterThanOrEqual(1)
          expect(i + n).toBeLessThanOrEqual(steps.length)
        })
      })

      it.each(withTelops)('%s: テロップの表示区間が重ならない', (_, steps) => {
        let lastEnd = 0
        steps.forEach((step, i) => {
          if (!step.telop) return
          expect(i).toBeGreaterThanOrEqual(lastEnd)
          lastEnd = i + (step.telop.steps ?? 1)
        })
      })

      it.each(withTelops)('%s: テロップが同じ手順の字幕と同じ文ではない', (_, steps) => {
        for (const step of steps) {
          if (!step.telop) continue
          expect(step.telop.text).not.toBe(step.narration)
          expect(`${step.telop.text}。`).not.toBe(step.narration)
        }
      })
    })
  })

  describe('カメラ', () => {
    const videos = GUIDE.sections.flatMap((s) => (s.video ? [s.video] : []))
    const target = { css: '.board' }
    const stepOf = (camera?: GuideVideoStep['camera']): GuideVideoStep => ({
      action: { type: 'wait', seconds: 1 },
      narration: 'あ。',
      ...(camera !== undefined && { camera })
    })

    it.each(videos.map((v) => [v.id, v] as const))(
      '%s: カメラを使っていれば、倍率が範囲内で、最後が reset で、全体のまま reset しない',
      (_, video) => {
        const all = video.chapters.flatMap((c) => c.steps)
        expect(checkCameras(all)).toEqual([])
      }
    )

    it('倍率が 1〜上限の範囲なら問題ない', () => {
      expect(
        checkCameras([stepOf({ target, zoom: 1 }), stepOf({ target, zoom: 2 }), stepOf('reset')])
      ).toEqual([])
      expect(checkCameras([stepOf({ target }), stepOf('reset')])).toEqual([])
    })

    it('倍率が 1 未満や上限超えは問題になる', () => {
      expect(checkCameras([stepOf({ target, zoom: 0.9 }), stepOf('reset')])).toHaveLength(1)
      expect(
        checkCameras([stepOf({ target, zoom: GUIDE_CAMERA_MAX_ZOOM + 0.1 }), stepOf('reset')])
      ).toHaveLength(1)
    })

    it('target 付きのあと、最後が reset でなければ問題になる', () => {
      expect(checkCameras([stepOf({ target }), stepOf()])).toHaveLength(1)
      expect(checkCameras([stepOf({ target }), stepOf('reset'), stepOf({ target })])).toHaveLength(
        1
      )
    })

    it('全体のまま reset すると問題になる', () => {
      expect(checkCameras([stepOf('reset')])).toHaveLength(1)
      expect(checkCameras([stepOf({ target }), stepOf('reset'), stepOf('reset')])).toHaveLength(1)
    })

    it('カメラを使わない動画は問題ない', () => {
      expect(checkCameras([stepOf(), stepOf()])).toEqual([])
    })
  })

  it('すべての shot の scenario が SCENARIOS にある', () => {
    for (const shot of shots) expect(Object.keys(SCENARIOS)).toContain(shot.scenario)
  })

  it.each(shots.map((shot) => [shot.id, shot] as const))(
    '%s: 番号は 1 から連番で、説明と代替テキストが空でなく、手動調整の値が正しい',
    (_, shot) => {
      expect(shot.highlights.length).toBeGreaterThan(0)
      expect(shot.highlights.map((h) => h.label)).toEqual(shot.highlights.map((_, i) => i + 1))
      for (const h of shot.highlights) expect(h.caption.trim()).not.toBe('')
      for (const h of shot.highlights) {
        if (h.adjust) expect(adjustProblems(h.adjust), `番号 ${h.label}`).toEqual([])
      }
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
