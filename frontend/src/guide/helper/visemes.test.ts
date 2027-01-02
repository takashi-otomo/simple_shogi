import { describe, expect, it } from 'vitest'
import { speechSeconds, visemes, yomiAfter } from './visemes'

const shapes = (yomi: string) => visemes(yomi).map((v) => v.shape)

describe('visemes', () => {
  it('かなを、母音の口の形にする', () => {
    expect(shapes('かきくけこ')).toEqual(['a', 'i', 'u', 'e', 'o'])
  })

  it('ま・ば・ぱ行は、音の前に唇を閉じる', () => {
    expect(visemes('ま')).toMatchObject([{ shape: 'n', lipsShut: true }, { shape: 'a' }])
    expect(shapes('ぱ')).toEqual(['n', 'a'])
  })

  it('のばす音は、前の口のままにする', () => {
    expect(shapes('どう')).toEqual(['o', 'o'])
    expect(shapes('せい')).toEqual(['e', 'e'])
    expect(shapes('すー')).toEqual(['u', 'u'])
    // 「あい」の「い」や「いう」の「う」は、のばす音ではない
    expect(shapes('あい')).toEqual(['a', 'i'])
    expect(shapes('いう')).toEqual(['i', 'u'])
  })

  it('小さい「ゃゅょ」は、前の音とまとめて 1 つにする', () => {
    expect(shapes('きょう')).toEqual(['o', 'o'])
    // 唇を閉じる音は、閉じる形を残す
    expect(shapes('びょう')).toEqual(['n', 'o', 'o'])
  })

  it('句読点では口を閉じ、句点のほうを長く休む', () => {
    const [comma, period] = visemes('、。')
    expect([comma.shape, period.shape]).toEqual(['n', 'n'])
    expect(period.seconds).toBeGreaterThan(comma.seconds)
  })

  it('話す長さは、音の長さの合計', () => {
    expect(speechSeconds('')).toBe(0)
    expect(speechSeconds('あい')).toBeCloseTo(0.23)
  })

  it('途中から話すときは、話した割合の分だけ、読みの先を落とす', () => {
    expect(yomiAfter('かきくけこ', 0)).toBe('かきくけこ')
    expect(yomiAfter('かきくけこ', 0.6)).toBe('けこ')
    expect(yomiAfter('かきくけこ', 1)).toBe('')
  })
})
