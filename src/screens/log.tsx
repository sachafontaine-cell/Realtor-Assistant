// Logging study time: with the session timer, or by hand here (an evening's reading, a second
// session, yesterday's time you forgot). Every entry moves the projected dates at once.
import { useState } from 'preact/hooks'
import { addLog, today } from '../lib/data'
import { addDays, fmtMin } from '../lib/days'
import type { Track } from '../lib/model'
import type { Block } from '../lib/schedule'
import { close } from '../lib/nav'
import { Seg, Sheet, Stepper } from '../ui'

export const TRACKS: [Track, string][] = [['principles', 'Principles'], ['practice', 'Practice'], ['legal', 'Legal'], ['prep', 'Prep']]

/** What you'd most likely be studying now: today's first planned block. */
export const suggestTrack = (blocks: Block[]): Track => (blocks.find((b) => b.track !== 'final')?.track as Track | undefined) ?? 'principles'

export function LogSheet({ track: initial = 'principles' as Track }: { track?: Track }) {
  const t = today.use()
  const [track, setTrack] = useState<Track>(initial)
  const [day, setDay] = useState<'today' | 'yesterday'>('today')
  const [min, setMin] = useState(60)
  const save = () => { addLog(day === 'today' ? t : addDays(t, -1), min, track, 'manual'); close() }
  return (
    <Sheet title="Log study time">
      <Seg label="Course" value={track} onChange={setTrack} options={TRACKS} />
      <Seg label="Day" value={day} onChange={setDay} options={[['today', 'Today'], ['yesterday', 'Yesterday']]} />
      <div class="wrapline" role="group" aria-label="Quick times">{[30, 60, 90, 120, 210].map((m) => <button class={`pill press${min === m ? ' on-gold' : ''}`} onClick={() => setMin(m)}>{fmtMin(m)}</button>)}</div>
      <div class="between"><b>Time</b><Stepper label="minutes" value={min} min={15} max={600} step={15} fmt={fmtMin} onChange={setMin} /></div>
      <button class="btn btn-primary press" onClick={save}>Log {fmtMin(min)}</button>
    </Sheet>
  )
}
