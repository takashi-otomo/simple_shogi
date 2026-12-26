/** 評価の結果を Markdown にする（副作用なし） */
import { evaluateDescending, type CaseResult } from './evaluate'
import type { Expectation, GameEnd, Suite, TestCase, Verdict } from './types'

const VERDICTS: Readonly<Record<Verdict, string>> = {
  pass: '✅ 合格',
  fail: '❌ 不合格',
  undecided: '❓ 判定できない',
  observed: '📊 観測'
}
const ENDS: Readonly<Record<GameEnd, string>> = {
  checkmate: '詰み',
  noMoves: '指せる手なし',
  repetition: '千日手',
  perpetualCheck: '連続王手の千日手',
  timeout: '時間切れ',
  maxPlies: '手数の上限',
  error: '失敗'
}

const percent = (value: number): string => `${(value * 100).toFixed(1)}%`

function expectationText(e: Expectation): string {
  if (e.kind === 'noTimeout') return '時間切れなし'
  if (e.min !== undefined && e.max !== undefined) return `勝率 ${percent(e.min)}〜${percent(e.max)}`
  return e.min !== undefined ? `勝率 ${percent(e.min)} 以上` : `勝率 ${percent(e.max ?? 1)} 以下`
}

export interface SuiteResult {
  readonly suite: Suite
  readonly results: readonly CaseResult[]
}

const row = (test: TestCase, r: CaseResult): string => {
  const ends = Object.entries(r.ends).map(([end, n]) => `${ENDS[end as GameEnd]} ${n}`)
  return `| ${[
    r.label,
    test.expect.map(expectationText).join('、') || '―',
    `${percent(r.rate)}（${percent(r.range.low)}〜${percent(r.range.high)}）`,
    r.games < test.games ? `${r.games} / ${test.games}` : r.games,
    ends.join('、'),
    `${(Math.max(r.slowestMs.a, r.slowestMs.b) / 1000).toFixed(1)}秒`,
    VERDICTS[r.verdict]
  ].join(' | ')} |`
}

const countText = (verdicts: readonly Verdict[]): string =>
  (Object.keys(VERDICTS) as Verdict[])
    .map((v) => [VERDICTS[v], verdicts.filter((x) => x === v).length] as const)
    .filter(([, n]) => n > 0)
    .map(([text, n]) => `${text} ${n}`)
    .join('、')

function suiteText({ suite, results }: SuiteResult): string {
  const lines = [
    `## ${suite.title}`,
    '',
    `- **目的**: ${suite.purpose}`,
    `- **前提**: ${suite.premise}`,
    `- **結果**: ${countText(results.map((r) => r.verdict)) || 'まだない'}`,
    '',
    '| ケース | 基準 | A の勝率（95% の幅） | 局数 | 終わり方 | 最も長い手 | 判定 |',
    '|---|---|---|---|---|---|---|',
    ...results.map((r) =>
      row(
        suite.cases.find((c) => c.id === r.id)!,
        r
      )
    )
  ]
  for (const ids of suite.descending ?? []) {
    const group = ids.flatMap((id) => results.filter((r) => r.id === id))
    if (group.length < ids.length) continue
    lines.push(
      '',
      `- 並びの順に下がるか（${group[0].label} から）: ${VERDICTS[evaluateDescending(group)]}`
    )
  }
  const errors = results.flatMap((r) => r.errors.map((error) => `- ${r.label}: ${error}`))
  if (errors.length > 0) lines.push('', '### CPU の失敗', '', ...errors)
  return lines.join('\n')
}

export function reportText(all: readonly SuiteResult[], about: string): string {
  return `${[
    '# CPU の対局テストの結果',
    about,
    '「判定できない」は、誤差の幅が基準をまたいでいるか、局数が足りないもの。局数を増やすと決まることがある。',
    ...all.map(suiteText)
  ].join('\n\n')}\n`
}
