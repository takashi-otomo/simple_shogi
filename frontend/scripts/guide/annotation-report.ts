/**
 * 注釈の品質の報告（annotation-report.json）と、PR で人が確かめる画像の一覧（ジョブの概要）。
 *
 * 報告には、画像ごとに内容定義のハッシュと警告を書く。PR の向き先の報告と比べて、
 * 警告のある画像と、内容定義が変わった画像（画素の差が小さくても）を「要確認」に載せる。
 * 読み書きと比較だけで、撮り直しはしない
 */
import { createHash } from 'node:crypto'
import type { GuideShot } from '../../src/guide/types'

export interface ReportEntry {
  /** 画像に効く内容定義のハッシュ（前の形の報告にはない） */
  definition?: string
  warnings: string[]
}

/** 画像の id → 報告 */
export type AnnotationReport = Record<string, ReportEntry>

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

/** 前の形（id → 警告の配列）の報告も、今の形として読む */
export function normalizeReport(raw: unknown): AnnotationReport {
  const report: AnnotationReport = {}
  if (!raw || typeof raw !== 'object') return report
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(value)) report[id] = { warnings: value.map(String) }
    else if (value && typeof value === 'object') report[id] = value as ReportEntry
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

/** PR のジョブの概要に出す Markdown */
export function buildSummary(input: {
  report: AnnotationReport
  baseReport: AnnotationReport
  baseName: string
  changedImages: string[]
}): string {
  const { report, baseReport, baseName, changedImages } = input
  const ids = Object.keys(report)
  const baseHasDefinitions = Object.values(baseReport).some((entry) => entry.definition)
  const rows: [string, string][] = []
  for (const id of ids) {
    const entry = report[id]
    const reasons = [...entry.warnings]
    if (baseHasDefinitions) {
      const base = baseReport[id]?.definition
      if (base === undefined) reasons.unshift('内容定義が増えた')
      else if (base !== entry.definition) {
        reasons.unshift('内容定義が変わった（画素の差が小さくても確かめる）')
      }
    }
    for (const reason of reasons) rows.push([id, reason])
  }
  const reviewIds = new Set(rows.map(([id]) => id))
  const escape = (text: string) => text.replace(/\|/g, '\\|')
  const lines = [
    '## 遊び方ガイドの静止画',
    '',
    `**要確認: ${reviewIds.size}/${ids.length} 枚**（画像を開いて、赤枠と丸数字が意図どおりか確かめてください）`,
    ''
  ]
  if (rows.length > 0) {
    lines.push('| 画像 | 理由 |', '| --- | --- |')
    for (const [id, reason] of rows) lines.push(`| \`${id}\` | ${escape(reason)} |`)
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
