import { describe, expect, it } from 'vitest'
import { GUIDE } from './content'
import { applyPronunciation, PRONUNCIATION } from './pronunciation'

const narrations = GUIDE.sections.flatMap((section) =>
  (section.video?.chapters ?? []).flatMap((chapter) =>
    chapter.steps.flatMap((step) => ('narration' in step && step.narration ? [step.narration] : []))
  )
)

describe('applyPronunciation', () => {
  it('「▲」「△」は読まない', () => {
    expect(applyPronunciation('▲7六歩と△3四歩')).toBe('7六歩と3四歩')
  })

  it('「成る」は「なる」と読む', () => {
    expect(applyPronunciation('「成る」を押します')).toBe('「なる」を押します')
    expect(applyPronunciation('成ります')).toBe('なります')
  })

  it('置き換えの対象がない文はそのまま返す', () => {
    expect(applyPronunciation('駒を動かします')).toBe('駒を動かします')
  })

  it('配列の順に置き換える（長い語を先に置く）', () => {
    const index = (from: string) => PRONUNCIATION.findIndex(([f]) => f === from)
    for (const [i, [from]] of PRONUNCIATION.entries()) {
      for (const [j, [other]] of PRONUNCIATION.entries()) {
        if (i !== j && other.includes(from) && other !== from) {
          expect(index(other)).toBeLessThan(index(from))
        }
      }
    }
  })

  it('すべての動画の narration に適用しても、「▲」「△」が残らず、空にならない', () => {
    expect(narrations.length).toBeGreaterThan(0)
    for (const text of narrations) {
      const spoken = applyPronunciation(text)
      expect(spoken).not.toMatch(/[▲△]/)
      expect(spoken.trim()).not.toBe('')
    }
  })
})
