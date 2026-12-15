import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { HISTORY_STORAGE_KEY } from './domain/history'
import type { GameState } from './domain/types'
import { readScenario } from './guide/scenarioFromUrl'
import { buildScenario } from './guide/scenarios'
import './styles/global.css'

/** ?scenario=<名前> は、開発時とガイドの撮影用ビルドでだけ使える */
function scenarioGame(): GameState | undefined {
  const enabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
  const name = readScenario(window.location.search, enabled)
  if (name === null) return undefined
  const { game, history } = buildScenario(name)
  // 履歴を持たないシナリオでは、手元の記録を消さないように書き込まない
  if (history.length > 0) {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history))
  }
  return game
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialGame={scenarioGame()} />
  </StrictMode>
)
