// Home answers three things at a glance: what to do today, how far along you are, and when
// the exam lands at your real pace. One big button starts today's session.
import { diffDays, fmtDay, fmtMin, fmtShift, hrs } from '../lib/days'
import { courseworkMin } from '../lib/plan'
import { pct, useStudy } from '../lib/live'
import { activeWeak } from '../lib/mastery'
import { live } from '../lib/session'
import { reviewDue, WeeklyReview } from './progress'
import { nextStep, steps } from '../lib/admin'
import { go, open, overlays } from '../lib/nav'
import { profile } from '../lib/data'
import { COURSES, trackName } from '../lib/model'
import { whySetBy } from '../lib/schedule'
import { Fleur, Icon, Pace } from '../ui'
import { LogSheet } from './log'

export function Home() {
  const { state, today, proj, plan, v, todayCap, blocks, odds, weak, attempts } = useStudy()
  const session = live.use()
  const exam = odds[0].l
  const lastReview = profile.use().lastReview
  overlays.use()
  const need = state.facts['course.hours'].value * 60 * COURSES.length
  const cw = courseworkMin(state)
  const doneToday = v?.doneToday ?? 0
  const todayTarget = Math.max(todayCap, doneToday)
  const next = nextStep(steps(state.admin, state.courses, proj.ok ? proj : undefined))
  const studyLeft = blocks.some((b) => b.track !== 'final')
  const examShift = proj.ok && plan?.milestones.exam ? diffDays(plan.milestones.exam, proj.exam) : 0

  return (
    <main class="main">
      <div class="between">
        <div class="brand"><Fleur size={24} /><h1 class="h1">Realtor Sidekick</h1></div>
        {plan && <span class="chip plain">Day {diffDays(plan.startDay, today) + 1}</span>}
      </div>

      <section class="card today" aria-label="Today">
        <div class="between">
          <span class="label">Today · {fmtDay(today)}</span>
          {doneToday > 0 && <span class="chip ok"><Icon.check />{fmtMin(doneToday)} done</span>}
        </div>
        {blocks.length ? blocks.map((b) => (
          <div class={`block${b.track === 'final' ? ' final' : ''}`}>
            <span class="dot" />
            <span class="grow">{b.track === 'final' ? `${trackName(b.course!)} final exam` : trackName(b.track)}</span>
            <b class="num">{fmtMin(b.minutes)}</b>
          </div>
        )) : <p>{doneToday ? 'Today’s plan is done. Extra time now moves your dates in.' : todayCap ? 'Nothing left to study: you’re ready.' : 'Rest day. Study anyway and your dates move in.'}</p>}
      </section>

      <section class="card card-pad kpis" aria-label="Where you stand">
        <div class="kpi"><span>Coursework</span><b class="num">{hrs(cw)}/{hrs(need)} h ({Math.round((cw / need) * 100)}%)</b><div class="bar"><span style={{ width: `${Math.min(100, (cw / need) * 100)}%` }} /></div></div>
        <div class="kpi"><span>Today</span><b class="num">{hrs(doneToday)}/{hrs(todayTarget)} h</b></div>
        {v && <div class="kpi"><span>Plan</span><Pace days={v.days} />{Math.abs(v.minutes) >= 15 && <span class="sub">{fmtMin(v.minutes)} {v.minutes > 0 ? 'ahead of' : 'behind'} plan version {plan!.n}</span>}</div>}
        <button class="kpi press" style={{ textAlign: 'left', width: '100%' }} onClick={() => go('progress')}>
          <span>State exam odds</span>
          {exam.status === 'ok' ? <b class="num">{pct(exam.p)} likely</b> : <span class="chip plain">{attempts.length ? `${exam.have}/${exam.need} answers` : 'After your first quiz'}</span>}
          {exam.status === 'ok' && <span class="sub">Expected score {pct(exam.expected)} · confidence {exam.confidence}</span>}
        </button>
        <div class="kpi"><span>Weak topics</span><b class="num">{activeWeak(weak).length} active / {weak.filter((w) => w.status === 'retired').length} cleared</b></div>
        {next && (
          <button class="kpi press" style={{ textAlign: 'left', width: '100%' }} onClick={() => go('licensing')}>
            <span>Next step</span><b>{next.step.title}</b>
            <span class="sub">{next.step.action}</span>
          </button>
        )}
      </section>

      {proj.ok ? (
        <section class="card hero" aria-label="State exam">
          <div class="between"><span class="label">State exam · projected</span>{plan && <span class={`chip ${examShift > 0 ? 'gold' : 'ok'}`}>{examShift ? `${fmtShift(examShift)} vs plan` : 'As planned'}</span>}</div>
          <div class="big-date">{fmtDay(proj.exam)}</div>
          <p class="muted">{diffDays(today, proj.exam)} days · {whySetBy(proj)}</p>
        </section>
      ) : <p class="err" role="alert">{proj.why}</p>}

      <div class="startdock">
        {plan && reviewDue(lastReview, plan.startDay, today) && (
          <button class="banner press" onClick={() => open({ kind: 'review' })}><Icon.chart /><span class="grow"><b>Weekly review is due</b><br /><span class="muted">2 minutes: pace, smallest catch-up, readiness.</span></span><Icon.chev /></button>
        )}
        <button class="btn btn-primary btn-big press" onClick={() => { const l = live.get(); if (l && (l.kind !== 'daily' || l.step === 'recap' || l.rec.day !== today)) live.set(null); go('session') }}>{session && session.kind === 'daily' && session.step !== 'recap' ? 'Continue today’s session' : doneToday && !studyLeft ? 'Study more' : doneToday ? 'Continue today’s session' : 'Start today’s session'}</button>
        <button class="btn btn-quiet press" onClick={() => open({ kind: 'log' })}><Icon.plus />Log time without the timer</button>
      </div>
      {overlays.get().some((o) => o.kind === 'log') && <LogSheet />}
      {overlays.get().some((o) => o.kind === 'review') && <WeeklyReview />}
    </main>
  )
}
