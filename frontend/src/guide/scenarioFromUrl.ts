import { SCENARIOS } from './scenarios'
import type { ScenarioName } from './types'

const isScenarioName = (name: string): name is ScenarioName => Object.hasOwn(SCENARIOS, name)

/** URL の ?scenario=<名前> を読む。無効な環境や不明な名前なら null */
export function readScenario(search: string, enabled: boolean): ScenarioName | null {
  if (!enabled) return null
  const name = new URLSearchParams(search).get('scenario')
  return name !== null && isScenarioName(name) ? name : null
}
