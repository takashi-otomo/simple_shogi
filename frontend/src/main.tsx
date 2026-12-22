import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import type { GameSession } from './application/gameSession'
import { readScenario } from './guide/scenarioFromUrl'
import { buildScenario } from './guide/scenarios'
import { HISTORY_STORAGE_KEY } from './infrastructure/storage/localStorageGameRecordRepository'
import { createLocalStorageGameSettingsRepository } from './infrastructure/storage/localStorageGameSettingsRepository'
import './styles/global.css'

/** ?scenario=<名前> は、開発時とガイドの撮影用ビルドでだけ使える */
function scenarioSession(): GameSession | undefined {
  const enabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
  const name = readScenario(window.location.search, enabled)
  if (name === null) return undefined
  const { session, history, settings } = buildScenario(name)
  // 履歴を持たないシナリオでは、手元の記録を消さないように書き込まない
  if (history.length > 0) {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history))
  }
  // 設定を持つシナリオだけ、対局の設定を書き込む（App が読み込む前に）
  if (settings) createLocalStorageGameSettingsRepository().save(settings)
  return session
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialSession={scenarioSession()} />
  </StrictMode>
)
