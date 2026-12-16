/**
 * 注釈の品質の報告（annotation-report.json）と、PR で人が確かめる画像の一覧（ジョブの概要）。
 *
 * 報告には、画像ごとに内容定義のハッシュ、検査の指摘（段階つき）、優先度を書く。
 * 優先度の高い順に並べ、PR の向き先の報告と比べて内容定義が変わった画像も「要確認」に載せる。
 * 警告のない画像からは、種で決まる無作為な一部を「抜き出して確かめる画像」として出す。
 * 読み書きと比較だけで、撮り直しはしない
 */
import { createHash } from 'node:crypto'
import type { GuideShot } from '../../src/guide/types'
import { priorityOf, LEVEL_FACTOR, type Finding, type Level } from './checks'
import { sampleCount, sampleForReview } from './checks/sampling'

export interface ReportEntry {
  /** 画像に効く内容定義のハッシュ（前の形の報告にはない） */
  definition?: string
  /** 入力の指紋（画面・定義・局面）。同じで画像もあれば撮り直さない（前の形の報告にはない） */
  inputFingerprint?: string
  /** 検査の指摘（段階つき） */
  findings: Finding[]
  /** 優先度。検査の重さ × 段階の係数の合計 */
  priority: number
}

/** 画像の id → 報告 */
export type AnnotationReport = Record<string, ReportEntry>

/** ジョブの概要に表で出す画像の数（残りは件数だけ） */
export const SUMMARY_TOP = 20
/** 同じ印だけを理由に持つ画像がこの枚数以上なら、概要で 1 つの束にまとめる */
export const GROUP_MIN = 3
/** 内容定義が変わった画像の重さ（推奨として数える） */
const DEFINITION_CHANGE_WEIGHT = 3

const LEVEL_LABEL: Record<Level, string> = { error: 'エラー', warning: '警告', recommend: '推奨' }
const LEVEL_ORDER: Level[] = ['error', 'warning', 'recommend']

export function buildEntry(
  definition: string | undefined,
  findings: Finding[],
  inputFingerprint?: string
): ReportEntry {
  return {
    ...(definition === undefined ? {} : { definition }),
    ...(inputFingerprint === undefined ? {} : { inputFingerprint }),
    findings,
    priority: priorityOf(findings)
  }
}

/**
 * 画像に効く内容定義（シナリオ・操作・注釈の対象と番号と調整）のハッシュ。
 * 画像に写らない説明文（caption）と代替テキスト（alt）は含めない
 */
export function shotDefinitionHash(shot: GuideShot): string {
  const definition = {
    scenario: shot.scenario,
    actions: shot.actions ?? [],
    highlights: shot.highlights.map(({ target, label, adjust }) => ({
      target,
      label,
      adjust: adjust ?? null
    }))
  }
  return createHash('sha256').update(JSON.stringify(definition)).digest('hex').slice(0, 12)
}

/**
 * 前の形（id → 警告の配列、{ definition, warnings }）の報告も、今の形として読む。
 * 前の形の警告は、検査 legacy の警告として扱う
 */
export function normalizeReport(raw: unknown): AnnotationReport {
  const report: AnnotationReport = {}
  if (!raw || typeof raw !== 'object') return report
  const legacy = (warnings: unknown[]): Finding[] =>
    warnings.map((message) => ({
      check: 'legacy',
      level: 'warning' as const,
      message: String(message)
    }))
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(value)) {
      report[id] = buildEntry(undefined, legacy(value))
    } else if (value && typeof value === 'object') {
      const entry = value as Record<string, unknown>
      const definition = typeof entry.definition === 'string' ? entry.definition : undefined
      const inputFingerprint =
        typeof entry.inputFingerprint === 'string' ? entry.inputFingerprint : undefined
      if (Array.isArray(entry.findings)) {
        const findings = entry.findings as Finding[]
        report[id] = {
          ...(definition === undefined ? {} : { definition }),
          ...(inputFingerprint === undefined ? {} : { inputFingerprint }),
          findings,
          priority: typeof entry.priority === 'number' ? entry.priority : priorityOf(findings)
        }
      } else {
        report[id] = buildEntry(
          definition,
          legacy(Array.isArray(entry.warnings) ? entry.warnings : [])
        )
      }
    }
  }
  return report
}

/** 今回撮った画像は差し替え、撮っていない画像（--only のとき）は前回のまま残し、id の順に並べる */
export function mergeReport(
  previous: AnnotationReport,
  results: AnnotationReport,
  allIds: string[]
): AnnotationReport {
  const merged: AnnotationReport = {}
  for (const id of allIds) {
    const entry = results[id] ?? previous[id]
    if (entry) merged[id] = entry
  }
  return merged
}

/** 段階ごとの指摘の件数 */
export function countFindings(report: AnnotationReport): Record<Level, number> {
  const counts: Record<Level, number> = { error: 0, warning: 0, recommend: 0 }
  for (const entry of Object.values(report)) {
    for (const finding of entry.findings) counts[finding.level]++
  }
  return counts
}

const highestLevel = (levels: Level[]): Level =>
  LEVEL_ORDER.find((level) => levels.includes(level)) ?? 'recommend'

/** 優先度の高い順（同じなら id の順）に、指摘のある画像を並べる */
function byPriority(report: AnnotationReport): [string, ReportEntry][] {
  return Object.entries(report)
    .filter(([, entry]) => entry.findings.length > 0)
    .sort(([idA, a], [idB, b]) => b.priority - a.priority || idA.localeCompare(idB))
}

/** 撮影の最後に出す一覧: 段階ごとの件数と、優先度の高い順の画像 */
export function formatConsoleReport(report: AnnotationReport, totalImages: number): string[] {
  const ranked = byPriority(report)
  const counts = countFindings(report)
  const lines = [
    `要確認: ${ranked.length}/${totalImages} 枚（エラー ${counts.error} 件・警告 ${counts.warning} 件・推奨 ${counts.recommend} 件）`
  ]
  for (const [id, entry] of ranked) {
    lines.push(`  ${id}  優先度 ${entry.priority}`)
    for (const finding of entry.findings) {
      lines.push(`    ${LEVEL_LABEL[finding.level]}: ${finding.message}（${finding.check}）`)
    }
  }
  return lines
}

interface Reason {
  level: Level
  text: string
}

/** PR のジョブの概要に出す Markdown */
export function buildSummary(input: {
  report: AnnotationReport
  baseReport: AnnotationReport
  baseName: string
  changedImages: string[]
  /** 画像の置き場所の URL（末尾の / なし）。あればサムネイルを出す */
  imageBase?: string
  /** 抜き出しの種（同じ種なら同じ画像を選ぶ） */
  seed?: string
  /** 表に出す上位の枚数 */
  topLimit?: number
}): string {
  const {
    report,
    baseReport,
    baseName,
    changedImages,
    imageBase,
    seed = '',
    topLimit = SUMMARY_TOP
  } = input
  const ids = Object.keys(report)
  const baseHasDefinitions = Object.values(baseReport).some((entry) => entry.definition)

  const reasons = new Map<string, Reason[]>()
  const priorities = new Map<string, number>()
  for (const id of ids) {
    const entry = report[id]
    const list: Reason[] = entry.findings.map((f) => ({ level: f.level, text: f.message }))
    let priority = entry.priority
    if (baseHasDefinitions) {
      const base = baseReport[id]?.definition
      const text =
        base === undefined
          ? '内容定義が増えた'
          : base !== entry.definition
            ? '内容定義が変わった（画素の差が小さくても確かめる）'
            : undefined
      if (text) {
        list.unshift({ level: 'recommend', text })
        priority += DEFINITION_CHANGE_WEIGHT * LEVEL_FACTOR.recommend
      }
    }
    if (list.length > 0) {
      reasons.set(id, list)
      priorities.set(id, priority)
    }
  }
  const ranked = [...reasons.keys()].sort(
    (a, b) => (priorities.get(b) ?? 0) - (priorities.get(a) ?? 0) || a.localeCompare(b)
  )

  // 同じ印（変わった範囲など）だけを理由に持つ画像を束ねる。ほかの理由もある画像は 1 枚ずつ見る
  const byGroup = new Map<string, string[]>()
  for (const id of ranked) {
    const findings = report[id].findings
    const group = findings[0]?.group
    if (
      group &&
      findings.every((f) => f.group === group) &&
      (reasons.get(id)?.length ?? 0) === findings.length
    ) {
      byGroup.set(group, [...(byGroup.get(group) ?? []), id])
    }
  }
  const bundles = [...byGroup.values()]
    .filter((members) => members.length >= GROUP_MIN)
    .map((members) => [...members].sort((a, b) => a.localeCompare(b)))
  const bundled = new Set(bundles.flat())
  const individual = ranked.filter((id) => !bundled.has(id))

  const counts = countFindings(report)
  for (const list of reasons.values()) {
    counts.recommend += list.filter((r) => r.text.startsWith('内容定義が')).length
  }

  const escape = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ')
  const safeBase =
    imageBase && /^https?:\/\/[^\s"'<>]+$/.test(imageBase)
      ? imageBase.replace(/\/$/, '')
      : undefined
  const thumb = (id: string) =>
    safeBase && /^[\w.-]+$/.test(id)
      ? `<img src="${safeBase}/${id}.png" width="240"><br>\`${id}\``
      : `\`${id}\``

  const lines = [
    '## 遊び方ガイドの静止画',
    '',
    `**要確認: ${ranked.length}/${ids.length} 枚**${bundled.size > 0 ? `（うち ${bundled.size} 枚は ${bundles.length} つの束にまとめました）` : ''}（エラー ${counts.error} 件・警告 ${counts.warning} 件・推奨 ${counts.recommend} 件。画像を開いて、赤枠と丸数字が意図どおりか確かめてください）`,
    ''
  ]
  if (individual.length > 0) {
    const top = individual.slice(0, topLimit)
    lines.push(
      `### 優先度の高い順（上位 ${top.length} 枚）`,
      '',
      '| 画像 | 段階 | 理由 | 優先度 |',
      '| --- | --- | --- | --- |'
    )
    for (const id of top) {
      const list = reasons.get(id) ?? []
      const level = highestLevel(list.map((r) => r.level))
      const text = list.map((r) => `${LEVEL_LABEL[r.level]}: ${escape(r.text)}`).join('<br>')
      lines.push(`| ${thumb(id)} | ${LEVEL_LABEL[level]} | ${text} | ${priorities.get(id)} |`)
    }
    lines.push('')
    if (individual.length > top.length) {
      lines.push(
        `ほか ${individual.length - top.length} 枚は優先度が低いため表に出していません（全件は \`annotation-report.json\`）。`,
        ''
      )
    }
  }

  if (bundles.length > 0) {
    lines.push(
      '### 同じ範囲が変わった画像（代表だけ確かめる）',
      '',
      '内容定義は同じなのに、画像の同じ範囲だけが変わった画像です。画面の実装を変えたときに出ます。代表の 1 枚で、変わった範囲が意図どおりかを確かめてください。',
      '',
      '| 代表 | 枚数 | 変わった範囲 | 残り |',
      '| --- | --- | --- | --- |'
    )
    for (const members of bundles) {
      const [first, ...rest] = members
      const where = /変わった範囲: ([^。）]+)/.exec(report[first].findings[0].message)?.[1] ?? ''
      const others = rest.map((id) => `\`${id}\``).join('、')
      lines.push(
        `| ${thumb(first)} | ${members.length} 枚 | ${escape(where)} | <details><summary>残り ${rest.length} 枚</summary>${others}</details> |`
      )
    }
    lines.push('')
  }

  // 層 6: 警告（エラー・警告）のない画像から、種で決まる無作為な一部を抜き出す
  const clean = ids.filter(
    (id) => !report[id].findings.some((f) => f.level === 'error' || f.level === 'warning')
  )
  const picked = sampleForReview(clean, seed)
  if (picked.length > 0) {
    lines.push(
      `### 抜き出して確かめる画像（警告のない ${clean.length} 枚から ${sampleCount(clean.length)} 枚）`,
      '',
      `種 \`${seed || '（指定なし）'}\` で選びました（同じ種なら同じ画像）。検査が見逃した問題がないか、赤枠が意図した要素を囲み、番号と説明が合っているかを確かめます。見逃しがあれば、事例として記録します（docs/guide-automation/verification/cases/README.md）。`,
      '',
      '| 画像 |',
      '| --- |'
    )
    for (const id of picked) lines.push(`| ${thumb(id)} |`)
    lines.push('')
  }

  if (!baseHasDefinitions) {
    lines.push(
      `${baseName} の報告に内容定義の記録がないため、内容定義の比較はしていません（この PR のマージ後から比べます）。`,
      ''
    )
  }
  const changed = changedImages
    .map((path) => path.split('/').pop() ?? path)
    .filter((name) => name.endsWith('.png'))
    .map((name) => name.replace(/\.png$/, ''))
  lines.push(`**${baseName} から撮り直した画像: ${changed.length} 枚**`, '')
  for (const id of changed) lines.push(`- \`${id}\``)
  if (changed.length > 0) lines.push('')
  return lines.join('\n')
}
