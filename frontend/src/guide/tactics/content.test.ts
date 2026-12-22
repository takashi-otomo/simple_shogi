import { describe, expect, it } from 'vitest'
import { adjustProblems } from '../adjust'
import { GUIDE } from '../content'
import { allGuideShots } from '../shots'
import { readScenario } from '../scenarioFromUrl'
import { tacticSceneShot } from '../steps'
import { GUIDE_TACTICS } from './content'
import { TACTIC_MOVES } from './sequences'

const scenes = GUIDE_TACTICS.flatMap((tactic) =>
  tactic.scenes.map((scene) => [tactic, scene] as const)
)

describe('GUIDE_TACTICS', () => {
  it('戦法の id は一意で、指し手の列がある', () => {
    const ids = GUIDE_TACTICS.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const tactic of GUIDE_TACTICS) {
      expect(TACTIC_MOVES[tactic.id].length, tactic.id).toBeGreaterThan(0)
      expect(tactic.title.trim()).not.toBe('')
      expect(tactic.summary.trim()).not.toBe('')
      expect(tactic.scenes.length).toBeGreaterThan(0)
    }
  })

  it('画像の id は、遊び方と戦法の全体で重複しない', () => {
    const ids = allGuideShots().map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    const guideIds = GUIDE.sections.flatMap((s) =>
      s.steps.flatMap((st) => (st.shot ? [st.shot.id] : []))
    )
    for (const [, scene] of scenes) expect(guideIds).not.toContain(scene.id)
  })

  it('画像の id は、戦法の id で始まる（bougin-01 の形）', () => {
    for (const [tactic, scene] of scenes)
      expect(scene.id).toMatch(new RegExp(`^${tactic.id}-\\d{2}$`))
  })

  it('撮影の一覧に、戦法の場面が tactic:<id>:<ply> として含まれる', () => {
    const shots = allGuideShots()
    for (const [tactic, scene] of scenes) {
      expect(shots).toContainEqual(tacticSceneShot(tactic, scene))
      expect(
        readScenario(`?scenario=${shots.find((s) => s.id === scene.id)!.scenario}`, true)
      ).not.toBeNull()
    }
  })

  it.each(scenes.map(([t, s]) => [s.id, t, s] as const))(
    '%s: ply が範囲内、番号が 1 から連番、cell の注釈に expect がある、adjust が正しい',
    (_, tactic, scene) => {
      expect(Number.isInteger(scene.ply)).toBe(true)
      expect(scene.ply).toBeGreaterThanOrEqual(1)
      expect(scene.ply).toBeLessThanOrEqual(TACTIC_MOVES[tactic.id].length)
      expect(scene.title.trim()).not.toBe('')
      expect(scene.body.length).toBeGreaterThan(0)
      expect(scene.alt.trim()).not.toBe('')
      expect(scene.highlights.length).toBeGreaterThan(0)
      expect(scene.highlights.map((h) => h.label)).toEqual(scene.highlights.map((_, i) => i + 1))
      for (const h of scene.highlights) {
        expect(h.caption.trim()).not.toBe('')
        if ('css' in h.target && h.target.css.includes('.board [aria-label^=')) {
          expect(h.expect, `番号 ${h.label}`).toBeTruthy()
        }
        if (h.adjust) expect(adjustProblems(h.adjust), `番号 ${h.label}`).toEqual([])
      }
    }
  )
})

describe('指し手と場面の対応（#72）', () => {
  it.each(GUIDE_TACTICS.map((t) => [t.id, t] as const))(
    '%s: 最後の場面の手数が指し手の数と同じ（場面に使われない余分な手を残さない）',
    (id, tactic) => {
      expect(tactic.scenes.at(-1)!.ply).toBe(TACTIC_MOVES[id as keyof typeof TACTIC_MOVES].length)
    }
  )
})

describe('注釈のポイント（#72）', () => {
  it.each(GUIDE_TACTICS.map((t) => [t.id, t] as const))(
    '%s: すべての注釈に、45 字以内のポイントがある',
    (_id, tactic) => {
      for (const scene of tactic.scenes) {
        for (const h of scene.highlights) {
          expect(h.point, `${scene.id} ${h.caption}`).toBeTruthy()
          expect(h.point!.length, `${scene.id} ${h.caption}`).toBeLessThanOrEqual(45)
        }
      }
    }
  )
})

describe('王将の字の書き分け（先手は王、後手は玉）', () => {
  it('戦法ガイドの文に「後手の王」「先手の玉」が出てこない', () => {
    const text = JSON.stringify(GUIDE_TACTICS)
    expect(text).not.toMatch(/後手の王(?!手)/)
    expect(text).not.toMatch(/先手の玉/)
  })

  it('遊び方ガイドの文に「後手の王」「先手の玉」が出てこない', () => {
    const text = JSON.stringify(GUIDE)
    expect(text).not.toMatch(/後手の王(?!手)/)
    expect(text).not.toMatch(/先手の玉/)
  })
})
