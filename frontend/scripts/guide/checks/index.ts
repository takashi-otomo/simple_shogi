/**
 * 検査の登録と実行。検査を足すときは、部品を作って CHECKS の一覧に足すだけ。
 * 誤検出の多い検査の段階を下げるときは、LEVEL_OVERRIDES に 1 行足す（検査の本体は触らない）
 */
import { appearanceChecks } from './appearance'
import { changeChecks } from './change'
import { placementChecks } from './placement'
import { targetChecks } from './target'
import type { Check, CheckContext, Finding, Level } from './types'

export type {
  Check,
  CheckContext,
  Finding,
  Level,
  Layer,
  TextBox,
  TargetMeasure,
  ChangeMeasure
} from './types'

/** 登録した検査（層の順） */
export const CHECKS: Check[] = [
  ...placementChecks,
  ...targetChecks,
  ...appearanceChecks,
  ...changeChecks
]

/**
 * 検査ごとの段階の上書き（検査の id → 段階）。誤検出が多い検査を warning → recommend に下げるなど。
 * 下げた理由と、そのときの誤検出の件数は docs/guide-automation/verification/ に記録する
 */
export const LEVEL_OVERRIDES: Partial<Record<string, Level>> = {}

/** 段階ごとの優先度の係数。優先度 = Σ（検査の重さ × 係数） */
export const LEVEL_FACTOR: Record<Level, number> = { error: 100, warning: 10, recommend: 1 }

export const levelOf = (check: Check, overrides = LEVEL_OVERRIDES): Level =>
  overrides[check.id] ?? check.level

/** 全検査を動かし、指摘を段階つきで返す */
export function runChecks(
  context: CheckContext,
  checks: Check[] = CHECKS,
  overrides: Partial<Record<string, Level>> = LEVEL_OVERRIDES
): Finding[] {
  return checks.flatMap((check) =>
    check.run(context).map((draft) => ({
      check: check.id,
      level: levelOf(check, overrides),
      ...(draft.label === undefined ? {} : { label: draft.label }),
      message: draft.message,
      ...(draft.group === undefined ? {} : { group: draft.group })
    }))
  )
}

/** 画像の優先度。指摘の重さ（検査の weight、登録がなければ 5）に段階の係数を掛けて足す */
export function priorityOf(findings: Finding[], checks: Check[] = CHECKS): number {
  const weights = new Map(checks.map((check) => [check.id, check.weight]))
  return findings.reduce(
    (sum, finding) => sum + (weights.get(finding.check) ?? 5) * LEVEL_FACTOR[finding.level],
    0
  )
}
