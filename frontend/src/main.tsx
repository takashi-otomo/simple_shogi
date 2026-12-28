import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { createBrowserServices } from './composition/browserServices'
import { STORY_IDS } from './domain/cpu/story'
import { allMembersOpen, wantsAllOpen, wantsAllStories } from './composition/openAllMembers'
import { prepareScenario } from './guide/prepareScenario'
import { readScenario } from './guide/scenarioFromUrl'
import './styles/global.css'

const browserServices = createBrowserServices()
/** ?scenario=<名前> と ?open=all、?stories=all は、開発時とガイドの撮影用ビルドでだけ使える */
const scenariosEnabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
const { search } = window.location
const services = {
  ...browserServices,
  ...(wantsAllOpen(search, scenariosEnabled) && { storyProgress: allMembersOpen }),
  ...(wantsAllStories(search, scenariosEnabled) && { stories: STORY_IDS })
}
const scenario = readScenario(search, scenariosEnabled)
const initialSession = scenario === null ? undefined : prepareScenario(scenario, services)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={services} initialSession={initialSession} />
  </StrictMode>
)
