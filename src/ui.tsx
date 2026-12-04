import type { ComponentChildren } from 'preact'
import { useLayoutEffect } from 'preact/hooks'
import { close } from './lib/nav'

const svg = (d: ComponentChildren, fill = false) => (
  <svg viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}</svg>
)
export const Icon = {
  headphones: () => svg(<><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3.5" y="14" width="4.5" height="6.5" rx="1.5" /><rect x="16" y="14" width="4.5" height="6.5" rx="1.5" /></>),
  book: () => svg(<><path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2z" /><path d="M20 18v3H6a2 2 0 0 1-2-1.5" /></>),
  home: () => svg(<><path d="M3.5 11L12 4l8.5 7" /><path d="M6 9.5V20h12V9.5" /></>),
  chart: () => svg(<><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></>),
  gear: () => svg(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>),
  stop: () => svg(<rect x="7" y="7" width="10" height="10" rx="2" />, true),
  x: () => svg(<path d="M6 6l12 12M18 6L6 18" />),
  back: () => svg(<path d="M15 5l-7 7 7 7" />),
  chev: () => svg(<path d="M9 5l7 7-7 7" />),
  check: () => svg(<path d="M5 12.5l4.5 4.5L19 7.5" />),
  play: () => svg(<path d="M8 5.5v13l10.5-6.5z" />, true),
  pause: () => svg(<><rect x="6.5" y="5" width="4" height="14" rx="1" /><rect x="13.5" y="5" width="4" height="14" rx="1" /></>, true),
  lock: () => svg(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>),
  out: () => svg(<><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>),
  download: () => svg(<path d="M12 4v11M7 10l5 5 5-5M5 20h14" />),
  upload: () => svg(<path d="M12 20V9M7 14l5-5 5 5M5 4h14" />),
  plan: () => svg(<><rect x="4" y="4.5" width="16" height="16" rx="2" /><path d="M4 9.5h16M9 3v3M15 3v3M8 13.5h3M8 17h6" /></>),
  badge: () => svg(<><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="11" r="2.2" /><path d="M5.8 16.2c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14 10h4M14 13.5h4" /></>),
  clock: () => svg(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>),
  plus: () => svg(<path d="M12 5v14M5 12h14" />),
  trash: () => svg(<><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5" /></>),
  dots: () => svg(<><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></>, true),
}

/** The Fontaine fleur-de-lis (same drawing as the app icon). */
export function Fleur({ size = 22 }: { size?: number }) {
  return (
    <svg class="crest" style={{ width: size, height: size }} viewBox="0 0 100 92" fill="currentColor" role="img" aria-label="Fleur-de-lis">
      <path d="M50 2 C67 20 68 42 50 62 C32 42 33 20 50 2 Z" />
      <path d="M46 58 C29 63 10 54 11 38 C12 25 30 22 34 33 C37 42 30 46 26 42 C28 52 38 54 47 50 Z" />
      <path d="M54 58 C71 63 90 54 89 38 C88 25 70 22 66 33 C63 42 70 46 74 42 C72 52 62 54 53 50 Z" />
      <rect x="28" y="59" width="44" height="9" rx="4" />
      <path d="M43 67 L36 90 C45 86 49 79 50 73 C51 79 55 86 64 90 L57 67 Z" />
    </svg>
  )
}

function useEscape(onClose: () => void) {
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
}

/** Slides up from the bottom; tap outside or ✕ to close. */
export function Sheet({ title, children, onClose = close }: { title: string; children: ComponentChildren; onClose?: () => void }) {
  useEscape(onClose)
  return (
    <div class="scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div class="sheet-head"><span class="grabber" /><div class="between"><h2 class="h2">{title}</h2><button class="iconbtn ring press" aria-label="Close" onClick={onClose}><Icon.x /></button></div></div>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  )
}

export function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return <button class={`switch press${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
}

export function Seg<T extends string | number>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return <div class="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button class={value === v ? 'on press' : 'press'} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>
}

export function Spinner() { return <span class="spinner" aria-hidden="true" /> }

/** A small status chip for "ahead / on track / behind". */
export function Pace({ days }: { days: number }) {
  if (Math.abs(days) < 0.5) return <span class="chip ok"><Icon.check />On track</span>
  const n = Math.abs(days)
  const t = `${n} study day${n === 1 ? '' : 's'}`
  return days > 0 ? <span class="chip ok">{t} ahead</span> : <span class={`chip ${days <= -2 ? 'red' : 'gold'}`}>{t} behind</span>
}

/** − value + buttons. */
export function Stepper({ value, label, onChange, min = 0, max = 100, step = 1, fmt = String }: { value: number; label: string; onChange: (v: number) => void; min?: number; max?: number; step?: number; fmt?: (v: number) => string }) {
  return (
    <div class="stepper">
      <button class="round press" aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}>−</button>
      <span class="stepper-value num" aria-live="polite" aria-label={label}>{fmt(value)}</span>
      <button class="round press" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, Math.round((value + step) * 100) / 100))}>+</button>
    </div>
  )
}
