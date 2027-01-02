import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AchievementId } from '../../domain/record/types'
import { availableHelpers, findHelper, HELPERS, nextHelper } from './helpers'
import { arrivedHelpers } from './rewards'

/** 絵とモデルは、公開用の組み立てでだけ差し込む。手元にあってもなくても、同じ結果にする */
const placed = vi.hoisted(() => ({ naru: true, models: ['witch', 'devil'] }))
vi.mock('../fullbody/loadEngine', () => ({
  hasPictures: () => placed.naru,
  preloadEngine: async () => {}
}))
vi.mock('../three/models', () => ({
  modelFiles: (id: string) =>
    placed.models.includes(id) ? { 'model.gltf': `/${id}.gltf` } : undefined
}))

const { itoha, kyoko } = HELPERS
const achieved = (...ids: AchievementId[]) =>
  Object.fromEntries(ids.map((id) => [id, { achievedAt: '2027-01-02T00:00:00Z', usedUndo: false }]))
const ids = (...goals: AchievementId[]) => availableHelpers(achieved(...goals)).map(({ id }) => id)

describe('案内役の候補', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    placed.naru = true
    placed.models = ['witch', 'devil']
  })

  it('ふだんは、イトハと京子さんの 2 人で交代する', () => {
    const helpers = availableHelpers({})
    expect(nextHelper(helpers, itoha)).toBe(kyoko)
    expect(nextHelper(helpers, kyoko)).toBe(itoha)
  })

  it('有効にして、絵を差し込んだときは、ナルが 3 人目に入る', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    const helpers = availableHelpers({})
    const third = nextHelper(helpers, kyoko)
    expect(third.id).toBe('naru')
    expect(third.stands).toBe(true)
    expect(nextHelper(helpers, third)).toBe(itoha)
    expect(findHelper(helpers, 'naru')).toBe(third)
  })

  it('公開するビルドでも、同じ条件で出す', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    vi.stubEnv('VITE_GUIDE_3D', 'on')
    vi.stubEnv('DEV', false)
    expect(ids()).toEqual(['itoha', 'kyoko', 'naru', 'witch'])
  })

  it('絵やモデルがなければ、有効にしても出さない', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    vi.stubEnv('VITE_GUIDE_3D', 'on')
    placed.naru = false
    placed.models = []
    expect(ids('win-level-10', 'tsume-30')).toEqual(['itoha', 'kyoko'])
    expect(arrivedHelpers(achieved('win-level-10', 'tsume-30'))).toEqual([])
  })

  it('有効にしなければ、モデルがあっても出さない', () => {
    expect(ids('win-level-10')).toEqual(['itoha', 'kyoko'])
    expect(arrivedHelpers(achieved('win-level-10'))).toEqual([])
  })

  it('魔女は、はじめから選べる', () => {
    vi.stubEnv('VITE_GUIDE_3D', 'on')
    expect(ids()).toEqual(['itoha', 'kyoko', 'witch'])
  })

  it('こあくまは、レベル 10 に勝つと現れる', () => {
    vi.stubEnv('VITE_GUIDE_3D', 'on')
    expect(ids('win-level-9', 'tsume-30')).toEqual(['itoha', 'kyoko', 'witch'])
    expect(arrivedHelpers(achieved('win-level-9', 'tsume-30'))).toEqual([])
    expect(ids('win-level-10')).toEqual(['itoha', 'kyoko', 'witch', 'devil'])
    expect(arrivedHelpers(achieved('win-level-10')).map(({ id }) => id)).toEqual(['devil'])
  })

  it('モデルを差し込んでいない人だけは、達成しても出さない', () => {
    vi.stubEnv('VITE_GUIDE_3D', 'on')
    placed.models = ['witch']
    expect(ids('win-level-10')).toEqual(['itoha', 'kyoko', 'witch'])
    expect(arrivedHelpers(achieved('win-level-10'))).toEqual([])
  })

  it('選んでいた人がいないときは、イトハに戻す', () => {
    const helpers = availableHelpers({})
    expect(findHelper(helpers, 'naru')).toBe(itoha)
    expect(findHelper(helpers, 'devil')).toBe(itoha)
    expect(findHelper(helpers, undefined)).toBe(itoha)
    expect(findHelper(helpers, 'kyoko')).toBe(kyoko)
  })
})
