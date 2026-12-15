/**
 * 見逃しの事例を再現するテスト。事例ごとに describe を 1 つ足す。
 * 記録と手順: docs/guide-automation/verification/cases/README.md
 */
import { describe, expect, it } from 'vitest'
import { runChecks } from './index'
import { box, makeContext, target } from './fixtures'

describe('事例 001: 対象が開いたダイアログの裏に隠れていた', () => {
  // 注釈の対象（持ち駒の「歩」）は、開いたダイアログの背後にある。
  // 位置は画面に見えている範囲として測れるので、配置の検査（層 1）では何も出ない。
  // 中心を elementFromPoint で見ると、ダイアログが答える（層 2 で捕まえる）
  const items = [box(1100, 600, 80, 40, 1)]
  const hidden = makeContext(items, {
    targets: [
      target(1, {
        name: '歩 2枚',
        expect: '歩',
        centerInside: false,
        coveredBy: 'dialog「終局」'
      })
    ]
  })

  it('target-occluded が警告として捕まえる（層 2）', () => {
    const findings = runChecks(hidden)
    expect(findings).toEqual([
      expect.objectContaining({
        check: 'target-occluded',
        level: 'warning',
        label: 1,
        message: expect.stringContaining('dialog「終局」')
      })
    ])
  })

  it('層 1（配置）だけでは見逃す', () => {
    expect(runChecks(hidden).filter((f) => f.check === 'outside')).toEqual([])
  })

  it('隠れていなければ指摘しない（誤検出しない）', () => {
    expect(
      runChecks(makeContext(items, { targets: [target(1, { name: '歩 2枚', expect: '歩' })] }))
    ).toEqual([])
  })
})
