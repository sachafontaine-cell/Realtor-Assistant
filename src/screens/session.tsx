// Today's session: what to study, a timer that keeps running if you close the app, and Finish
// to log it. (Quizzes, weak-topic review and the math warm-up join this screen in Phase 2.)
import { useEffect, useState } from 'preact/hooks'
import { addLog, setTimer, timer, today } from '../lib/data'
import { diffDays, fmtDay, fmtMin } from '../lib/days'
import { trackName, type Track } from '../lib/model'
import { useLive } from '../lib/live'
import { go } from '../lib/nav'
import { Icon, Seg, Stepper } from '../ui'
import { TRACKS, suggestTrack } from './log'

const elapsed = (t: { startedAt?: number; accMs: number }, now = Date.now()) => t.accMs + (t.startedAt ? now - t.startedAt : 0)
const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
// A timer left running overnight is capped: you confirm the minutes before they're logged.
const CAP_MIN = 8 * 60

export function SessionScreen() {
  const { blocks, proj, v } = useLive()
  const t = timer.use()
  const day = today.use()
  const [, tick] = useState(0)
  const [confirm, setConfirm] = useState<number | null>(null)
  const [saved, setSaved] = useState<{ min: number; track: Track; exam?: string } | null>(null)
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i) }, [])

  const track: Track = t?.track ?? suggestTrack(blocks)
  const ms = t ? elapsed(t) : 0
  const running = !!t?.startedAt
  const planned = blocks.filter((b) => b.track === track).reduce((s, b) => s + b.minutes, 0)

  const setTrack = (tr: Track) => setTimer({ track: tr, accMs: t?.accMs ?? 0, startedAt: t?.startedAt })
  const startStop = () => {
    const now = Date.now()
    if (running) setTimer({ track, accMs: elapsed(t!, now) })
    else setTimer({ track, accMs: t?.accMs ?? 0, startedAt: now })
  }
  const finish = () => {
    const min = Math.min(CAP_MIN, Math.max(1, Math.round(ms / 60000)))
    if (t?.startedAt) setTimer({ track, accMs: elapsed(t) })
    setConfirm(min)
  }
  const log = () => {
    if (confirm == null) return
    const before = proj.ok ? proj.exam : undefined
    addLog(day, confirm, track, 'timer')
    setTimer(null)
    setSaved({ min: confirm, track, exam: before })
    setConfirm(null)
  }

  return (
    <div class="main">
      <div class="between">
        <button class="iconbtn ring press" aria-label="Close" onClick={() => go('home', undefined, true)}><Icon.x /></button>
        <span class="label">Today’s session</span>
        <span style={{ width: 44 }} />
      </div>

      {saved ? (
        <SavedCard saved={saved} onAgain={() => setSaved(null)} />
      ) : (
        <>
          <section class="card today" aria-label="Today's plan">
            <span class="label">Planned for the rest of today</span>
            {blocks.length ? blocks.map((b) => (
              <div class={`block${b.track === 'final' ? ' final' : ''}`}><span class="dot" /><span class="grow">{b.track === 'final' ? `${trackName(b.course!)} final exam` : trackName(b.track)}</span><b class="num">{fmtMin(b.minutes)}</b></div>
            )) : <p class="muted">Nothing planned now. Extra time moves your dates in.</p>}
            {v && v.doneToday > 0 && <p class="muted small">Already logged today: {fmtMin(v.doneToday)}.</p>}
          </section>

          <Seg label="Studying" value={track} onChange={setTrack} options={TRACKS} />
          <div class="card hero tcenter" aria-label="Timer">
            <div class="clock" role="timer" aria-live="off">{clock(ms)}</div>
            <p class="muted">{trackName(track)}{planned ? ` · ${fmtMin(planned)} planned` : ''}{running ? ' · running, even if you close the app' : ms ? ' · paused' : ''}</p>
          </div>

          {confirm != null ? (
            <div class="card card-pad stack" aria-label="Confirm time">
              <div class="between"><b>Log {trackName(track)}</b><Stepper label="minutes to log" value={confirm} min={1} max={CAP_MIN} step={5} fmt={fmtMin} onChange={setConfirm} /></div>
              <div class="row">
                <button class="btn btn-quiet grow press" onClick={() => setConfirm(null)}>Back</button>
                <button class="btn btn-primary grow press" onClick={log}>Log it</button>
              </div>
            </div>
          ) : (
            <div class="startdock">
              <button class="btn btn-primary btn-big press" onClick={startStop}>{running ? <><Icon.pause />Pause</> : <><Icon.play />{ms ? 'Resume' : 'Start the timer'}</>}</button>
              <div class="row">
                <button class="btn btn-quiet grow press" disabled={ms < 30000} onClick={finish}><Icon.check />Finish and log</button>
                {ms > 0 && !running && <button class="btn btn-danger btn-sm press" onClick={() => { if (confirm == null && window.confirm('Discard this timer?')) setTimer(null) }}>Discard</button>}
              </div>
              <p class="muted tcenter small">Quizzes, weak-topic review and the math warm-up join this screen in the next update.</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function SavedCard({ saved, onAgain }: { saved: { min: number; track: Track; exam?: string }; onAgain: () => void }) {
  const { proj, v } = useLive()
  const shift = saved.exam && proj.ok ? diffDays(saved.exam, proj.exam) : 0
  return (
    <section class="card hero" aria-label="Logged" role="status">
      <span class="chip ok" style={{ alignSelf: 'flex-start' }}><Icon.check />Logged {fmtMin(saved.min)} · {trackName(saved.track)}</span>
      {proj.ok && <><span class="label">State exam, projected</span><div class="big-date">{fmtDay(proj.exam)}</div></>}
      <p class="muted">{shift < 0 ? `${-shift} day${shift === -1 ? '' : 's'} sooner than before this session.` : proj.ok && (proj.bottleneck === 'rules' || proj.bottleneck === 'dre') ? 'Waiting rules set the exam date; this time builds your margin.' : 'Keep the pace and the date holds.'}{v ? ` Today: ${fmtMin(v.doneToday)}.` : ''}</p>
      <div class="row">
        <button class="btn btn-quiet grow press" onClick={() => go('home', undefined, true)}>Done</button>
        <button class="btn btn-primary grow press" onClick={onAgain}>Another block</button>
      </div>
    </section>
  )
}
