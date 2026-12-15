import { parseTacticScenario, SCENARIOS } from './scenarios'
import { TACTIC_MOVES } from './tactics/sequences'
import type { GuideScenario, ScenarioName } from './types'

const isScenarioName = (name: string): name is ScenarioName => Object.hasOwn(SCENARIOS, name)

/** URL の ?scenario=<名前> を読む。無効な環境や不明な名前（戦法の手数の範囲外を含む）なら null */
export function readScenario(search: string, enabled: boolean): GuideScenario | null {
  if (!enabled) return null
  const name = new URLSearchParams(search).get('scenario')
  if (name === null) return null
  if (isScenarioName(name)) return name
  const tactic = parseTacticScenario(name)
  if (tactic && tactic.ply >= 1 && tactic.ply <= TACTIC_MOVES[tactic.id].length) {
    return name as GuideScenario
  }
  return null
}
