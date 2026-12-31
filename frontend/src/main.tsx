import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { createBrowserServices, openGuardedProgress } from './composition/browserServices'
import { STORY_IDS } from './domain/cpu/story'
import { allMembersOpen, wantsAllOpen, wantsAllStories } from './composition/openAllMembers'
import { secureUrl } from './composition/secureUrl'
import { prepareScenario } from './guide/prepareScenario'
import { readScenario } from './guide/scenarioFromUrl'
// 書体は自分のサイトから配る（見た人の IP アドレスを、書体の配布元に伝えないため）
import '@fontsource/zen-kaku-gothic-new/400.css'
import '@fontsource/zen-kaku-gothic-new/500.css'
import '@fontsource/zen-kaku-gothic-new/700.css'
import '@fontsource/shippori-mincho-b1/600.css'
import '@fontsource/shippori-mincho-b1/700.css'
import '@fontsource/shippori-mincho-b1/800.css'
import './styles/global.css'
import './styles/motion.css'

const secure = secureUrl(
  window.location.href,
  window.isSecureContext,
  import.meta.env.VITE_ONLINE === 'on'
)
if (secure) {
  window.location.replace(secure)
  // 移るまで、ここから先を動かさない
  await new Promise(() => {})
}

const browserServices = createBrowserServices()
/** ?scenario=<名前> と ?open=all、?stories=all は、開発時とガイドの撮影用ビルドでだけ使える */
const scenariosEnabled = import.meta.env.DEV || import.meta.env.VITE_GUIDE_SCENARIOS === 'true'
const { search } = window.location
const services = {
  ...browserServices,
  ...(await openGuardedProgress()),
  ...(wantsAllOpen(search, scenariosEnabled) && { storyProgress: allMembersOpen, referee: null }),
  ...(wantsAllStories(search, scenariosEnabled) && { stories: STORY_IDS })
}
const scenario = readScenario(search, scenariosEnabled)
const initialSession = scenario === null ? undefined : prepareScenario(scenario, services)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={services} initialSession={initialSession} />
  </StrictMode>
)
