import { describe, expect, it } from 'vitest'
import { CHECKS, LEVEL_FACTOR, priorityOf, runChecks } from './index'
import { box, makeContext, target } from './fixtures'

describe('検査の登録', () => {
  it('id は重複せず、重さは 1〜10、層は 1〜4', () => {
    const ids = CHECKS.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const check of CHECKS) {
      expect(check.weight).toBeGreaterThanOrEqual(1)
      expect(check.weight).toBeLessThanOrEqual(10)
      expect([1, 2, 3, 4]).toContain(check.layer)
    }
  })

  it('登録した検査は、層 1〜4 の 14 個', () => {
    expect(CHECKS.map((c) => c.id)).toEqual([
      'outside',
      'badge-covers-text',
      'frame-covers-text',
      'adjust-stale',
      'adjust-unneeded',
      'target-mismatch',
      'target-occluded',
      'target-too-small',
      'badges-too-close',
      'too-many-annotations',
      'low-contrast',
      'changed-without-definition',
      'definition-without-change',
      'small-change-discarded'
    ])
  })

  it('段階を上書きすると、指摘の段階と優先度が変わる（検査の本体は触らない）', () => {
    const context = makeContext([box(400, 300, 120, 40, 1)], {
      targets: [target(1, { centerInside: false, coveredBy: 'dialog' })]
    })
    const normal = runChecks(context)
    const lowered = runChecks(context, CHECKS, { 'target-occluded': 'recommend' })
    expect(normal[0].level).toBe('warning')
    expect(lowered[0].level).toBe('recommend')
    expect(priorityOf(lowered)).toBeLessThan(priorityOf(normal))
    expect(priorityOf(normal)).toBe(8 * LEVEL_FACTOR.warning)
  })

  it('エラーの段階に上げることもできる', () => {
    const context = makeContext([box(400, 300, 120, 40, 1)], {
      targets: [target(1, { centerInside: false })]
    })
    expect(runChecks(context, CHECKS, { 'target-occluded': 'error' })[0].level).toBe('error')
  })
})
