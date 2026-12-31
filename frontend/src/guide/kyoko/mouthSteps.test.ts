import { describe, expect, it } from 'vitest'
import { speechSeconds } from '../helper/visemes'
import { mouthSteps } from './mouthSteps'

const opens = (yomi: string) => mouthSteps(yomi).map(({ open }) => open)

describe('mouthSteps', () => {
  it('文字を出す速さとそろうように、長さの合計を読みと同じにする', () => {
    const yomi = 'まちのほうそうしょの、みやうちきょうこです。'
    const total = mouthSteps(yomi).reduce((sum, { seconds }) => sum + seconds, 0)
    expect(total).toBeCloseTo(speechSeconds(yomi))
  })

  it('同じ母音が続いても、子音のたびに口を少し閉じる', () => {
    const steps = mouthSteps('こともの')
    expect(steps.filter(({ shape }) => shape === 'o')).toHaveLength(7)
    const values = opens('ことの')
    expect(values[0]).toBeLessThan(values[1])
    expect(values[2]).toBeLessThan(values[1])
    expect(values[2]).toBeLessThan(values[3])
  })

  it('のばす音は、開いたままにせず、ゆるめる', () => {
    const [, vowel, long] = mouthSteps('そう')
    expect(long.shape).toBe('o')
    expect(long.open).toBeLessThan(vowel.open)
  })

  it('ま・ば・ぱ行では、唇をほぼ閉じる', () => {
    expect(Math.min(...opens('ま'))).toBeLessThan(0.15)
    expect(Math.min(...opens('か'))).toBeGreaterThan(0.5)
  })
})
