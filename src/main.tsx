import { render } from 'preact'
import './styles.css'
import { App } from './app'
import { load, profile } from './lib/data'
import { route, go } from './lib/nav'
import { applyUpdate, onUpdateReady, startUpdates, setHomeCheck } from './lib/update'

await load()

// First start: onboarding. A session screen isn't resumed after the app was closed (the timer is).
if (!profile.get().onboarded) go('start', undefined, true)
else if (route.get().name === 'start') go('home', undefined, true)

render(<App />, document.getElementById('app')!)

// A new version is applied when you leave the app, never in the middle of a session.
setHomeCheck(() => route.get().name !== 'session' && route.get().name !== 'start')
// A new version that arrives right after opening, before you've touched anything, is applied
// at once (a blink), so you don't have to leave and come back to see it.
const openedAt = Date.now()
let touched = false
addEventListener('pointerdown', () => { touched = true }, { once: true, capture: true })
onUpdateReady(() => { if (!touched && Date.now() - openedAt < 20000 && route.get().name === 'home') applyUpdate() })
startUpdates()
