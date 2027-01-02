import { afterEach, describe, expect, it, vi } from 'vitest'
import { findHelper, HELPERS, nextHelper } from './helpers'

/** 絵は、公開用の組み立てでだけ差し込む。手元にあってもなくても、同じ結果にする */
const pictures = vi.hoisted(() => ({ present: true }))
vi.mock('../fullbody/loadEngine', () => ({
  hasPictures: () => pictures.present,
  preloadEngine: async () => {}
}))

const { itoha, kyoko } = HELPERS

describe('案内役の候補', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    pictures.present = true
  })

  it('ふだんは、イトハと京子さんの 2 人で交代する', () => {
    expect(nextHelper(itoha)).toBe(kyoko)
    expect(nextHelper(kyoko)).toBe(itoha)
  })

  it('有効にして、絵を差し込んだときは、ナルが 3 人目に入る', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    const third = nextHelper(kyoko)
    expect(third.id).toBe('naru')
    expect(third.stands).toBe(true)
    expect(nextHelper(third)).toBe(itoha)
    expect(findHelper('naru')).toBe(third)
  })

  it('公開するビルドでも、同じ条件で出す', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    vi.stubEnv('DEV', false)
    expect(nextHelper(kyoko).id).toBe('naru')
  })

  it('絵がなければ、有効にしても出さない', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    pictures.present = false
    expect(nextHelper(kyoko)).toBe(itoha)
    expect(findHelper('naru')).toBe(itoha)
  })

  it('選んでいた人がいないときは、イトハに戻す', () => {
    expect(findHelper('naru')).toBe(itoha)
    expect(findHelper(undefined)).toBe(itoha)
    expect(findHelper('kyoko')).toBe(kyoko)
  })
})
