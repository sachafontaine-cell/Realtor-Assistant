// First start: five quick answers, a preview of the dates, then the plan is locked as version 1.
import { useState } from 'preact/hooks'
import { addLog, courses, savePlan, setAdmin, setCourse, setProfile, setSettings, settings, state, today } from '../lib/data'
import { addDays, diffDays, fmtDay, hrs } from '../lib/days'
import { whySetBy } from '../lib/schedule'
import { COURSES, type CourseId } from '../lib/model'
import { makePlan, projectState } from '../lib/plan'
import { chapterCount, minutesThrough } from '../lib/chapters'
import { go } from '../lib/nav'
import { uid } from '../lib/store'
import { Fleur, Seg, Stepper, Switch } from '../ui'

export function Start() {
  const t = today.use()
  const s = settings.use()
  const [enrolled, setEnrolled] = useState<'yes' | 'no'>('no')
  const [enrolledOn, setEnrolledOn] = useState(t)
  const [done, setDone] = useState<Record<CourseId, number>>({ principles: 0, practice: 0, legal: 0 })
  const [weekday, setWeekday] = useState(s.week[1] / 60)
  const [weekend, setWeekend] = useState(s.week[0] / 60)
  const [prep, setPrep] = useState(s.prepHours)
  const [liveScan, setLiveScan] = useState(false)

  const courseMin = state().facts['course.hours'].value * 60
  const week = [weekend, weekday, weekday, weekday, weekday, weekday, weekend].map((h) => Math.round(h * 60))
  const enrollDay = enrolled === 'yes' ? enrolledOn : t
  // Preview with the answers so far (nothing is saved until "Lock my plan").
  const draft = { ...state(), startDay: t, settings: { ...s, week, prepHours: prep }, courses: Object.fromEntries(COURSES.map((c) => [c.id, { ...courses.get()[c.id], enrolledOn: enrollDay }])) as ReturnType<typeof state>['courses'],
    logs: enrolled === 'yes' ? COURSES.filter((c) => done[c.id] > 0).map((c) => ({ id: c.id, day: addDays(t, -1), at: 0, minutes: minutesThrough(courses.get()[c.id], done[c.id], courseMin), track: c.id, how: 'before' as const })) : [] }
  const p = projectState(draft, t)

  const lock = () => {
    if (!p.ok) return
    setSettings({ week, prepHours: prep })
    for (const c of COURSES) setCourse(c.id, { enrolledOn: enrolled === 'yes' ? enrolledOn : undefined })
    if (enrolled === 'yes') for (const c of COURSES) if (done[c.id] > 0) addLog(addDays(t, -1), minutesThrough(courses.get()[c.id], done[c.id], courseMin), c.id, 'before')
    if (liveScan) setAdmin('livescan', { status: 'done', on: t })
    setProfile({ startDay: t })
    const now = projectState(state(), t)
    if (!now.ok) return
    savePlan(makePlan(state(), now, t, 1, 'First plan', uid(), Date.now()))
    setProfile({ onboarded: true })
    go('home', undefined, true)
  }

  return (
    <main class="main">
      <div class="brand"><Fleur size={26} /><h1 class="h1">AI-Realtor</h1></div>
      <p class="muted">California salesperson license: 3 courses, the state exam, then Premier Realty. A few answers and your plan is ready.</p>

      <section class="section" aria-label="Enrollment">
        <span class="label">1 · Easy2Pass enrollment</span>
        <div class="card card-pad stack">
          <Seg label="Enrolled" value={enrolled} onChange={setEnrolled} options={[['no', 'Not yet'], ['yes', 'Enrolled']]} />
          {enrolled === 'yes' ? (
            <label class="stack"><span class="muted">Enrollment date (starts each course’s minimum-days clock)</span>
              <input class="field" type="date" value={enrolledOn} max={t} aria-label="Enrollment date" onInput={(e) => setEnrolledOn((e.target as HTMLInputElement).value || t)} />
            </label>
          ) : <p class="muted">The plan assumes you enroll in all three courses today. Mark it done in Licensing when you do.</p>}
        </div>
      </section>

      {enrolled === 'yes' && (
        <section class="section" aria-label="Hours done">
          <span class="label">2 · Chapters already done</span>
          <div class="setgroup">
            {COURSES.map((c) => (
              <div class="setrow"><span class="grow"><b>{c.short}</b></span>
                <Stepper label={`${c.short} chapters done`} value={done[c.id]} max={chapterCount(courses.get()[c.id])} onChange={(v) => setDone({ ...done, [c.id]: v })} />
              </div>
            ))}
          </div>
        </section>
      )}

      <section class="section" aria-label="Study time">
        <span class="label">{enrolled === 'yes' ? '3' : '2'} · Study time</span>
        <div class="setgroup">
          <div class="setrow"><span class="grow"><b>Weekdays</b><br /><span class="muted">Monday to Friday</span></span><Stepper label="weekday hours" value={weekday} max={10} step={0.5} fmt={(v) => `${v} h`} onChange={setWeekday} /></div>
          <div class="setrow"><span class="grow"><b>Weekends</b><br /><span class="muted">Saturday and Sunday</span></span><Stepper label="weekend hours" value={weekend} max={10} step={0.5} fmt={(v) => `${v} h`} onChange={setWeekend} /></div>
          <div class="setrow"><span class="grow"><b>Exam prep</b><br /><span class="muted">Practice exams and review after the course reading</span></span><Stepper label="exam prep hours" value={prep} max={120} step={2} fmt={(v) => `${v} h`} onChange={setPrep} /></div>
        </div>
        <p class="setnote">{hrs(week.reduce((a, b) => a + b, 0))} hours a week. Change any of this later in Settings; it shows how your dates move.</p>
      </section>

      <section class="section" aria-label="Live Scan">
        <span class="label">{enrolled === 'yes' ? '4' : '3'} · Fingerprints</span>
        <div class="setgroup">
          <div class="setrow"><span class="grow"><b>Live Scan already done</b><br /><span class="muted">Form RE 237, needed for the application</span></span><Switch on={liveScan} label="Live Scan already done" onChange={setLiveScan} /></div>
        </div>
      </section>

      <section class="card hero" aria-label="Your dates">
        <span class="label">Your plan</span>
        {p.ok ? (
          <>
            <div class="big-date">{fmtDay(p.exam)}</div>
            <p class="muted">State exam, {diffDays(t, p.exam)} days from today.</p>
            <div class="compare">
              <span>Coursework done</span><span /><b class="num">{fmtDay(p.coursesDone)}</b>
              <span>Application sent</span><span /><b class="num">{fmtDay(p.apply)}</b>
              <span>Ready to test</span><span /><b class="num">{fmtDay(p.studyReady)}</b>
              <span>Licensed</span><span /><b class="num">{fmtDay(p.license)}</b>
            </div>
            <p class="muted small">The exam date is {whySetBy(p)}</p>
          </>
        ) : <p role="alert">{p.why}</p>}
      </section>

      <div class="startdock">
        <button class="btn btn-primary btn-big press" disabled={!p.ok} onClick={lock}>Lock my plan</button>
        <p class="muted tcenter">Version 1. Your log moves the projected dates; the plan itself changes only when you approve.</p>
      </div>
    </main>
  )
}
