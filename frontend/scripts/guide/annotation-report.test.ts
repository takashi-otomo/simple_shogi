import { describe, expect, it } from 'vitest'
import type { GuideShot } from '../../src/guide/types'
import {
  buildEntry,
  buildSummary,
  countFindings,
  formatConsoleReport,
  mergeReport,
  normalizeReport,
  shotDefinitionHash,
  type AnnotationReport
} from './annotation-report'
import type { Finding } from './checks'

const finding = (check: string, level: Finding['level'], message: string, label = 1): Finding => ({
  check,
  level,
  label,
  message
})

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

describe('buildEntry', () => {
  it('優先度は、検査の重さ × 段階の係数の合計（指摘がなければ 0）', () => {
    expect(buildEntry('x', []).priority).toBe(0)
    // target-mismatch は重さ 9 の警告（係数 10）、target-too-small は重さ 3 の推奨（係数 1）
    const entry = buildEntry('x', [
      finding('target-mismatch', 'warning', '名前が違う'),
      finding('target-too-small', 'recommend', '小さい')
    ])
    expect(entry).toEqual({
      definition: 'x',
      findings: expect.any(Array),
      priority: 9 * 10 + 3 * 1
    })
  })

  it('検査の段階を下げると、同じ指摘でも優先度が下がる（指摘の level で決まる）', () => {
    const warning = buildEntry('x', [finding('target-mismatch', 'warning', 'a')]).priority
    const recommend = buildEntry('x', [finding('target-mismatch', 'recommend', 'a')]).priority
    expect(recommend).toBeLessThan(warning)
  })
})

describe('normalizeReport', () => {
  it('前の形（id → 警告の配列）を、内容定義なしの形として読む', () => {
    const report = normalizeReport({ a: ['警告'] })
    expect(report.a.definition).toBeUndefined()
    expect(report.a.findings).toEqual([{ check: 'legacy', level: 'warning', message: '警告' }])
    expect(report.a.priority).toBeGreaterThan(0)
  })

  it('前の形（{ definition, warnings }）も読む', () => {
    const report = normalizeReport({
      a: { definition: 'x', warnings: ['警告'] },
      b: { definition: 'y', warnings: [] }
    })
    expect(report.a.definition).toBe('x')
    expect(report.a.findings).toHaveLength(1)
    expect(report.b).toEqual({ definition: 'y', findings: [], priority: 0 })
  })

  it('今の形はそのまま', () => {
    const report: AnnotationReport = {
      a: buildEntry('x', [finding('outside', 'warning', 'はみ出し')])
    }
    expect(normalizeReport(report)).toEqual(report)
  })
})

describe('mergeReport', () => {
  it('今回撮った画像は差し替え、撮っていない画像は前回のまま残し、id の順に並べる', () => {
    const previous: AnnotationReport = {
      b: buildEntry('b1', [finding('outside', 'warning', '古い')]),
      a: buildEntry('a1', [])
    }
    const results: AnnotationReport = {
      a: buildEntry('a2', [finding('outside', 'warning', '新しい')])
    }
    const merged = mergeReport(previous, results, ['a', 'b', 'c'])
    expect(Object.keys(merged)).toEqual(['a', 'b'])
    expect(merged.a.definition).toBe('a2')
    expect(merged.b.definition).toBe('b1')
  })
})

describe('countFindings', () => {
  it('段階ごとの件数を数える', () => {
    const report: AnnotationReport = {
      a: buildEntry('a', [
        finding('outside', 'warning', 'x'),
        finding('target-too-small', 'recommend', 'y')
      ]),
      b: buildEntry('b', [finding('target-too-small', 'recommend', 'z')])
    }
    expect(countFindings(report)).toEqual({ error: 0, warning: 1, recommend: 2 })
  })
})

describe('formatConsoleReport', () => {
  it('段階ごとの件数と、優先度の高い順の画像を出す', () => {
    const report: AnnotationReport = {
      low: buildEntry('l', [finding('target-too-small', 'recommend', '小さい')]),
      high: buildEntry('h', [finding('target-mismatch', 'warning', '名前が違う', 2)]),
      none: buildEntry('n', [])
    }
    const lines = formatConsoleReport(report, 3)
    expect(lines[0]).toBe('要確認: 2/3 枚（エラー 0 件・警告 1 件・推奨 1 件）')
    expect(lines[1]).toMatch(/^ {2}high .*優先度 90/)
    expect(lines.some((l) => l.includes('警告') && l.includes('名前が違う'))).toBe(true)
    expect(lines.findIndex((l) => l.includes('high'))).toBeLessThan(
      lines.findIndex((l) => l.includes('low'))
    )
  })
})

const topRows = (summary: string) =>
  (summary.split('### 優先度の高い順')[1] ?? '')
    .split('###')[0]
    .split('\n')
    .filter((l) => l.startsWith('| <img'))

describe('buildSummary: 同じ範囲が変わった画像を束ねる', () => {
  const changed = (key: string): Finding => ({
    check: 'changed-without-definition',
    level: 'recommend',
    group: `region:${key}`,
    message: `内容定義は前回と同じですが、画像の 3.0% が変わりました（変わった範囲: ${key}）`
  })
  const report: AnnotationReport = {
    p1: buildEntry('p1', [changed('k1')]),
    p2: buildEntry('p2', [changed('k1')]),
    p3: buildEntry('p3', [changed('k1')]),
    p4: buildEntry('p4', [changed('k1'), finding('target-mismatch', 'warning', '名前が違う')]),
    q1: buildEntry('q1', [changed('k2')]),
    q2: buildEntry('q2', [changed('k2')])
  }
  const base: AnnotationReport = Object.fromEntries(
    Object.keys(report).map((id) => [id, buildEntry(id, [])])
  )
  const summary = buildSummary({
    report,
    baseReport: base,
    baseName: 'main',
    changedImages: [],
    imageBase: 'https://github.com/o/r/raw/abc/frontend/public/guide/images',
    seed: 'abc'
  })

  it('同じ範囲だけが理由の画像が 3 枚以上なら、代表 1 枚と枚数にまとめる', () => {
    expect(summary).toContain('### 同じ範囲が変わった画像（代表だけ確かめる）')
    expect(summary).toMatch(/\| <img src="[^"]+\/p1\.png"[^|]*\| 3 枚 \|/)
    expect(summary).toContain('<details><summary>残り 2 枚</summary>')
    expect(summary).toContain('`p2`、`p3`')
  })

  it('束ねた画像は優先度の表に出さず、要確認の数には束の分を数える', () => {
    const table = summary.split('### 同じ範囲が変わった画像')[0]
    expect(table).not.toContain('/p2.png')
    expect(table).not.toContain('/p3.png')
    expect(summary).toContain('**要確認: 6/6 枚**')
    expect(summary).toContain('（うち 3 枚は 1 つの束にまとめました）')
  })

  it('ほかの理由もある画像と、2 枚以下の束は、これまでどおり 1 枚ずつ並べる', () => {
    const table = summary.split('### 同じ範囲が変わった画像')[0]
    expect(table).toContain('/p4.png')
    expect(table).toContain('/q1.png')
    expect(table).toContain('/q2.png')
  })
})

describe('buildSummary', () => {
  const report: AnnotationReport = {
    a: buildEntry('a1', []),
    b: buildEntry('b2', []),
    c: buildEntry('c1', [
      finding('target-mismatch', 'warning', '番号 1 の対象の名前が違う'),
      finding('target-too-small', 'recommend', '番号 1 の対象が小さすぎます')
    ]),
    d: buildEntry('d1', [
      finding('target-too-small', 'recommend', '番号 2 の対象が小さすぎます', 2)
    ])
  }
  const base: AnnotationReport = {
    a: buildEntry('a1', []),
    b: buildEntry('b1', []),
    c: buildEntry('c1', []),
    d: buildEntry('d1', [])
  }
  const input = {
    report,
    baseReport: base,
    baseName: 'main',
    changedImages: ['frontend/public/guide/images/a.png', 'frontend/public/guide/images/c.png'],
    imageBase: 'https://github.com/o/r/raw/abc123/frontend/public/guide/images',
    seed: 'abc123'
  }

  it('優先度の高い順に、サムネイル・段階・理由を並べる', () => {
    const summary = buildSummary(input)
    expect(summary).toContain('**要確認: 3/4 枚**')
    expect(summary).toContain('警告 1 件・推奨 3 件')
    const rows = topRows(summary)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toContain(
      '<img src="https://github.com/o/r/raw/abc123/frontend/public/guide/images/c.png" width="240">'
    )
    expect(rows[0]).toContain('警告')
    expect(rows[0]).toContain('番号 1 の対象の名前が違う')
    expect(rows[0]).toContain('番号 1 の対象が小さすぎます')
    // 内容定義が変わった b（推奨 1 件相当）と、推奨 1 件の d。同じ優先度なら id の順
    expect(rows[1]).toContain('`b`')
    expect(rows[1]).toContain('内容定義が変わった')
    expect(rows[2]).toContain('`d`')
  })

  it('画像の基準 URL がなければサムネイルは出さず id だけ', () => {
    const summary = buildSummary({ ...input, imageBase: undefined })
    expect(summary).not.toContain('<img')
    expect(summary).toContain('| `c` |')
  })

  it('件数が多いときは上位だけを表にし、残りは件数だけ', () => {
    const many: AnnotationReport = {}
    for (let i = 0; i < 25; i++) {
      many[`s${String(i).padStart(2, '0')}`] = buildEntry('x', [
        finding('target-too-small', 'recommend', `小さい ${i}`)
      ])
    }
    const summary = buildSummary({ ...input, report: many, baseReport: {}, topLimit: 20 })
    expect(topRows(summary)).toHaveLength(20)
    expect(summary).toContain('ほか 5 枚')
  })

  it('警告のない画像から抜き出した一覧を出す（同じ種なら同じ）', () => {
    const many: AnnotationReport = {}
    for (let i = 0; i < 30; i++) many[`s${String(i).padStart(2, '0')}`] = buildEntry('x', [])
    many.bad = buildEntry('x', [finding('outside', 'warning', 'はみ出し')])
    const a = buildSummary({ ...input, report: many, baseReport: {} })
    const b = buildSummary({ ...input, report: many, baseReport: {} })
    expect(a).toBe(b)
    expect(a).toContain('### 抜き出して確かめる画像')
    expect(a).toContain('警告のない 30 枚から 5 枚')
    const section = a.split('### 抜き出して確かめる画像')[1].split('###')[0]
    expect(section).not.toContain('`bad`')
    expect(section.match(/<img/g)).toHaveLength(5)
    const other = buildSummary({ ...input, report: many, baseReport: {}, seed: 'zzz' })
    expect(other).not.toBe(a)
  })

  it('撮り直した画像を並べ、基準に内容定義の記録がなければ比較しないと書く', () => {
    const summary = buildSummary({ ...input, baseReport: { c: { findings: [], priority: 0 } } })
    expect(summary).toContain('main の報告に内容定義の記録がないため、内容定義の比較はしていません')
    expect(summary).toContain('**main から撮り直した画像: 2 枚**')
    expect(summary).toContain('- `a`')
    expect(summary).not.toContain('内容定義が変わった')
  })

  it('要確認が 0 枚なら、表は出さない', () => {
    const summary = buildSummary({
      ...input,
      report: { a: buildEntry('a1', []) },
      baseReport: { a: buildEntry('a1', []) }
    })
    expect(summary).toContain('**要確認: 0/1 枚**')
    expect(summary).not.toContain('優先度の高い順')
  })
})
