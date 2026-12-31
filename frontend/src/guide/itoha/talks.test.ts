import { describe, expect, it } from 'vitest'
import { GUIDE } from '../content'
import { ITOHA_TALKS } from './talks'

const shots = GUIDE.sections.flatMap((s) => s.steps.flatMap((step) => step.shot ?? []))

describe('ITOHA_TALKS', () => {
  it('「対局を始める」と「持ち駒を打つ」の図に付ける', () => {
    expect(Object.keys(ITOHA_TALKS)).toEqual(['start-dialog', 'drop-select'])
  })

  it.each(Object.entries(ITOHA_TALKS))('%s: 図の番号ごとに、せりふが 1 つある', (id, talk) => {
    const shot = shots.find((s) => s.id === id)
    expect(shot).toBeDefined()
    expect(talk.points).toHaveLength(shot!.highlights.length)
  })

  it.each(Object.values(ITOHA_TALKS).flatMap((t) => [t.greeting, ...t.points]))(
    '読みは、ひらがなと句読点だけで書く: $text',
    ({ text, yomi }) => {
      expect(yomi).toMatch(/^[ぁ-んー、。]+$/)
      // 文の切れ目がそろっていれば、口と文字が大きくずれない
      expect(yomi.match(/。/g)?.length).toBe(text.match(/。/g)?.length)
    }
  )

  it('幅 360px のスマホの吹き出し（1 行 13 字）で 3 行に収まる長さにする', () => {
    const width = (text: string) =>
      [...text].reduce((sum, char) => sum + (/[ -~]/.test(char) ? 0.5 : 1), 0)
    const texts = Object.values(ITOHA_TALKS).flatMap(({ greeting, points }) =>
      [greeting, ...points].map(({ text }) => text)
    )
    expect(texts.filter((text) => width(text) > 13 * 3)).toEqual([])
  })
})
