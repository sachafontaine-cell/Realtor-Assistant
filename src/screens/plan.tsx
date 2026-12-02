// The Master Plan in three sections: Dates (milestones now vs the locked plan, week by week,
// versions), Courses (hours, finals, certificates, study log) and Licensing (steps and rules).
import { useState } from 'preact/hooks'
import { addLog, plans, removeLog, savePlan, setCourse, state as getState } from '../lib/data'
import { diffDays, fmtDay, fmtMin, fmtShift, fmtShort, hrs, type Day } from '../lib/days'
import { COURSES, trackName, type CourseId, type MilestoneId, type PlanVersion } from '../lib/model'
import { makePlan, minutesFor, weeks } from '../lib/plan'
import { milestonesOf, whySetBy, type Projection } from '../lib/schedule'
import { useLive } from '../lib/live'
import { close, go, isOpen, open, overlays, route } from '../lib/nav'
import { LicensingBody } from './licensing'
import { uid } from '../lib/store'
import { Icon, Pace, Seg, Sheet, Stepper, Switch } from '../ui'

const ROWS: [MilestoneId, string][] = [
  ['final:principles', 'Principles final'], ['final:practice', 'Practice final'], ['final:legal', 'Legal Aspects final'],
  ['studyReady', 'Ready to test'], ['apply', 'Application sent'], ['exam', 'State exam'], ['license', 'Licensed'],
]

export type PlanTab = 'dates' | 'courses' | 'licensing'

export function PlanScreen() {
  const { state, today, proj, plan, v } = useLive()
  const r = route.use()
  overlays.use()
  const all = plans.use()
  const [allWeeks, setAllWeeks] = useState(false)
  const tab: PlanTab = r.section === 'courses' || r.section === 'licensing' ? r.section : 'dates'
  const setTab = (t: PlanTab) => go('plan', t === 'dates' ? undefined : t, true)
  if (!plan) return <main class="main"><h1 class="h1">Plan</h1><p class="empty">No plan yet.</p></main>
  const now = proj.ok ? milestonesOf(proj) : {}
  const ws = weeks(plan, state.logs, proj.ok ? proj : undefined, today)
  const cur = Math.max(0, ws.findIndex((w) => w.current))
  const shownWeeks = allWeeks ? ws : ws.slice(Math.max(0, cur - 1), cur + 3)
  const moved = ROWS.filter(([id]) => plan.milestones[id] && now[id] && plan.milestones[id] !== now[id]).length
  return (
    <main class="main">
      <div class="between"><h1 class="h1">Plan</h1><span class="chip plain"><Icon.lock />v{plan.n} · {fmtShort(new Date(plan.at).toISOString().slice(0, 10))}</span></div>
      <Seg label="Plan section" value={tab} onChange={setTab} options={[['dates', 'Dates'], ['courses', 'Courses'], ['licensing', 'Licensing']]} />

      {tab === 'dates' && <>
        <section class="card card-pad stack" aria-label="Milestones">
          <div class="between"><span class="label">{moved ? `${moved} date${moved === 1 ? '' : 's'} moved` : 'All on plan'}</span>{v && <Pace days={v.days} />}</div>
          <div class="timeline">
            {ROWS.map(([id, label]) => {
              const a = plan.milestones[id], b = now[id]
              const d = a && b ? diffDays(a, b) : 0
              return (
                <div class={`tl-row${b && b < today ? ' past' : ''}`}>
                  <span class="tl-dot" /><span class="grow">{label}</span>
                  {d !== 0 && <span class={`chip ${d > 0 ? 'red' : 'ok'}`}>{fmtShift(d)}</span>}
                  <b class="num">{b ? fmtShort(b) : '–'}</b>
                </div>
              )
            })}
          </div>
          {proj.ok && <p class="muted small">Exam date {whySetBy(proj)}</p>}
          <button class="btn btn-quiet btn-sm press" disabled={!proj.ok} onClick={() => open({ kind: 'rebase' })}>Update the plan…</button>
        </section>

        <section class="section" aria-label="Week by week">
          <div class="between"><span class="label">Week by week</span><span class="muted small">done / planned</span></div>
          <div class="setgroup">
            {shownWeeks.map((w) => {
              const top = Math.max(w.planned, w.done + w.ahead, 1)
              return (
                <div class={`wk${w.current ? ' now' : ''}`}>
                  <span class="num">{w.current ? 'This week' : fmtShort(w.start)}</span>
                  <div class="bar" aria-hidden="true"><i style={{ left: 0, width: `${(w.planned / top) * 100}%` }} /><span style={{ position: 'relative', width: `${(w.done / top) * 100}%` }} /></div>
                  <b class="num">{hrs(w.done)}/{hrs(w.planned)} h</b>
                </div>
              )
            })}
          </div>
          {ws.length > shownWeeks.length || allWeeks ? <button class="link press" onClick={() => setAllWeeks(!allWeeks)}>{allWeeks ? 'Show fewer weeks' : `Show all ${ws.length} weeks`}</button> : null}
        </section>

        <section class="section" aria-label="Versions">
          <span class="label">Plan versions</span>
          <div class="setgroup">
            {[...all].reverse().map((p) => (
              <div class="setrow"><span class="grow"><b>Version {p.n}</b>{p.status === 'active' ? ' · active' : ''}<br /><span class="muted small">{fmtDay(new Date(p.at).toISOString().slice(0, 10))} · {p.reason}</span></span><span class="setval num">Exam {p.milestones.exam ? fmtShort(p.milestones.exam) : '–'}</span></div>
            ))}
          </div>
        </section>
      </>}

      {tab === 'courses' && <>
        {COURSES.map((c) => <CourseCard id={c.id} proj={proj.ok ? proj : undefined} />)}
        <p class="setnote">Hours are your own log. DRE counts Easy2Pass’s: tap a course → Match Easy2Pass if they differ.</p>
        <section class="section" aria-label="Study log">
          <span class="label">Study log</span>
          <div class="setgroup">
            {state.logs.length ? [...state.logs].reverse().slice(0, 12).map((l) => (
              <div class="setrow">
                <span class="grow"><b>{trackName(l.track)}</b> · {fmtMin(l.minutes)}<br /><span class="muted small">{fmtDay(l.day)}{l.how === 'before' ? ' · before the plan' : l.how === 'timer' ? ' · timer' : ''}</span></span>
                <button class="iconbtn press" aria-label={`Delete ${trackName(l.track)} ${fmtMin(l.minutes)} on ${fmtDay(l.day)}`} onClick={() => { if (confirm('Delete this entry?')) removeLog(l.id) }}><Icon.trash /></button>
              </div>
            )) : <p class="empty">Nothing logged yet.</p>}
          </div>
        </section>
      </>}

      {tab === 'licensing' && <LicensingBody />}

      {isOpen('rebase') && proj.ok && <Rebase plan={plan} proj={proj} today={today} />}
      {overlays.get().filter((o) => o.kind === 'course').map((o) => <CourseSheet id={o.arg as CourseId} />)}
    </main>
  )
}

function CourseCard({ id, proj }: { id: CourseId; proj?: Projection }) {
  const { state } = useLive()
  const c = state.courses[id]
  const need = state.facts['course.hours'].value * 60
  const min = c.final === 'passed' ? Math.max(need, minutesFor(state.logs, id)) : minutesFor(state.logs, id)
  const name = COURSES.find((x) => x.id === id)!.name
  const opens = proj?.eligible[id]
  return (
    <button class="card card-pad course press" style={{ textAlign: 'left' }} onClick={() => open({ kind: 'course', arg: id })} aria-label={`${name}: details`}>
      <div class="between"><b>{name}</b><Icon.chev /></div>
      <div class="between"><span class="muted num">{hrs(Math.min(min, need))}/{hrs(need)} h</span><span class="muted num">{Math.round((Math.min(min, need) / need) * 100)}%</span></div>
      <div class="bar"><span style={{ width: `${Math.min(100, (min / need) * 100)}%` }} /></div>
      <div class="meta">
        {c.final === 'passed' ? <span class="chip ok"><Icon.check />Final passed{c.finalOn ? ` ${fmtShort(c.finalOn)}` : ''}{c.finalScore ? ` · ${c.finalScore}%` : ''}</span>
          : c.final === 'failed' ? <span class="chip red">Final to retake</span>
          : proj?.finals[id] ? <span class="chip gold">Final {fmtShort(proj.finals[id]!)}{opens && opens !== proj.finals[id] ? ` · opens ${fmtShort(opens)}` : ''}</span>
          : opens ? <span class="chip plain">Final opens {fmtShort(opens)}</span> : null}
        {c.cert ? <span class="chip ok"><Icon.check />Certificate</span> : c.final === 'passed' ? <span class="chip gold">Get the certificate</span> : null}
      </div>
    </button>
  )
}

function CourseSheet({ id }: { id: CourseId }) {
  const { state, today } = useLive()
  const c = state.courses[id]
  const logged = minutesFor(state.logs, id)
  const [provider, setProvider] = useState(Math.round((logged / 60) * 2) / 2)
  const match = () => { const diff = Math.round(provider * 60 - logged); if (diff) addLog(today, diff, id, 'manual') }
  return (
    <Sheet title={COURSES.find((x) => x.id === id)!.name}>
      <div class="setgroup">
        <div class="setrow"><span class="grow"><b>Match Easy2Pass</b><br /><span class="muted">Your log: {hrs(logged)} h</span></span><Stepper label="Easy2Pass hours" value={provider} max={45} step={0.5} fmt={(v) => `${v} h`} onChange={setProvider} /></div>
        <button class="setrow press" disabled={Math.round(provider * 60) === logged} onClick={match}><Icon.check /><span class="grow">Set my log to {provider} h</span></button>
      </div>
      <span class="label">Final exam</span>
      <Seg label="Final" value={c.final} onChange={(v) => setCourse(id, { final: v, finalOn: v === 'pending' ? undefined : c.finalOn ?? today })} options={[['pending', 'Not yet'], ['passed', 'Passed'], ['failed', 'Retake']]} />
      {c.final === 'passed' && (
        <div class="setgroup">
          <label class="setrow"><span class="grow"><b>Date</b></span><input class="field" style={{ width: '52%' }} type="date" max={today} value={c.finalOn ?? today} aria-label="Final date" onInput={(e) => setCourse(id, { finalOn: ((e.target as HTMLInputElement).value || today) as Day })} /></label>
          <div class="setrow"><span class="grow"><b>Score</b></span><Stepper label="final score" value={c.finalScore ?? 80} min={0} max={100} fmt={(v) => `${v}%`} onChange={(v) => setCourse(id, { finalScore: v })} /></div>
          <div class="setrow"><span class="grow"><b>Certificate received</b><br /><span class="muted">Needed for the application</span></span><Switch on={c.cert} label="Certificate received" onChange={(v) => setCourse(id, { cert: v, certOn: v ? today : undefined })} /></div>
        </div>
      )}
      <button class="btn btn-quiet press" onClick={close}>Done</button>
    </Sheet>
  )
}

const REASONS: [string, string][] = [['behind', 'I’m behind'], ['ahead', 'I’m ahead'], ['hours', 'Hours changed'], ['rules', 'Rules changed']]
const REASON_TEXT: Record<string, string> = { behind: 'Fell behind: reset to the current pace', ahead: 'Ahead: lock in the earlier dates', hours: 'Study hours changed', rules: 'Licensing or provider rules changed' }

/** A new plan version needs your approval: old and new dates side by side. */
function Rebase({ plan, proj, today }: { plan: PlanVersion; proj: Projection; today: Day }) {
  const [why, setWhy] = useState('behind')
  const next = milestonesOf(proj)
  const approve = () => {
    savePlan(makePlan(getState(), proj, today, plan.n + 1, REASON_TEXT[why], uid(), Date.now()))
    close()
  }
  return (
    <Sheet title={`Plan version ${plan.n + 1}`}>
      <p class="muted">The new version takes today’s projection as the plan. Version {plan.n} is kept in the history.</p>
      <Seg label="Reason" value={why} onChange={setWhy} options={REASONS} />
      <div class="card card-pad compare">
        <span class="h">Milestone</span><span class="h">v{plan.n}</span><span class="h">v{plan.n + 1}</span>
        {ROWS.map(([id, label]) => {
          const a = plan.milestones[id], b = next[id]
          return <><span>{label}</span><span class="num muted">{a ? fmtShort(a) : '–'}</span><b class="num new">{b ? fmtShort(b) : '–'}</b></>
        })}
      </div>
      {plan.milestones.exam && <p class="muted">State exam: {fmtShift(diffDays(plan.milestones.exam, proj.exam))} · weekly time {hrs(getState().settings.week.reduce((a, b) => a + b, 0))} h.</p>}
      <div class="row">
        <button class="btn btn-quiet grow press" onClick={close}>Keep version {plan.n}</button>
        <button class="btn btn-primary grow press" onClick={approve}>Approve</button>
      </div>
    </Sheet>
  )
}
