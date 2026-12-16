import { describe, expect, it } from 'vitest'
import { runChecks } from './index'
import { CHANGED_RATIO } from './change'
import { box, makeContext } from './fixtures'

const items = [box(400, 300, 120, 40, 1)]
const run = (
  change: Parameters<typeof makeContext>[1] extends infer O
    ? O extends { change?: infer C }
      ? C
      : never
    : never,
  id: string
) => runChecks(makeContext(items, { change })).filter((f) => f.check === id)

describe('層 4: 変化', () => {
  it('changed-without-definition: 内容定義が同じなのに画像が大きく変わったら推奨に出す', () => {
    const findings = run(
      {
        definition: 'a',
        previousDefinition: 'a',
        changedRatio: CHANGED_RATIO + 0.01,
        unchanged: false
      },
      'changed-without-definition'
    )
    expect(findings).toEqual([
      expect.objectContaining({ check: 'changed-without-definition', level: 'recommend' })
    ])
  })

  it('changed-without-definition: 変わった範囲があれば、束ねるための印と範囲の説明を付ける', () => {
    const findings = run(
      {
        definition: 'a',
        previousDefinition: 'a',
        changedRatio: CHANGED_RATIO + 0.01,
        unchanged: false,
        changedRegion: { key: 'f00', text: 'x 0〜240・y 0〜225' }
      },
      'changed-without-definition'
    )
    expect(findings).toEqual([
      expect.objectContaining({
        group: 'region:f00',
        message: expect.stringContaining('x 0〜240・y 0〜225')
      })
    ])
  })

  it('changed-without-definition: しきい値以下・定義が違う・前の画像なしなら指摘しない', () => {
    const base = { definition: 'a', previousDefinition: 'a', unchanged: false }
    expect(run({ ...base, changedRatio: CHANGED_RATIO }, 'changed-without-definition')).toEqual([])
    expect(
      run({ ...base, previousDefinition: 'b', changedRatio: 0.5 }, 'changed-without-definition')
    ).toEqual([])
    expect(run({ ...base, changedRatio: null }, 'changed-without-definition')).toEqual([])
    expect(
      run({ definition: 'a', changedRatio: 0.5, unchanged: false }, 'changed-without-definition')
    ).toEqual([])
  })

  it('definition-without-change: 内容定義が変わったのに画像が同じなら警告する', () => {
    const findings = run(
      { definition: 'b', previousDefinition: 'a', changedRatio: 0, unchanged: true },
      'definition-without-change'
    )
    expect(findings).toEqual([
      expect.objectContaining({ check: 'definition-without-change', level: 'warning' })
    ])
  })

  it('definition-without-change: 画像が変わった・定義が同じ・前の定義なしなら指摘しない', () => {
    expect(
      run(
        { definition: 'b', previousDefinition: 'a', changedRatio: 0.1, unchanged: false },
        'definition-without-change'
      )
    ).toEqual([])
    expect(
      run(
        { definition: 'a', previousDefinition: 'a', changedRatio: 0, unchanged: true },
        'definition-without-change'
      )
    ).toEqual([])
    expect(
      run({ definition: 'a', changedRatio: 0, unchanged: true }, 'definition-without-change')
    ).toEqual([])
  })

  it('change が無ければ何も出さない', () => {
    expect(runChecks(makeContext(items)).filter((f) => f.check.includes('change'))).toEqual([])
  })

  it('small-change-discarded: 違いを揺れとみなして前の画像を残したら、違った範囲つきで推奨に出す', () => {
    const findings = run(
      {
        definition: 'a',
        previousDefinition: 'a',
        changedRatio: 188 / (1440 * 900),
        unchanged: true,
        changedRegion: { key: 'f17', text: 'x 600〜840・y 112〜225' }
      },
      'small-change-discarded'
    )
    expect(findings).toEqual([
      expect.objectContaining({
        check: 'small-change-discarded',
        level: 'recommend',
        group: 'region:f17'
      })
    ])
    expect(findings[0].message).toContain('188 画素')
    expect(findings[0].message).toContain('x 600〜840・y 112〜225')
  })

  it('small-change-discarded: 違う画素が 0 なら出さない', () => {
    expect(
      run(
        { definition: 'a', previousDefinition: 'a', changedRatio: 0, unchanged: true },
        'small-change-discarded'
      )
    ).toEqual([])
  })
})
