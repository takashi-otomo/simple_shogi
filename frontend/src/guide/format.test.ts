import { describe, expect, it } from 'vitest'
import { circledNumber, formatTimestamp } from './format'

describe('formatTimestamp', () => {
  it.each([
    [0, '0:00'],
    [0.802, '0:00'],
    [3.085, '0:03'],
    [59.99, '0:59'],
    [65, '1:05']
  ])('%s 秒 → %s（秒は切り捨て）', (seconds, expected) => {
    expect(formatTimestamp(seconds)).toBe(expected)
  })
})

describe('circledNumber', () => {
  it.each([
    [1, '①'],
    [9, '⑨'],
    [20, '⑳']
  ])('%i は %s', (n, expected) => {
    expect(circledNumber(n)).toBe(expected)
  })
})
