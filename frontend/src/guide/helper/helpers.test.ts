import { afterEach, describe, expect, it, vi } from 'vitest'
import { findHelper, HELPERS, nextHelper } from './helpers'

const { itoha, kyoko } = HELPERS

describe('案内役の候補', () => {
  afterEach(() => void vi.unstubAllEnvs())

  it('ふだんは、イトハと京子さんの 2 人で交代する', () => {
    expect(nextHelper(itoha)).toBe(kyoko)
    expect(nextHelper(kyoko)).toBe(itoha)
  })

  it('手元で有効にしたときだけ、全身の案内役が 3 人目に入る', () => {
    vi.stubEnv('VITE_GUIDE_FULLBODY', 'on')
    const third = nextHelper(kyoko)
    expect(third.id).toBe('fullbody')
    expect(third.stands).toBe(true)
    expect(nextHelper(third)).toBe(itoha)
    expect(findHelper('fullbody')).toBe(third)
  })

  it('公開するビルドでは、有効にしても出さない', () => {
    vi.stubEnv('VITE_GUIDE_FULLBODY', 'on')
    vi.stubEnv('DEV', false)
    expect(nextHelper(kyoko)).toBe(itoha)
  })

  it('選んでいた人がいないときは、イトハに戻す', () => {
    expect(findHelper('fullbody')).toBe(itoha)
    expect(findHelper(undefined)).toBe(itoha)
    expect(findHelper('kyoko')).toBe(kyoko)
  })
})
