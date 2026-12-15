import { describe, expect, it } from 'vitest'
import type { GuideShot } from '../../src/guide/types'
import {
  buildSummary,
  mergeReport,
  normalizeReport,
  shotDefinitionHash,
  type AnnotationReport
} from './annotation-report'

const shot: GuideShot = {
  id: 'resign-buttons',
  scenario: 'playing',
  highlights: [{ target: { role: 'button', name: '投了' }, label: 1, caption: '負けを認める' }],
  alt: '投了ボタン'
}

describe('shotDefinitionHash', () => {
  it('同じ定義なら同じ値で、12 文字', () => {
    expect(shotDefinitionHash(shot)).toBe(shotDefinitionHash({ ...shot }))
    expect(shotDefinitionHash(shot)).toMatch(/^[0-9a-f]{12}$/)
  })

  it('画像に写らない説明文と代替テキストは含めない', () => {
    const changed = {
      ...shot,
      alt: '別の説明',
      highlights: [{ ...shot.highlights[0], caption: '別の説明' }]
    }
    expect(shotDefinitionHash(changed)).toBe(shotDefinitionHash(shot))
  })

  it('注釈の対象・調整・シナリオ・操作が変われば値も変わる', () => {
    const base = shotDefinitionHash(shot)
    const h = shot.highlights[0]
    expect(shotDefinitionHash({ ...shot, scenario: 'start' })).not.toBe(base)
    expect(
      shotDefinitionHash({
        ...shot,
        highlights: [{ ...h, target: { role: 'button', name: '待った' } }]
      })
    ).not.toBe(base)
    expect(
      shotDefinitionHash({ ...shot, highlights: [{ ...h, adjust: { badge: 'top' } }] })
    ).not.toBe(base)
    expect(
      shotDefinitionHash({
        ...shot,
        actions: [{ type: 'click', target: { role: 'button', name: '投了' } }]
      })
    ).not.toBe(base)
  })
})

describe('normalizeReport', () => {
  it('前の形（id → 警告の配列）を、内容定義なしの形として読む', () => {
    expect(normalizeReport({ a: ['警告'] })).toEqual({ a: { warnings: ['警告'] } })
  })

  it('今の形はそのまま', () => {
    const report: AnnotationReport = { a: { definition: 'x', warnings: [] } }
    expect(normalizeReport(report)).toEqual(report)
  })
})

describe('mergeReport', () => {
  it('今回撮った画像は差し替え、撮っていない画像は前回のまま残し、id の順に並べる', () => {
    const previous: AnnotationReport = {
      b: { definition: 'b1', warnings: ['古い警告'] },
      a: { definition: 'a1', warnings: [] }
    }
    const results: AnnotationReport = { a: { definition: 'a2', warnings: ['新しい警告'] } }
    expect(mergeReport(previous, results, ['a', 'b', 'c'])).toEqual({
      a: { definition: 'a2', warnings: ['新しい警告'] },
      b: { definition: 'b1', warnings: ['古い警告'] }
    })
  })
})

describe('buildSummary', () => {
  const report: AnnotationReport = {
    a: { definition: 'a1', warnings: [] },
    b: { definition: 'b2', warnings: [] },
    c: { definition: 'c1', warnings: ['丸数字 1 が文字「投了」にかかっています'] },
    d: { definition: 'd1', warnings: [] }
  }
  const base: AnnotationReport = {
    a: { definition: 'a1', warnings: [] },
    b: { definition: 'b1', warnings: [] },
    c: { definition: 'c1', warnings: [] }
  }

  it('警告のある画像と、内容定義が変わった・増えた画像を要確認に載せ、撮り直した画像も並べる', () => {
    expect(
      buildSummary({
        report,
        baseReport: base,
        baseName: 'main',
        changedImages: ['frontend/public/guide/images/a.png', 'frontend/public/guide/images/c.png']
      })
    ).toBe(
      [
        '## 遊び方ガイドの静止画',
        '',
        '**要確認: 3/4 枚**（画像を開いて、赤枠と丸数字が意図どおりか確かめてください）',
        '',
        '| 画像 | 理由 |',
        '| --- | --- |',
        '| `b` | 内容定義が変わった（画素の差が小さくても確かめる） |',
        '| `c` | 丸数字 1 が文字「投了」にかかっています |',
        '| `d` | 内容定義が増えた |',
        '',
        '**main から撮り直した画像: 2 枚**',
        '',
        '- `a`',
        '- `c`',
        ''
      ].join('\n')
    )
  })

  it('基準の報告に内容定義の記録がなければ、内容定義の比較は行わないと書く', () => {
    const summary = buildSummary({
      report,
      baseReport: { c: { warnings: [] } },
      baseName: 'main',
      changedImages: []
    })
    expect(summary).toContain('**要確認: 1/4 枚**')
    expect(summary).toContain('main の報告に内容定義の記録がないため、内容定義の比較はしていません')
    expect(summary).toContain('**main から撮り直した画像: 0 枚**')
  })
})
