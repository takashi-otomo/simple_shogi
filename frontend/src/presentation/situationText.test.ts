import { describe, expect, it } from 'vitest'
import { situationText } from './situationText'

describe('situationText', () => {
  it.each([
    [{ score: 0 }, '互角'],
    [{ score: -199 }, '互角'],
    [{ score: 200 }, '▲ 有利'],
    [{ score: -200 }, '△ 有利'],
    [{ score: 1000 }, '▲ 大きく有利'],
    [{ score: -3000 }, '△ 大きく有利'],
    [{ score: -3000, mate: 'gote' as const }, '△ の詰み']
  ])('%j は「%s」', (evaluation, text) => {
    expect(situationText(evaluation)).toBe(text)
  })
})
