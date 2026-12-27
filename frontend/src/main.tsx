import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { createBrowserServices } from './composition/browserServices'
import { allMembersOpen, wantsAllOpen } from './composition/openAllMembers'
import { prepareScenario } from './guide/prepareScenario'
import { readScenario } from './guide/scenarioFromUrl'
import './styles/global.css'

const browserServices = createBrowserServices()
/** ?scenario=<名前> と ?open=all は、開発時とガイドの撮影用ビルドでだけ使える */
const scenariosEnabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
const services = wantsAllOpen(window.location.search, scenariosEnabled)
  ? { ...browserServices, storyProgress: allMembersOpen }
  : browserServices
const scenario = readScenario(window.location.search, scenariosEnabled)
const initialSession = scenario === null ? undefined : prepareScenario(scenario, services)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={services} initialSession={initialSession} />
  </StrictMode>
)
