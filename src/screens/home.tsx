// Today: one job — what to do next. The next chapter to read (and today's goal), the quiz on the
// chapter you just finished, a course final when it's open, your state exam readiness and date.
import { useState } from 'preact/hooks'
import { diffDays, fmtDay, fmtShort } from '../lib/days'
import { useStudy } from '../lib/live'
import { dueWeak } from '../lib/mastery'
import { live } from '../lib/session'
import { nextStep, steps } from '../lib/admin'
import { go, open, overlays } from '../lib/nav'
import { profile, sessions, setChaptersDone } from '../lib/data'
import { COURSES } from '../lib/model'
import { Fleur, Icon, Spinner } from '../ui'
import { ListenButton } from './log'
import { bookSpot, chapterTitles, chaptersDone, targets } from '../lib/chapters'
import { chapterScores, chapterTopics, current, status } from '../lib/progress'
import { CourseSheet, quizChapter, Readiness, reviewDue, StatusChip, WeeklyReview } from './path'
import { openReader } from './reader'

export function Home() {
  const s = useStudy()
  const { state, today, proj, plan, blocks, weak } = s
  const session = live.use()
  const lastReview = profile.use().lastReview
  const scores = chapterScores(sessions.use())
  overlays.use()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const courseMin = state.facts['course.hours'].value * 60
  const cur = current(state)
  const c = cur ? state.courses[cur.course] : undefined
  const name = cur ? COURSES.find((x) => x.id === cur.course)!.short : ''
  const titles = c ? chapterTitles(c) : undefined
  const spot = c && cur ? bookSpot(c, cur.done) : undefined
  const st = status(state, plan, today)
  // Today's goal: the chapter to reach by tonight in the course you're on.
  const t = cur ? targets(blocks, state.courses, state.logs, courseMin).find((x) => x.course === cur.course) : undefined
  const reach = t ? Math.floor(t.to + 1e-6) : 0
  const goal = !cur ? '' : t ? (reach > t.done ? `Today’s goal: ${reach - t.done > 1 ? `ch ${t.done + 1}–${reach}` : `ch ${reach}`}` : `Today’s goal: part of ch ${t.done + 1}`) : blocks.some((b) => b.track !== 'final') ? 'Today’s goal: done ✓' : 'No reading planned today: reading ahead brings your exam date in.'
  // The quiz on the latest chapter you finished (until you've taken it).
  const last = (() => {
    for (const x of [...COURSES].reverse()) {
      const r = state.courses[x.id]
      const d = chaptersDone(state.logs, r, courseMin)
      if (d > 0 && r.final !== 'passed') return { course: x.id, ch: d, title: chapterTitles(r)?.[d - 1] }
    }
    return undefined
  })()
  const quizDue = last && !scores[`${last.course}.${last.ch}`] && chapterTopics(last.course, last.ch).length > 0
  const quiz = async () => { if (!last) return; setBusy(true); setNote(''); const ok = await quizChapter(last.course, last.ch); setBusy(false); if (!ok) setNote('No questions for this chapter yet. Add an AI key in Settings and they’ll be written for you.') }
  // A course final that's open (or planned for today) and not yet passed.
  const finalDue = proj.ok ? COURSES.find((x) => state.courses[x.id].final !== 'passed' && proj.eligible[x.id] <= today && (proj.finals[x.id] ?? '9') <= today) : undefined
  const next = nextStep(steps(state.admin, state.courses, proj.ok ? proj : undefined))
  const due = dueWeak(weak, today).length
  const inQuiz = session && session.kind === 'daily' && session.step !== 'recap' && session.rec.day === today
  const daily = () => { const l = live.get(); if (l && (l.kind !== 'daily' || l.step === 'recap' || l.rec.day !== today)) live.set(null); go('session') }

  return (
    <main class="main">
      <div class="between">
        <div class="brand"><Fleur size={24} /><h1 class="h1">Today</h1></div>
        <span class="muted small">{fmtDay(today)}{plan ? ` · day ${diffDays(plan.startDay, today) + 1}` : ''}</span>
      </div>

      {cur && c ? (
        <section class="card today" aria-label="Next up">
          <div class="between"><span class="label">Next up · {name} · ch {cur.done + 1} of {cur.n}</span>{st && <StatusChip ahead={st.ahead} text={st.text} />}</div>
          <b class="next-title">{titles?.[cur.done] ?? `Chapter ${cur.done + 1}`}</b>
          <span class="muted small">{goal}</span>
          <div class="row">
            {spot && <button class="btn btn-primary grow press" aria-label={`Read the ${name} textbook from page ${spot.page}`} onClick={() => openReader(cur.course, spot.ch)}><Icon.book />{spot.why === 'your bookmark' ? 'Continue' : 'Read'} · p. {spot.page}</button>}
            {cur.course === 'principles' && <ListenButton ch={cur.done + 1} big />}
          </div>
          <button class="link small press" style={{ alignSelf: 'flex-start' }} aria-label={`Mark ${name} chapter ${cur.done + 1} done`} onClick={() => setChaptersDone(cur.course, cur.done + 1)}><Icon.check />Finished ch {cur.done + 1}</button>
        </section>
      ) : (
        <section class="card today" aria-label="Next up"><span class="label">Coursework</span><b>All chapters done.</b><span class="muted small">Now: the daily quiz and mock exams until readiness reaches {state.settings.readyTarget}%.</span></section>
      )}

      {quizDue && last && (
        <button class="banner press" disabled={busy} onClick={quiz} aria-label={`Quiz me on chapter ${last.ch}`}>
          {busy ? <Spinner /> : <Icon.check />}<span class="grow"><b>Quiz me on ch {last.ch}</b><br /><span class="muted small">{last.title ? `${last.title} · ` : ''}8 questions · ~5 min</span></span><Icon.chev />
        </button>
      )}
      {note && <p class="muted small" role="status">{note}</p>}

      {finalDue && (
        <button class="banner press" onClick={() => open({ kind: 'course', arg: finalDue.id })}><span style={{ fontSize: 20 }}>🏁</span><span class="grow"><b>{finalDue.short} final is open</b><br /><span class="muted small">Take it on Easy2Pass (open book, 60% to pass), then record it here.</span></span><Icon.chev /></button>
      )}

      <section class="card card-pad stack" aria-label="State exam">
        <button class="press" style={{ textAlign: 'left' }} onClick={() => go('path')} aria-label="State exam readiness"><Readiness compact /></button>
        {proj.ok && <span class="small">State exam: <b>{fmtShort(proj.exam)}</b> <span class="muted">· in {diffDays(today, proj.exam)} days{state.admin.booked?.status === 'done' ? ' · booked' : ''}</span></span>}
      </section>

      <button class="btn btn-secondary press" onClick={daily}>{inQuiz ? 'Continue the daily quiz' : 'Daily quiz'}<span class="muted small" style={{ fontWeight: 500 }}>&nbsp;· {due ? `${due} weak topic${due === 1 ? '' : 's'} + mixed` : 'mixed questions'} · ~15 min</span></button>

      {proj.ok && diffDays(today, proj.exam) <= 10 && (
        <button class="banner press" onClick={() => go('cram')}><Icon.plan /><span class="grow"><b>Exam in {diffDays(today, proj.exam)} days: open your cram sheet</b><br /><span class="muted small">Weak topics, numbers, formulas, memory aids.</span></span><Icon.chev /></button>
      )}
      {plan && reviewDue(lastReview, plan.startDay, today) && (
        <button class="banner quiet press" onClick={() => open({ kind: 'review' })}><Icon.chart /><span class="grow"><b>Weekly review</b><br /><span class="muted small">Optional · 2 minutes</span></span><Icon.chev /></button>
      )}
      {next?.ready && next.step.id !== 'courses' && next.step.id !== 'certs' && (
        <button class="banner quiet press" onClick={() => go('path')} aria-label={`Next step: ${next.step.title}`}>
          <Icon.badge /><span class="grow"><span class="muted small">Licensing step, now</span><br /><b>{next.step.title}</b></span><Icon.chev />
        </button>
      )}
      {overlays.get().some((o) => o.kind === 'review') && <WeeklyReview />}
      {overlays.get().filter((o) => o.kind === 'course').map((o) => <CourseSheet id={o.arg as typeof COURSES[number]['id']} />)}
    </main>
  )
}
