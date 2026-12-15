import { describe, expect, it } from 'vitest'
import { runChecks } from './index'
import { box, makeContext, target } from './fixtures'

const run = (targets: ReturnType<typeof target>[], checkId: string) =>
  runChecks(
    makeContext(
      targets.map((t, i) => box(100 + i * 200, 300, 120, 40, t.label)),
      { targets }
    )
  ).filter((f) => f.check === checkId)

describe('層 2: 対象', () => {
  it('target-mismatch: expect が対象の名前に含まれなければ警告する', () => {
    const findings = run([target(1, { name: '7六 角', expect: '歩' })], 'target-mismatch')
    expect(findings).toEqual([
      expect.objectContaining({
        check: 'target-mismatch',
        level: 'warning',
        label: 1,
        message: expect.stringMatching(/「7六 角」.*「歩」/)
      })
    ])
  })

  it('target-mismatch: 名前に含まれていれば、expect がなければ指摘しない', () => {
    expect(run([target(1, { name: '7六 歩', expect: '歩' })], 'target-mismatch')).toEqual([])
    expect(run([target(1, { name: '7六 角' })], 'target-mismatch')).toEqual([])
  })

  it('target-mismatch: 名前が空でも expect があれば警告する', () => {
    const [finding] = run([target(1, { name: '', expect: '歩' })], 'target-mismatch')
    expect(finding.message).toMatch(/名前がありません/)
  })

  it('target-occluded: 中心が別の要素に隠れていたら警告する', () => {
    const findings = run(
      [target(1, { centerInside: false, coveredBy: 'ダイアログ「終局」' })],
      'target-occluded'
    )
    expect(findings).toEqual([
      expect.objectContaining({
        check: 'target-occluded',
        level: 'warning',
        label: 1,
        message: expect.stringContaining('ダイアログ「終局」')
      })
    ])
  })

  it('target-occluded: 隠れていなければ指摘しない', () => {
    expect(run([target(1)], 'target-occluded')).toEqual([])
  })

  it('target-too-small: 幅か高さが 12px 未満なら推奨に出す', () => {
    expect(run([target(1, { width: 11, height: 40 })], 'target-too-small')).toEqual([
      expect.objectContaining({ check: 'target-too-small', level: 'recommend', label: 1 })
    ])
    expect(run([target(1, { width: 40, height: 11.5 })], 'target-too-small')).toHaveLength(1)
    expect(run([target(1, { width: 12, height: 12 })], 'target-too-small')).toEqual([])
  })
})
