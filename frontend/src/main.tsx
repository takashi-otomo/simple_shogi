import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { createBrowserServices } from './composition/browserServices'
import { prepareScenario } from './guide/prepareScenario'
import { readScenario } from './guide/scenarioFromUrl'
import './styles/global.css'

const services = createBrowserServices()
/** ?scenario=<名前> は、開発時とガイドの撮影用ビルドでだけ使える */
const scenariosEnabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
const scenario = readScenario(window.location.search, scenariosEnabled)
const initialSession = scenario === null ? undefined : prepareScenario(scenario, services)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={services} initialSession={initialSession} />
  </StrictMode>
)
