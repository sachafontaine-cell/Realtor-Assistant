import { Icon } from './ui'
import { go, route } from './lib/nav'
import { loaded, profile } from './lib/data'
import { Home } from './screens/home'
import { SessionScreen } from './screens/session'
import { PlanScreen } from './screens/plan'
import { Licensing } from './screens/licensing'
import { Progress } from './screens/progress'
import { Settings } from './screens/settings'
import { Start } from './screens/start'

export function App() {
  const r = route.use()
  const p = profile.use()
  if (!loaded.use()) return null
  if (!p.onboarded || r.name === 'start') return <div class="shell"><Start /></div>
  if (r.name === 'session') return <div class="shell"><SessionScreen /></div>
  const tabs = [['home', 'Home', Icon.home], ['plan', 'Plan', Icon.plan], ['progress', 'Progress', Icon.chart], ['licensing', 'Licensing', Icon.badge], ['settings', 'Settings', Icon.gear]] as const
  return (
    <div class="shell">
      {r.name === 'plan' ? <PlanScreen /> : r.name === 'progress' ? <Progress /> : r.name === 'licensing' ? <Licensing /> : r.name === 'settings' ? <Settings /> : <Home />}
      <nav class="tabbar" aria-label="Sections">
        {tabs.map(([name, label, I]) => (
          <button class={`tab press${r.name === name ? ' on' : ''}`} aria-current={r.name === name ? 'page' : undefined} onClick={() => go(name, undefined, true)}>
            <I />{label}
          </button>
        ))}
      </nav>
    </div>
  )
}
