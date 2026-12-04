// Today's session in five steps: weak-topic review, today's reading (which chapter to reach),
// a 15-question quiz, a 5-question math warm-up, and the recap. Mock exams
// and one-topic practice use the same screen with fewer steps.
import { useEffect, useState } from 'preact/hooks'
import { addLog, attempts as attemptsStore, today as todayStore } from '../lib/data'
import { diffDays, fmtDay, fmtMin } from '../lib/days'
import { COURSES } from '../lib/model'
import { pct, study, useLive } from '../lib/live'
import { go } from '../lib/nav'
import { catName, topic } from '../lib/content'
import { activeWeak } from '../lib/mastery'
import { nextStep as nextLicensing, steps as licensingSteps } from '../lib/admin'
import { courseworkMin } from '../lib/plan'
import { goStep, live, nextStep, patchRec, startDaily, type Step } from '../lib/session'
import { Icon, Pace, Spinner } from '../ui'
import { ReadCard, suggestTrack } from './log'
import { chaptersDone, targets, targetText } from '../lib/chapters'
import { QuizRunner } from './quiz'

/** "a, b, c and 4 more". */
const few = (xs: string[], n = 5) => (xs.length > n ? `${xs.slice(0, n).join(', ')} and ${xs.length - n} more` : xs.join(', '))
const STEP_NAME: Record<Step, string> = { review: 'Review', study: 'Read', quiz: 'Quiz', math: 'Math', recap: 'Done' }

export function SessionScreen() {
  const l = live.use()
  const { blocks } = useLive()
  // A saved session picks up where it stopped; yesterday's starts fresh.
  useEffect(() => { const s = live.get(); if (!s || (s.kind === 'daily' && s.rec.day !== todayStore.get())) startDaily(suggestTrack(blocks)) }, [])
  if (!l) return null
  const close = () => { if (l.step === 'recap') live.set(null); go('home', undefined, true) }
  return (
    <div class="main">
      <div class="between">
        <button class="iconbtn ring press" aria-label="Close" onClick={close}><Icon.x /></button>
        <nav class="steps-bar" aria-label="Session steps">
          {l.steps.map((s) => <span class={s === l.step ? 'on' : l.steps.indexOf(s) < l.steps.indexOf(l.step) ? 'past' : ''}>{l.kind === 'mock' && s === 'quiz' ? 'Mock exam' : l.kind === 'practice' && s === 'quiz' ? 'Practice' : STEP_NAME[s]}</span>)}
        </nav>
        <span style={{ width: 44 }} />
      </div>
      {l.gen && <p class={`gen small${l.gen.busy ? ' busy' : ''}`} role="status">{l.gen.busy && <Spinner />}{l.gen.note}</p>}

      {l.step === 'review' && (
        <QuizRunner key="review" title="Weak-topic review" questions={l.review} mode="review" session={l.id}
          onDone={(r) => { patchRec({ review: { n: r.n, correct: r.correct } }); nextStep() }} />
      )}
      {l.step === 'study' && <ReadStep />}
      {l.step === 'quiz' && (
        <QuizRunner key={`quiz-${l.quiz.length}`} title={l.kind === 'mock' ? 'Mock exam' : l.kind === 'practice' ? l.title ?? `Practice: ${topic(l.topic ?? '')?.name ?? ''}` : 'Quiz'} questions={l.quiz}
          mode={l.kind === 'mock' ? 'mock' : l.kind === 'practice' ? 'practice' : 'quiz'} timed={l.kind === 'mock'} endsAt={l.endsAt} session={l.id}
          onDone={(r) => { patchRec({ quiz: { n: r.n, correct: r.correct }, ...(l.kind !== 'daily' ? { end: Date.now() } : {}) }); nextStep() }} />
      )}
      {l.step === 'math' && (
        <QuizRunner key="math" title="Math warm-up" questions={l.math} mode="math" session={l.id}
          onDone={(r) => { patchRec({ math: { n: r.n, correct: r.correct }, end: Date.now() }); nextStep() }} />
      )}
      {l.step === 'recap' && <Recap />}
      {l.step !== 'recap' && l.kind === 'daily' && (
        <button class="link press skip" onClick={() => nextStep()}>Skip {l.step === 'study' ? 'reading' : 'this step'}</button>
      )}
    </div>
  )
}

/** Today's reading: where to get to in each course, and a tick for each chapter finished. */
function ReadStep() {
  const { blocks, state } = useLive()
  const courseMin = state.facts['course.hours'].value * 60
  const ts = targets(blocks, state.courses, state.logs, courseMin)
  const prep = blocks.some((b) => b.track === 'prep')
  return (
    <>
      <span class="label">Today’s reading</span>
      {!ts.length && <p class="muted">{prep ? 'Exam-prep day: the quiz and the math warm-up are today’s study.' : 'No reading planned today. Reading ahead moves your dates in.'}</p>}
      {ts.length ? ts.map((t) => <ReadCard id={t.course} target={targetText(t, state.courses[t.course])} />) : !prep && COURSES.map((c) => <ReadCard id={c.id} />)}
      <p class="muted small">Read opens the book in the app where you left off. Finish each chapter there, then take the quiz.</p>
      <button class="btn btn-primary btn-big press" onClick={() => goStep('quiz')}>Go to the quiz</button>
    </>
  )
}

function Recap() {
  const l = live.use()!
  const { state, today: day, proj, plan, v, blocks } = useLive()
  const courseMinutes = state.facts['course.hours'].value * 60
  const list = attemptsStore.use()
  const s = study(list, day, state.facts, state.courses)
  const mine = list.filter((a) => a.session === l.id)
  const nowWeak = activeWeak(s.weak).map((w) => w.topic)
  const fresh = nowWeak.filter((t) => !l.weakBefore.includes(t))
  const cleared = l.weakBefore.filter((t) => !nowWeak.includes(t))
  const before = state.logs.filter((x) => x.at < l.at)
  const chaptersToday = COURSES.reduce((a, c) => a + chaptersDone(state.logs, state.courses[c.id], courseMinutes) - chaptersDone(before, state.courses[c.id], courseMinutes), 0)
  useEffect(() => {
    patchRec({ newWeak: fresh, cleared })
    // In the exam-prep phase there's no reading to tick: a finished daily session counts as today's prep.
    if (l.kind === 'daily' && !l.rec.prepLogged && courseworkMin(state) >= courseMinutes * 3) {
      const planned = blocks.filter((b) => b.track === 'prep').reduce((a, b) => a + b.minutes, 0)
      addLog(day, planned || 60, 'prep', 'manual')
      patchRec({ prepLogged: true })
    }
  }, [])
  const exam = s.odds[0]
  const need = state.facts['course.hours'].value * 60 * 3
  const next = nextLicensing(licensingSteps(state.admin, state.courses, proj.ok ? proj : undefined))
  const topics = [...new Set(mine.map((a) => a.topic))]
  const r = l.rec
  const shift = proj.ok && plan?.milestones.exam ? diffDays(plan.milestones.exam, proj.exam) : 0
  const action = fresh.length ? `Tomorrow’s review starts with ${topic(fresh[0])?.name ?? fresh[0]}.` : next ? `Next step: ${next.step.title}.` : 'Keep the streak: same time tomorrow.'
  return (
    <section class="recap stack" aria-label="Recap">
      <h2 class="h2">{l.kind === 'mock' ? 'Mock exam done' : 'Session done'}</h2>
      <div class="stats">
        {l.kind === 'daily' && chaptersToday > 0 && <div class="stat"><b class="num">{chaptersToday}</b><span>Chapter{chaptersToday === 1 ? '' : 's'}</span></div>}
        {r.review && <div class="stat"><b class="num">{r.review.correct}/{r.review.n}</b><span>Review</span></div>}
        {r.quiz && <div class="stat"><b class="num">{r.quiz.correct}/{r.quiz.n}</b><span>{l.kind === 'mock' ? `Score ${pct(r.quiz.correct / Math.max(1, r.quiz.n))}` : 'Quiz'}</span></div>}
        {r.math && <div class="stat"><b class="num">{r.math.correct}/{r.math.n}</b><span>Math</span></div>}
      </div>
      {r.quiz && l.kind !== 'practice' && (() => { const sc = r.quiz.correct / Math.max(1, r.quiz.n), tgt = state.settings.readyTarget / 100; return <p class={`small ${sc >= tgt ? 'okline' : 'muted'}`}>{pct(sc)} today · target {pct(tgt)} on the state exam (70% passes). {sc >= tgt ? 'On target.' : l.kind === 'mock' ? 'Below target: keep going; the weak topics get extra review.' : 'Early quizzes cover new material; the target counts on mock exams.'}</p> })()}
      <div class="card card-pad kpis">
        <div class="kpi"><span>Coursework</span><b class="num">{Math.round((courseworkMin(state) / 60) * 10) / 10}/{need / 60} h</b></div>
        <div class="kpi"><span>State exam</span><b>{exam.l.status === 'ok' ? `${pct(exam.l.p)} likely` : `${exam.l.have}/${exam.l.need} answers`}</b>{exam.l.status === 'ok' && <span class="sub">Expected score {pct(exam.l.expected)} · confidence {exam.l.confidence}</span>}</div>
        {v && <div class="kpi"><span>Plan</span><Pace days={v.days} /></div>}
        {proj.ok && <div class="kpi"><span>Exam date</span><b>{fmtDay(proj.exam)}</b><span class="sub">{shift ? `${shift > 0 ? '+' : ''}${shift} days vs plan` : 'As planned'}</span></div>}
        {next && <div class="kpi"><span>Next milestone</span><b>{next.step.title}</b></div>}
      </div>
      {topics.length > 0 && <p class="muted small">Covered: {few(topics.map((t) => topic(t)?.name ?? t))}.</p>}
      {(fresh.length > 0 || cleared.length > 0) && (
        <div class="card card-pad stack">
          {fresh.length > 0 && <p><b>New weak topics ({fresh.length}):</b> {few(fresh.map((t) => `${topic(t)?.name ?? t} (${catName(topic(t)!.cat)})`), 4)}. All in Progress.</p>}
          {cleared.length > 0 && <p><b>Cleared ({cleared.length}):</b> {few(cleared.map((t) => topic(t)?.name ?? t), 4)}.</p>}
        </div>
      )}
      <div class="preview"><span class="label">Next action</span><b>{action}</b></div>
      <button class="btn btn-primary press" onClick={() => { live.set(null); go('home', undefined, true) }}>Done</button>
    </section>
  )
}
