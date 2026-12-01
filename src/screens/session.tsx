// Today's session in five steps: weak-topic review, coursework with a timer that keeps running
// if you close the app, a 15-question quiz, a 5-question math warm-up, and the recap. Mock exams
// and one-topic practice use the same screen with fewer steps.
import { useEffect, useState } from 'preact/hooks'
import { addLog, setTimer, timer, today, attempts as attemptsStore } from '../lib/data'
import { diffDays, fmtDay, fmtMin } from '../lib/days'
import { trackName, type Track } from '../lib/model'
import { pct, study, useLive } from '../lib/live'
import { go } from '../lib/nav'
import { catName, topic } from '../lib/content'
import { activeWeak } from '../lib/mastery'
import { nextStep as nextLicensing, steps as licensingSteps } from '../lib/admin'
import { courseworkMin } from '../lib/plan'
import { goStep, live, nextStep, patchRec, startDaily, type Step } from '../lib/session'
import { Icon, Pace, Seg, Spinner, Stepper } from '../ui'
import { TRACKS, suggestTrack } from './log'
import { QuizRunner } from './quiz'

const elapsed = (t: { startedAt?: number; accMs: number }, now = Date.now()) => t.accMs + (t.startedAt ? now - t.startedAt : 0)
const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
// A timer left running overnight is capped: you confirm the minutes before they're logged.
const CAP_MIN = 8 * 60
/** "a, b, c and 4 more". */
const few = (xs: string[], n = 5) => (xs.length > n ? `${xs.slice(0, n).join(', ')} and ${xs.length - n} more` : xs.join(', '))
const STEP_NAME: Record<Step, string> = { review: 'Review', study: 'Study', quiz: 'Quiz', math: 'Math', recap: 'Done' }

export function SessionScreen() {
  const l = live.use()
  const { blocks } = useLive()
  useEffect(() => { if (!live.get()) startDaily(suggestTrack(blocks)) }, [])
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
      {l.step === 'study' && <StudyStep />}
      {l.step === 'quiz' && (
        <QuizRunner key={`quiz-${l.quiz.length}`} title={l.kind === 'mock' ? 'Mock exam' : l.kind === 'practice' ? `Practice: ${topic(l.topic ?? '')?.name ?? ''}` : 'Quiz'} questions={l.quiz}
          mode={l.kind === 'mock' ? 'mock' : l.kind === 'practice' ? 'practice' : 'quiz'} timed={l.kind === 'mock'} endsAt={l.endsAt} session={l.id}
          onDone={(r) => { patchRec({ quiz: { n: r.n, correct: r.correct }, ...(l.kind !== 'daily' ? { end: Date.now() } : {}) }); nextStep() }} />
      )}
      {l.step === 'math' && (
        <QuizRunner key="math" title="Math warm-up" questions={l.math} mode="math" session={l.id}
          onDone={(r) => { patchRec({ math: { n: r.n, correct: r.correct }, end: Date.now() }); nextStep() }} />
      )}
      {l.step === 'recap' && <Recap />}
      {l.step !== 'recap' && l.kind === 'daily' && (
        <button class="link press" style={{ alignSelf: 'center' }} onClick={() => nextStep()}>Skip this step</button>
      )}
    </div>
  )
}

function StudyStep() {
  const { blocks, v } = useLive()
  const t = timer.use()
  const day = today.use()
  const [, tick] = useState(0)
  const [confirm, setConfirm] = useState<number | null>(null)
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i) }, [])
  const track: Track = t?.track ?? live.get()?.track ?? suggestTrack(blocks)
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
    if (t?.startedAt) setTimer({ track, accMs: elapsed(t) })
    setConfirm(Math.min(CAP_MIN, Math.max(1, Math.round(ms / 60000))))
  }
  const log = () => {
    if (confirm == null) return
    addLog(day, confirm, track, 'timer')
    setTimer(null)
    patchRec({ studyMin: (live.get()?.rec.studyMin ?? 0) + confirm })
    setConfirm(null)
    goStep('quiz')
  }
  return (
    <>
      <section class="card today" aria-label="Today's plan">
        <span class="label">Planned for the rest of today</span>
        {blocks.length ? blocks.map((b) => (
          <div class={`block${b.track === 'final' ? ' final' : ''}`}><span class="dot" /><span class="grow">{b.track === 'final' ? `${trackName(b.course!)} final exam` : trackName(b.track)}</span><b class="num">{fmtMin(b.minutes)}</b></div>
        )) : <p class="muted">Nothing planned now. Extra time moves your dates in.</p>}
        {v && v.doneToday > 0 && <p class="muted small">Already logged today: {fmtMin(v.doneToday)}.</p>}
        <p class="muted small">Study in Easy2Pass with the timer running, then Finish to log it and go to the quiz.</p>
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
        <div class="stack">
          <button class="btn btn-primary btn-big press" onClick={startStop}>{running ? <><Icon.pause />Pause</> : <><Icon.play />{ms ? 'Resume' : 'Start the timer'}</>}</button>
          <div class="row">
            <button class="btn btn-quiet grow press" disabled={ms < 30000} onClick={finish}><Icon.check />Finish and log</button>
            {ms > 0 && !running && <button class="btn btn-danger btn-sm press" onClick={() => { if (window.confirm('Discard this timer?')) setTimer(null) }}>Discard</button>}
          </div>
        </div>
      )}
    </>
  )
}

function Recap() {
  const l = live.use()!
  const { state, today: day, proj, plan, v } = useLive()
  const list = attemptsStore.use()
  const s = study(list, day, state.facts, state.courses)
  const mine = list.filter((a) => a.session === l.id)
  const nowWeak = activeWeak(s.weak).map((w) => w.topic)
  const fresh = nowWeak.filter((t) => !l.weakBefore.includes(t))
  const cleared = l.weakBefore.filter((t) => !nowWeak.includes(t))
  useEffect(() => { patchRec({ newWeak: fresh, cleared }) }, [])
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
        {l.kind === 'daily' && <div class="stat"><b class="num">{fmtMin(r.studyMin)}</b><span>Studied</span></div>}
        {r.review && <div class="stat"><b class="num">{r.review.correct}/{r.review.n}</b><span>Review</span></div>}
        {r.quiz && <div class="stat"><b class="num">{r.quiz.correct}/{r.quiz.n}</b><span>{l.kind === 'mock' ? `Score ${pct(r.quiz.correct / Math.max(1, r.quiz.n))}` : 'Quiz'}</span></div>}
        {r.math && <div class="stat"><b class="num">{r.math.correct}/{r.math.n}</b><span>Math</span></div>}
      </div>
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
