import { Icon } from './ui'
import { go, route } from './lib/nav'
import { loaded, profile } from './lib/data'
import { Home } from './screens/home'
import { SessionScreen } from './screens/session'
import { PlanScreen } from './screens/plan'
import { Progress } from './screens/progress'
import { Cram } from './screens/cram'
import { Reader } from './screens/reader'
import { Listen, MiniPlayer } from './screens/listen'
import { Settings } from './screens/settings'
import { Start } from './screens/start'

export function App() {
  const r = route.use()
  const p = profile.use()
  if (!loaded.use()) return null
  if (!p.onboarded || r.name === 'start') return <div class="shell"><Start /></div>
  if (r.name === 'session') return <div class="shell"><SessionScreen /></div>
  if (r.name === 'cram') return <div class="shell"><Cram /></div>
  if (r.name === 'read') return <div class="shell"><Reader /></div>
  if (r.name === 'listen') return <div class="shell"><Listen /></div>
  const tabs = [['home', 'Home', Icon.home], ['progress', 'Progress', Icon.chart], ['plan', 'Plan', Icon.plan], ['settings', 'Settings', Icon.gear]] as const
  return (
    <div class="shell">
      {r.name === 'plan' ? <PlanScreen /> : r.name === 'progress' ? <Progress /> : r.name === 'settings' ? <Settings /> : <Home />}
      <MiniPlayer />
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
