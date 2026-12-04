// The Master Plan in three sections: Dates (milestones now vs the locked plan, week by week,
// versions), Courses (hours, finals, certificates, study log) and Licensing (steps and rules).
import { useState } from 'preact/hooks'
import { BookRow } from './log'
import { OUTLINES } from '../lib/outlines'
import { plans, removeLog, savePlan, setChaptersDone, setCourse, state as getState } from '../lib/data'
import { diffDays, fmtDay, fmtMin, fmtShift, fmtShort, hrs, type Day } from '../lib/days'
import { COURSES, trackName, type CourseId, type MilestoneId, type PlanVersion } from '../lib/model'
import { makePlan, weeks } from '../lib/plan'
import { chapterCount, chapterLabel, chaptersDone } from '../lib/chapters'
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

/** Milestones in the order they happen (by the newer date, else the planned one). */
const inOrder = (a: Partial<Record<MilestoneId, Day>>, b: Partial<Record<MilestoneId, Day>>) =>
  [...ROWS].sort(([x], [y]) => (b[x] ?? a[x] ?? '9').localeCompare(b[y] ?? a[y] ?? '9'))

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
            {inOrder(plan.milestones, now).map(([id, label]) => {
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
        <p class="setnote">Tap a course to tick chapters, enter its chapter titles, or record the final and certificate.</p>
        <section class="section" aria-label="Study log">
          <span class="label">Activity</span>
          <div class="setgroup">
            {state.logs.length ? [...state.logs].reverse().slice(0, 12).map((l) => (
              <div class="setrow">
                <span class="grow"><b>{trackName(l.track)}</b> · {l.how === 'chapter' ? 'chapters' : l.track === 'prep' ? 'exam prep' : 'hours'} ({fmtMin(l.minutes)})<br /><span class="muted small">{fmtDay(l.day)}{l.how === 'before' ? ' · before the plan' : ''}</span></span>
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
  const n = chapterCount(c)
  const done = chaptersDone(state.logs, c, need)
  const name = COURSES.find((x) => x.id === id)!.name
  const opens = proj?.eligible[id]
  return (
    <button class="card card-pad course press" style={{ textAlign: 'left' }} onClick={() => open({ kind: 'course', arg: id })} aria-label={`${name}: details`}>
      <div class="between"><b>{name}</b><Icon.chev /></div>
      <div class="between"><span class="muted num">{done}/{n} chapters{c.chapters?.length ? '' : ' (estimate)'}</span><span class="muted num">{Math.round((done / n) * 100)}%</span></div>
      <div class="bar"><span style={{ width: `${(done / n) * 100}%` }} /></div>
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
  const need = state.facts['course.hours'].value * 60
  const n = chapterCount(c)
  const done = chaptersDone(state.logs, c, need)
  const [names, setNames] = useState((c.chapters ?? []).join('\n'))
  const saveNames = () => {
    const list = names.split('\n').map((x) => x.replace(/^\s*(chapter|ch\.?|lesson|unit)?\s*\d+\s*[:.)-]?\s*/i, '').trim()).filter(Boolean)
    setCourse(id, { chapters: list.length ? list : undefined })
  }
  return (
    <Sheet title={COURSES.find((x) => x.id === id)!.name}>
      <span class="label">Chapters · {done} of {n} done</span>
      <BookRow id={id} />
      <div class="setgroup chlist">
        {Array.from({ length: n }, (_, i) => i + 1).map((k) => (
          <button class={`setrow press${k <= done ? ' on' : ''}`} aria-pressed={k <= done} onClick={() => setChaptersDone(id, k <= done ? k - 1 : k)}>
            <span class="mark">{k <= done && <Icon.check />}</span><span class="grow">{chapterLabel(c, k)}</span>
          </button>
        ))}
      </div>
      <p class="setnote">Tap a chapter to mark it and every one before it done; tap a done one to undo from there. Match Easy2Pass any time.{OUTLINES[id] ? ` Textbook: ${OUTLINES[id]!.book}, ${OUTLINES[id]!.edition}.` : ''}</p>
      {!c.chapters?.length && (
        <div class="setgroup"><div class="setrow"><span class="grow"><b>Number of chapters</b><br /><span class="muted small">Until the chapter list is in</span></span><Stepper label="number of chapters" value={n} min={1} max={40} onChange={(v) => setCourse(id, { chapterCount: v })} /></div></div>
      )}
      <details class="setgroup" style={{ padding: '10px 14px' }}>
        <summary class="strong">Chapter titles</summary>
        <textarea class="field" style={{ height: '140px', padding: '10px', marginTop: '8px' }} aria-label="Chapter titles, one per line" placeholder="One per line, in order" value={names} onInput={(e) => setNames((e.target as HTMLTextAreaElement).value)} />
        <button class="btn btn-quiet btn-sm press" style={{ marginTop: '8px' }} onClick={saveNames}>Save titles</button>
      </details>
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
        {inOrder(plan.milestones, next).map(([id, label]) => {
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
