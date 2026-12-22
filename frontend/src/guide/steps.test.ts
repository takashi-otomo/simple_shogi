import { describe, expect, it } from 'vitest'
import { GUIDE_VIDEO_STEP_PAUSE } from './config'
import { stepPauseSeconds, stepSfx, tacticSceneShot, voiceCredit } from './steps'
import { GUIDE } from './content'
import { GUIDE_TACTICS } from './tactics/content'
import type { GuideVideoStep } from './types'

const click: GuideVideoStep = { action: { type: 'click', target: { css: '.board' } } }
const wait: GuideVideoStep = { action: { type: 'wait', seconds: 1 } }

describe('stepSfx', () => {
  it('省略時は、クリックなら click、それ以外は none', () => {
    expect(stepSfx(click)).toBe('click')
    expect(stepSfx(wait)).toBe('none')
  })

  it('指定があれば、それを使う', () => {
    expect(stepSfx({ ...click, sfx: 'none' })).toBe('none')
    expect(stepSfx({ ...wait, sfx: 'success' })).toBe('success')
  })
})

describe('stepPauseSeconds', () => {
  it('字幕がなければ、指定か既定の秒数', () => {
    expect(stepPauseSeconds(wait)).toBe(GUIDE_VIDEO_STEP_PAUSE)
    expect(stepPauseSeconds({ ...wait, pauseAfter: 0.3 })).toBe(0.3)
  })

  it('字幕を読み終わる時間（1 秒 6 文字、0.1 秒単位で切り上げ）より短くしない', () => {
    const narration = 'あ'.repeat(20)
    expect(stepPauseSeconds({ ...wait, narration })).toBe(3.4)
    expect(stepPauseSeconds({ ...wait, narration, pauseAfter: 5 })).toBe(5)
  })
})

describe('tacticSceneShot', () => {
  it('戦法の id と手数から、撮影の 1 枚を作る', () => {
    const [tactic] = GUIDE_TACTICS
    const [scene] = tactic.scenes
    expect(tacticSceneShot(tactic, scene)).toEqual({
      id: scene.id,
      scenario: `tactic:${tactic.id}:${scene.ply}`,
      highlights: scene.highlights,
      alt: scene.alt
    })
  })
})

describe('voiceCredit', () => {
  it('「VOICEVOX:話者名」の形にする', () => {
    expect(voiceCredit({ ...GUIDE.voice, speakerName: '冥鳴ひまり' })).toBe('VOICEVOX:冥鳴ひまり')
  })
})
