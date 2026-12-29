import { describe, expect, it } from 'vitest'
import { cpuRecord } from '../../test/records'
import { isLosingStreak } from './losingStreak'

const loss = () => cpuRecord({ level: 3, result: 'loss' })
const win = () => cpuRecord({ level: 3, result: 'win' })

describe('isLosingStreak', () => {
  it('同じレベルに 3 回続けて負けたときだけ', () => {
    expect(isLosingStreak([loss(), loss()])).toBe(false)
    expect(isLosingStreak([loss(), loss(), loss()])).toBe(true)
    expect(isLosingStreak([loss(), win(), loss(), loss()])).toBe(false)
  })

  it('違うレベルと駒落ちの対局は数えず、人との対局のあとは出さない', () => {
    const other = cpuRecord({ level: 5, result: 'loss' })
    expect(isLosingStreak([loss(), other, loss(), loss()])).toBe(true)
    expect(isLosingStreak([other, loss(), loss(), loss()])).toBe(false)
    expect(isLosingStreak([{ ...loss(), handicap: 'two' }, loss(), loss(), loss()])).toBe(false)
    expect(isLosingStreak([{ ...loss(), cpu: undefined }, loss(), loss(), loss()])).toBe(false)
    expect(isLosingStreak([])).toBe(false)
  })
})
