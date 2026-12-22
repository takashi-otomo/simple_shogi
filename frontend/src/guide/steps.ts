/** ガイドの手順・場面・声の設定から決まる値 */
import { GUIDE_VIDEO_STEP_PAUSE, NARRATION_CHARS_PER_SECOND } from './config'
import type {
  GuideShot,
  GuideTactic,
  GuideTacticScene,
  GuideVideoSfx,
  GuideVideoStep,
  GuideVoiceSettings
} from './types'

/** 手順の効果音（省略時の既定を含む） */
export function stepSfx(step: GuideVideoStep): GuideVideoSfx {
  return step.sfx ?? (step.action.type === 'click' ? 'click' : 'none')
}

/**
 * 操作のあとに待つ秒数。字幕があれば、読み終わるまでの時間（文字数 ÷ NARRATION_CHARS_PER_SECOND、
 * 0.1 秒単位で切り上げ）より短くしない
 */
export function stepPauseSeconds(step: GuideVideoStep): number {
  const base = step.pauseAfter ?? GUIDE_VIDEO_STEP_PAUSE
  if (!step.narration) return base
  const reading = Math.ceil((step.narration.length / NARRATION_CHARS_PER_SECOND) * 10) / 10
  return Math.max(base, reading)
}

/** 戦法の場面を、撮影の 1 枚（GuideShot）にする */
export function tacticSceneShot(tactic: GuideTactic, scene: GuideTacticScene): GuideShot {
  return {
    id: scene.id,
    scenario: `tactic:${tactic.id}:${scene.ply}`,
    highlights: scene.highlights,
    alt: scene.alt
  }
}

/** クレジット表記（例: 「VOICEVOX:冥鳴ひまり」）。「遊び方」とマニュアルの末尾に出す */
export function voiceCredit(voice: GuideVoiceSettings): string {
  return `VOICEVOX:${voice.speakerName}`
}
