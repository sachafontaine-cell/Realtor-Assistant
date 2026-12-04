// Home answers three things at a glance: what to do today, where you stand, and when the exam
// lands at your real pace. The start button stays pinned at the bottom, in thumb reach.
import { diffDays, fmtDay, fmtMin, fmtShift, hrs } from '../lib/days'
import { courseworkMin } from '../lib/plan'
import { pct, useStudy } from '../lib/live'
import { activeWeak, dueWeak } from '../lib/mastery'
import { live } from '../lib/session'
import { reviewDue, WeeklyReview } from './progress'
import { nextStep, steps } from '../lib/admin'
import { go, open, overlays } from '../lib/nav'
import { profile } from '../lib/data'
import { COURSES, trackName } from '../lib/model'
import { whySetBy } from '../lib/schedule'
import { Fleur, Icon, Pace } from '../ui'
import { BookRow, ChapterSheet } from './log'
import { chapterCount, chaptersDone, targets, targetText } from '../lib/chapters'

export function Home() {
  const { state, today, proj, plan, v, todayCap, blocks, odds, weak } = useStudy()
  const session = live.use()
  const exam = odds[0].l
  const lastReview = profile.use().lastReview
  overlays.use()
  const need = state.facts['course.hours'].value * 60 * COURSES.length
  const cw = courseworkMin(state)
  const doneToday = v?.doneToday ?? 0
  const target = Math.max(todayCap, doneToday)
  const next = nextStep(steps(state.admin, state.courses, proj.ok ? proj : undefined))
  const studyLeft = blocks.some((b) => b.track !== 'final')
  const examShift = proj.ok && plan?.milestones.exam ? diffDays(plan.milestones.exam, proj.exam) : 0
  const due = dueWeak(weak, today).length
  const courseMin = state.facts['course.hours'].value * 60
  const tgts = targets(blocks, state.courses, state.logs, courseMin)
  const chDone = COURSES.reduce((a, c) => a + chaptersDone(state.logs, state.courses[c.id], courseMin), 0)
  const chAll = COURSES.reduce((a, c) => a + chapterCount(state.courses[c.id]), 0)
  const active = activeWeak(weak).length
  const inSession = session && session.kind === 'daily' && session.step !== 'recap' && session.rec.day === today
  const start = () => { const l = live.get(); if (l && (l.kind !== 'daily' || l.step === 'recap' || l.rec.day !== today)) live.set(null); go('session') }

  return (
    <main class="main">
      <div class="between">
        <div class="brand"><Fleur size={24} /><h1 class="h1">AI-Realtor</h1></div>
        {plan && <span class="chip plain">Day {diffDays(plan.startDay, today) + 1}</span>}
      </div>

      <section class="card today" aria-label="Today">
        <div class="between">
          <span class="label">Today · {fmtDay(today)}</span>
          <span class="muted small num">{doneToday ? `${hrs(doneToday)} of ${hrs(target)} h done` : `about ${hrs(target)} h`}</span>
        </div>
        <div class="bar" aria-hidden="true"><span style={{ width: `${target ? Math.min(100, (doneToday / target) * 100) : 0}%` }} /></div>
        {blocks.length ? blocks.map((b) => {
          const t = b.track !== 'final' && b.track !== 'prep' ? tgts.find((x) => x.course === b.track) : undefined
          return (
            <div class={`block${b.track === 'final' ? ' final' : ''}`}>
              <span class="dot" />
              <span class="grow">{b.track === 'final' ? <b>{trackName(b.course!)} final exam</b> : <><b>{trackName(b.track)}</b>{t && <><br /><span class="small">{targetText(t, state.courses[t.course])}</span><BookRow id={t.course} save={false} /></>}{b.track === 'prep' && <><br /><span class="small">Quiz, math and weak topics</span></>}</>}</span>
              <span class="muted small num">~{fmtMin(b.minutes)}</span>
            </div>
          )
        }) : <p>{doneToday ? 'Done for today. Extra time moves your dates in.' : todayCap ? 'Nothing left to study: you’re ready.' : 'Rest day. Study anyway and your dates move in.'}</p>}
        {due > 0 && <p class="muted small">Starts with {due} weak topic{due === 1 ? '' : 's'} to review.</p>}
      </section>

      <div class="tiles">
        <button class="tile press" onClick={() => go('plan', 'courses')} aria-label={`Coursework ${chDone} of ${chAll} chapters`}>
          <span class="tl">Chapters</span><b class="num">{chDone}<small>/{chAll}</small></b>
          <div class="bar"><span style={{ width: `${Math.min(100, (cw / need) * 100)}%` }} /></div>
        </button>
        <button class="tile press" onClick={() => go('plan')} aria-label="Plan pace">
          <span class="tl">Pace</span>{v ? <Pace days={v.days} /> : <b>–</b>}
          {v && Math.abs(v.minutes) >= 15 && <span class="ts">{fmtMin(v.minutes)} {v.minutes > 0 ? 'ahead' : 'behind'}{v.minutes < 0 && proj.ok && examShift <= 0 ? '; exam date not affected' : ''}</span>}
        </button>
        <button class="tile press" onClick={() => go('progress')} aria-label="State exam odds">
          <span class="tl">Exam odds</span>
          {exam.status === 'ok' ? <><b class="num">{pct(exam.p)}</b><span class="ts">expected {pct(exam.expected)}</span></> : <><b class="num">–</b><span class="ts">{Math.max(0, exam.need - exam.have)} more answers</span></>}
        </button>
        <button class="tile press" onClick={() => go('progress')} aria-label="Weak topics">
          <span class="tl">Weak topics</span><b class="num">{active}</b><span class="ts">{due ? `${due} due today` : active ? 'none due today' : 'none yet'}</span>
        </button>
      </div>

      {proj.ok ? (
        <section class="card hero" aria-label="State exam">
          <div class="between"><span class="label">State exam · projected</span>{plan && <span class={`chip ${examShift > 0 ? 'gold' : 'ok'}`}>{examShift ? `${fmtShift(examShift)} vs plan` : 'As planned'}</span>}</div>
          <div class="big-date">{fmtDay(proj.exam)}</div>
          <p class="muted small">In {diffDays(today, proj.exam)} days · {whySetBy(proj)}</p>
        </section>
      ) : <p class="err" role="alert">{proj.why}</p>}

      {proj.ok && diffDays(today, proj.exam) <= 10 && (
        <button class="banner press" onClick={() => go('cram')}><Icon.plan /><span class="grow"><b>Exam in {diffDays(today, proj.exam)} days: open your cram sheet</b><br /><span class="muted small">Weak topics, numbers, formulas, memory aids.</span></span><Icon.chev /></button>
      )}
      {plan && reviewDue(lastReview, plan.startDay, today) && (
        <button class="banner press" onClick={() => open({ kind: 'review' })}><Icon.chart /><span class="grow"><b>Weekly review is due</b><br /><span class="muted small">Optional · 2 minutes: pace, catch-up, readiness.</span></span><Icon.chev /></button>
      )}
      {next && (
        <button class="banner quiet press" onClick={() => go('plan', 'licensing')} aria-label={`Next step: ${next.step.title}`}>
          <Icon.badge /><span class="grow"><span class="muted small">Next licensing step</span><br /><b>{next.step.title}</b></span><Icon.chev />
        </button>
      )}

      <div class="dock-sticky">
        <button class="btn btn-primary btn-big press" onClick={start}>{inSession ? 'Continue today’s session' : doneToday && !studyLeft ? 'Study more' : doneToday ? 'Continue today’s session' : 'Start today’s session'}</button>
        <button class="link press" style={{ alignSelf: 'center' }} onClick={() => open({ kind: 'log' })}><Icon.check />Mark chapters done</button>
      </div>
      {overlays.get().some((o) => o.kind === 'log') && <ChapterSheet />}
      {overlays.get().some((o) => o.kind === 'review') && <WeeklyReview />}
    </main>
  )
}
