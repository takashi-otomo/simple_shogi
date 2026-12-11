import { describe, expect, it } from 'vitest'
import { GUIDE } from './content'
import { SCENARIOS } from './scenarios'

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
