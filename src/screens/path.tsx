// Path: everything from enrollment to the state exam, in the order you'll do it. Readiness on top;
// then each course's chapters (with each chapter quiz's score) and its final, the licensing steps
// and the state exam; then mock exams, the exam categories and weak topics.
import { useState } from 'preact/hooks'
import { plans, profile, savePlan, sessions, setChaptersDone, setCourse, setProfile, state as getState, today as todayStore } from '../lib/data'
import { addDays, fmtDay, fmtShort, type Day } from '../lib/days'
import { catName, topic } from '../lib/content'
import { activeWeak, readinessGate } from '../lib/mastery'
import { pct, study, useStudy } from '../lib/live'
import { close, go, isOpen, open, overlays } from '../lib/nav'
import { startChapterQuiz, startMock } from '../lib/session'
import { makePlan, projectState } from '../lib/plan'
import { steps, type StepState } from '../lib/admin'
import { chapterCount, chapterTitles, chaptersDone } from '../lib/chapters'
import { chapterScores, chapterTopics, status, type Score } from '../lib/progress'
import { OUTLINES } from '../lib/outlines'
import { COURSES, type AdminId, type CourseId, type FactKey } from '../lib/model'
import { uid } from '../lib/store'
import { Icon, Seg, Sheet, Stepper, Switch } from '../ui'
import { TopicSheet } from './topic'
import { FactSheet, Rules, StepSheet } from './licensing'
import { openReader } from './reader'

const scoreText = (s: Score) => `${s.correct}/${s.n}`
const scoreClass = (s: Score, target: number) => (s.correct / s.n >= target ? 'ok' : s.correct / s.n >= 0.6 ? 'gold' : 'red')

/** Starts a chapter's quiz; false when there are no questions for it yet. */
export async function quizChapter(course: CourseId, ch: number): Promise<boolean> {
  const t = chapterTopics(course, ch)
  if (!t.length) return false
  const ok = await startChapterQuiz(`Chapter ${ch} quiz`, t, 8, `${course}.${ch}`)
  if (ok) go('session')
  return ok
}

/** A new locked plan from today's pace (when you're far behind or ahead). */
export function resetPlan() {
  const st = getState(), day = todayStore.get()
  const p = plans.get().find((x) => x.status === 'active')
  const proj = projectState(st, day)
  if (!p || !proj.ok) return
  savePlan(makePlan(st, proj, day, p.n + 1, 'Reset to today’s pace', uid(), Date.now()))
}

/** State exam readiness: your expected score against the booking target. */
export function Readiness({ compact }: { compact?: boolean }) {
  const s = useStudy()
  const exam = s.odds[0].l
  const target = s.state.settings.readyTarget
  const ok = exam.status === 'ok'
  const val = ok ? Math.round(exam.expected * 100) : 0
  return (
    <div class="ready stack" aria-label="State exam readiness">
      <div class="between"><span class="label">State exam readiness</span><b class="num big-pct" style={{ color: ok ? (val >= target ? 'var(--success)' : 'var(--text)') : 'var(--muted)' }}>{ok ? `${val}%` : '–'}</b></div>
      <div class="bar readybar" aria-hidden="true"><span style={{ width: `${Math.min(100, val)}%`, background: val >= target ? 'var(--success)' : undefined }} /><i style={{ left: `${target}%` }} /></div>
      <span class="muted small">{ok ? (val >= target ? `At the ${target}% target: you can book the exam.` : `Target ${target}% (70% passes). ${target - val} points to go.`) : `Shows after ${Math.max(0, exam.need - exam.have)} more quiz answers.`}{!compact && ok ? ` · from ${s.attempts.length} answers` : ''}</span>
    </div>
  )
}

export function Path() {
  const s = useStudy()
  overlays.use()
  const ss = sessions.use()
  const scores = chapterScores(ss)
  const [gateOpen, setGateOpen] = useState(false)
  const exam = s.odds[0]
  const gate = readinessGate({ cats: s.cats, exam: exam.l, weak: s.weak, mocks: s.mocks, target: s.state.settings.readyTarget, passPct: exam.passPct })
  const met = gate.filter((g) => g.ok).length
  const st = status(s.state, s.plan, s.today)
  const lastMock = [...s.mocks].sort((a, b) => b.at - a.at)[0]
  const list = steps(s.state.admin, s.state.courses, s.proj.ok ? s.proj : undefined)
  const step = (id: AdminId) => list.find((x) => x.step.id === id)
  const stepArg = isOpen('step')?.arg as AdminId | undefined
  const factArg = isOpen('fact')?.arg as FactKey | undefined
  const examStep = step('exam')
  return (
    <main class="main">
      <h1 class="h1">Path</h1>

      <section class="card card-pad stack" aria-label="Readiness">
        <Readiness />
        <button class={`setstatus press ${met === gate.length ? 'ok' : 'todo'}`} style={{ textAlign: 'left', width: '100%' }} aria-expanded={gateOpen} onClick={() => setGateOpen(!gateOpen)}>
          <b>{met === gate.length ? <><Icon.check />Ready to book the state exam</> : `Ready to book: ${met} of ${gate.length} checks`}</b>
          {gateOpen ? gate.map((g) => <span>{g.ok ? '✓' : '○'} {g.label}: {g.detail}</span>) : <span>Tap for the checklist</span>}
        </button>
        <div class="row">
          <button class="btn btn-secondary grow press" onClick={() => { startMock(); go('session') }}><Icon.clock />Mock exam</button>
          <button class="btn btn-secondary grow press" onClick={() => go('cram')}><Icon.plan />Cram sheet</button>
        </div>
        <p class="setnote" style={{ margin: 0 }}>Mock exam: {s.state.settings.mockSize} questions, timed like the real one.{lastMock ? ` Last: ${pct(lastMock.score)} on ${fmtShort(new Date(lastMock.at).toISOString().slice(0, 10))}.` : ''}</p>
      </section>

      <section class="section" aria-label="Your path">
        <div class="between"><span class="label">Your path</span>{st && <StatusChip ahead={st.ahead} text={st.text} />}</div>
        {st && st.ahead <= -3 && <p class="muted small">Behind for good reason? <button class="link small press" onClick={resetPlan}>Reset the plan to today’s pace</button></p>}
        <div class="path">
          <StepRow s={step('enroll')} />
          <StepRow s={step('bias')} />
          {COURSES.map((c) => <CourseGroup id={c.id} scores={scores} />)}
          {(['livescan', 'apply', 'authorized', 'booked'] as AdminId[]).map((id) => <StepRow s={step(id)} />)}
          <button class={`pnode exam press${examStep?.done ? ' done' : ''}`} onClick={() => open({ kind: 'step', arg: 'exam' })} aria-label="State exam">
            <span class="pdot">🎯</span>
            <span class="grow"><b>State exam</b><br /><span class="muted small">{examStep?.done ? `Passed ${examStep.on ? fmtShort(examStep.on) : ''}` : s.proj.ok ? `${s.state.admin.booked?.status === 'done' ? 'Booked' : 'Projected'}: ${fmtDay(s.proj.exam)}` : ''}</span></span>
            <Icon.chev />
          </button>
          <StepRow s={step('license')} />
        </div>
      </section>

      <Categories />
      <WeakTopics />

      <section class="section" aria-label="More">
        <div class="setgroup">
          <button class="setrow press" onClick={() => open({ kind: 'review' })}><span class="grow"><b>Weekly review</b><br /><span class="muted small">2 minutes: status, readiness, weak topics</span></span><Icon.chev /></button>
        </div>
      </section>
      <Rules />

      {isOpen('review') && <WeeklyReview />}
      {isOpen('topic') && <TopicSheet id={isOpen('topic')!.arg!} />}
      {stepArg && <StepSheet s={list.find((x) => x.step.id === stepArg)!} />}
      {factArg && <FactSheet f={s.state.facts[factArg]} />}
      {overlays.get().filter((o) => o.kind === 'course').map((o) => <CourseSheet id={o.arg as CourseId} />)}
    </main>
  )
}

export function StatusChip({ ahead, text }: { ahead: number; text: string }) {
  return <span class={`chip ${ahead < 0 ? (ahead <= -3 ? 'red' : 'gold') : 'ok'}`}>{text}</span>
}

function StepRow({ s }: { s?: StepState }) {
  if (!s) return null
  return (
    <button class={`pnode press${s.done ? ' done' : s.ready ? ' ready' : ''}`} onClick={() => open({ kind: 'step', arg: s.step.id })} aria-label={`${s.step.title}: ${s.done ? 'done' : s.ready ? 'to do now' : 'later'}`}>
      <span class="pdot">{s.done && <Icon.check />}</span>
      <span class="grow"><b>{s.step.title}</b>{s.step.effort && !s.done && <><br /><span class="chip ok effort">{s.step.effort}</span></>}</span>
      <span class="muted small num">{s.done ? (s.on ? fmtShort(s.on) : 'Done') : s.ready ? 'Now' : s.planned ? fmtShort(s.planned) : ''}</span>
    </button>
  )
}

/** One course on the path: its chapters (done ones with their quiz score, then what's next) and its final. */
function CourseGroup({ id, scores }: { id: CourseId; scores: Record<string, Score> }) {
  const s = useStudy()
  const c = s.state.courses[id]
  const courseMin = s.state.facts['course.hours'].value * 60
  const n = chapterCount(c)
  const done = chaptersDone(s.state.logs, c, courseMin)
  const titles = chapterTitles(c)
  const name = COURSES.find((x) => x.id === id)!.name
  const isCurrent = done < n && COURSES.slice(0, COURSES.findIndex((x) => x.id === id)).every((x) => chaptersDone(s.state.logs, s.state.courses[x.id], courseMin) >= chapterCount(s.state.courses[x.id]))
  const [openG, setOpen] = useState(isCurrent)
  const [all, setAll] = useState(false)
  const [note, setNote] = useState('')
  const target = s.state.settings.readyTarget / 100
  const mine = Object.entries(scores).filter(([k]) => k.startsWith(`${id}.`)).map(([, v]) => v)
  const avg = mine.length ? mine.reduce((a, x) => a + x.correct / x.n, 0) / mine.length : undefined
  const shown = all ? n : Math.min(n, done + 3)
  const final = s.proj.ok ? s.proj.finals[id] : undefined
  const opens = s.proj.ok ? s.proj.eligible[id] : undefined
  const quiz = async (k: number) => { setNote(''); if (!(await quizChapter(id, k))) setNote(`No questions for chapter ${k} yet. Add an AI key in Settings and they’ll be written for you.`) }
  return (
    <div class={`pgroup${isCurrent ? ' current' : ''}`}>
      <button class={`pnode press${done >= n ? ' done' : isCurrent ? ' ready' : ''}`} aria-expanded={openG} onClick={() => setOpen(!openG)} aria-label={`${name}: ${done} of ${n} chapters`}>
        <span class="pdot">{done >= n && <Icon.check />}</span>
        <span class="grow"><b>{name}</b><br /><span class="muted small num">{done}/{n} chapters{avg != null ? ` · quizzes ${pct(avg)}` : ''}</span></span>
        <span style={{ transform: openG ? 'rotate(90deg)' : undefined, display: 'flex' }}><Icon.chev /></span>
      </button>
      {openG && (
        <div class="pchapters">
          {Array.from({ length: shown }, (_, i) => i + 1).map((k) => {
            const sc = scores[`${id}.${k}`]
            const isDone = k <= done
            const next = k === done + 1
            const hasQuiz = chapterTopics(id, k).length > 0
            return (
              <div class={`pch${isDone ? ' done' : ''}${next ? ' next' : ''}`}>
                <button class="pmark press" aria-pressed={isDone} aria-label={`${isDone ? 'Undo' : 'Mark'} ${COURSES.find((x) => x.id === id)!.short} chapter ${k}${isDone ? '' : ' done'}`} onClick={() => setChaptersDone(id, isDone ? k - 1 : k)}>{isDone && <Icon.check />}</button>
                <button class="grow ptitle press" onClick={() => openReader(id, k)} aria-label={`Read chapter ${k}`}><span class="muted small num">Ch {k}</span> {titles?.[k - 1] ?? `Chapter ${k}`}</button>
                {sc ? <button class={`chip ${scoreClass(sc, target)} press`} aria-label={`Chapter ${k} quiz: ${scoreText(sc)}. Retake`} onClick={() => quiz(k)}>{scoreText(sc)}</button>
                  : isDone && hasQuiz ? <button class="chip plain press" aria-label={`Quiz me on chapter ${k}`} onClick={() => quiz(k)}>Quiz</button>
                  : next ? <span class="chip gold">Next</span> : null}
              </div>
            )
          })}
          {n > done + 3 && <button class="link small press" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${n} chapters`}</button>}
          {note && <p class="muted small" role="status">{note}</p>}
          <button class={`pch final press${c.final === 'passed' ? ' done' : ''}`} onClick={() => open({ kind: 'course', arg: id })} aria-label={`${COURSES.find((x) => x.id === id)!.short} final`}>
            <span class="pmark">{c.final === 'passed' ? <Icon.check /> : '🏁'}</span>
            <span class="grow"><b>Course final</b> <span class="muted small">open book · 60% to pass</span></span>
            {c.final === 'passed' ? <span class="chip ok">{c.finalScore ? `${c.finalScore}%` : 'Passed'}{c.cert ? '' : ' · get certificate'}</span>
              : c.final === 'failed' ? <span class="chip red">Retake</span>
              : opens && opens > s.today ? <span class="chip plain">Opens {fmtShort(opens)}</span>
              : final ? <span class="chip gold">{final === s.today ? 'Today' : fmtShort(final)}</span> : <span class="chip gold">Open now</span>}
          </button>
        </div>
      )}
    </div>
  )
}

function Categories() {
  const s = useStudy()
  return (
    <section class="section" aria-label="Categories">
      <div class="between"><span class="label">By exam category</span><span class="muted small">share of exam</span></div>
      <div class="setgroup">
        {s.cats.map((c) => {
          const enough = c.attempts >= 5
          const weakN = activeWeak(s.weak).filter((w) => w.cat === c.cat).length
          return (
            <div class="catrow">
              <span class="grow"><b>{catName(c.cat)}</b> <span class="muted small">{Math.round(c.weight * 100)}%</span></span>
              <b class="num">{enough ? pct(c.m) : '–'}</b>
              <div class="bar"><span style={{ width: `${enough ? c.m * 100 : 0}%`, background: enough && c.m < 0.7 ? 'var(--danger)' : undefined }} /></div>
              <span class="muted small">{enough ? `${c.attempts} answers` : `${c.attempts}/5 answers to score`}{c.attempts >= 10 && c.trend ? ` · ${c.trend > 0 ? '↑' : '↓'} ${Math.abs(Math.round(c.trend * 100))}` : ''}{weakN ? ` · ${weakN} weak` : ''}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function WeakTopics() {
  const s = useStudy()
  const [filter, setFilter] = useState<'active' | 'retired'>('active')
  const [more, setMore] = useState(false)
  const list = filter === 'active' ? activeWeak(s.weak) : s.weak.filter((w) => w.status === 'retired')
  const shown = more ? list : list.slice(0, 5)
  return (
    <section class="section" aria-label="Weak topics">
      <span class="label">Weak topics</span>
      <Seg label="Weak topic filter" value={filter} onChange={(v) => { setFilter(v); setMore(false) }} options={[['active', `To work on · ${activeWeak(s.weak).length}`], ['retired', `Cleared · ${s.weak.filter((w) => w.status === 'retired').length}`]]} />
      <div class="setgroup">
        {shown.length ? shown.map((w) => (
          <button class="weak press" onClick={() => open({ kind: 'topic', arg: w.topic })} aria-label={`Review ${topic(w.topic)?.name ?? w.topic}`}>
            <span class="grow">
              <b>{topic(w.topic)?.name ?? w.topic}</b>{w.status === 'reactivated' && <span class="chip red" style={{ marginLeft: 6 }}>Back</span>}<br />
              <span class="muted small">{catName(w.cat)} · {w.nextReview <= s.today ? 'review due' : `review ${fmtShort(w.nextReview)}`}</span>
            </span>
            <span class="dots5" aria-hidden="true">{w.recent.map((x) => <i class={x ? 'y' : 'n'} />)}</span>
            <Icon.chev />
          </button>
        )) : <p class="empty">{filter === 'active' ? (s.attempts.length ? 'No weak topics right now.' : 'Weak topics appear after your first quiz.') : 'None cleared yet.'}</p>}
      </div>
      {list.length > 5 && <button class="link press" onClick={() => setMore(!more)}>{more ? 'Show top 5' : `Show all ${list.length}`}</button>}
      <p class="setnote">Tap a topic to review and practice it. They come back in the daily quiz until you get 4 of the last 5 right.</p>
    </section>
  )
}

/** A course's final and certificate (and its chapter list, if the textbook's isn't known). */
export function CourseSheet({ id }: { id: CourseId }) {
  const { state, today } = useStudy()
  const c = state.courses[id]
  const n = chapterCount(c)
  const [names, setNames] = useState((c.chapters ?? []).join('\n'))
  const saveNames = () => {
    const list = names.split('\n').map((x) => x.replace(/^\s*(chapter|ch\.?|lesson|unit)?\s*\d+\s*[:.)-]?\s*/i, '').trim()).filter(Boolean)
    setCourse(id, { chapters: list.length ? list : undefined })
  }
  return (
    <Sheet title={COURSES.find((x) => x.id === id)!.name}>
      <span class="label">Final exam</span>
      <p class="muted small">Take it on Easy2Pass once it opens: open book, 100 questions, 2½ hours, 60% to pass, 2 tries.</p>
      <Seg label="Final" value={c.final} onChange={(v) => setCourse(id, { final: v, finalOn: v === 'pending' ? undefined : c.finalOn ?? today })} options={[['pending', 'Not yet'], ['passed', 'Passed'], ['failed', 'Retake']]} />
      {c.final === 'passed' && (
        <div class="setgroup">
          <label class="setrow"><span class="grow"><b>Date</b></span><input class="field" style={{ width: '52%' }} type="date" max={today} value={c.finalOn ?? today} aria-label="Final date" onInput={(e) => setCourse(id, { finalOn: ((e.target as HTMLInputElement).value || today) as Day })} /></label>
          <div class="setrow"><span class="grow"><b>Score</b></span><Stepper label="final score" value={c.finalScore ?? 80} min={0} max={100} fmt={(v) => `${v}%`} onChange={(v) => setCourse(id, { finalScore: v })} /></div>
          <div class="setrow"><span class="grow"><b>Certificate received</b><br /><span class="muted">Needed for the application</span></span><Switch on={c.cert} label="Certificate received" onChange={(v) => setCourse(id, { cert: v, certOn: v ? today : undefined })} /></div>
        </div>
      )}
      {!OUTLINES[id] && (
        <>
          {!c.chapters?.length && <div class="setgroup"><div class="setrow"><span class="grow"><b>Number of chapters</b></span><Stepper label="number of chapters" value={n} min={1} max={40} onChange={(v) => setCourse(id, { chapterCount: v })} /></div></div>}
          <details class="setgroup" style={{ padding: '10px 14px' }}>
            <summary class="strong">Chapter titles</summary>
            <textarea class="field" style={{ height: '140px', padding: '10px', marginTop: '8px' }} aria-label="Chapter titles, one per line" placeholder="One per line, in order" value={names} onInput={(e) => setNames((e.target as HTMLTextAreaElement).value)} />
            <button class="btn btn-quiet btn-sm press" style={{ marginTop: '8px' }} onClick={saveNames}>Save titles</button>
          </details>
        </>
      )}
      <button class="btn btn-quiet press" onClick={close}>Done</button>
    </Sheet>
  )
}

/** The weekly checkpoint: status, readiness vs a week ago, weak topics, the exam date. */
export function WeeklyReview() {
  const s = useStudy()
  const t = s.today
  const p = profile.use()
  const weekAgo = addDays(t, -7)
  const before = study(s.attempts.filter((a) => a.day < weekAgo), weekAgo, s.state.facts, s.state.courses)
  const st = status(s.state, s.plan, t)
  const newWeak = activeWeak(s.weak).filter((x) => !activeWeak(before.weak).some((y) => y.topic === x.topic))
  const cleared = s.weak.filter((x) => x.status === 'retired' && activeWeak(before.weak).some((y) => y.topic === x.topic))
  const e0 = before.odds[0].l, e1 = s.odds[0].l
  const courseMin = s.state.facts['course.hours'].value * 60
  const doneNow = COURSES.reduce((a, c) => a + chaptersDone(s.state.logs, s.state.courses[c.id], courseMin), 0)
  const doneThen = COURSES.reduce((a, c) => a + chaptersDone(s.state.logs.filter((l) => l.day < weekAgo), s.state.courses[c.id], courseMin), 0)
  return (
    <Sheet title="Weekly review">
      <div class="card card-pad kpis">
        <div class="kpi"><span>This week</span><b class="num">{doneNow - doneThen} chapters</b>{st && <StatusChip ahead={st.ahead} text={st.text} />}</div>
        <div class="kpi"><span>Readiness</span><b>{e1.status === 'ok' ? pct(e1.expected) : `${e1.have}/${e1.need} answers`}</b><span class="sub">A week ago: {e0.status === 'ok' ? pct(e0.expected) : 'not enough answers'} · target {s.state.settings.readyTarget}%</span></div>
        <div class="kpi"><span>Weak topics</span><b class="num">{activeWeak(s.weak).length} to work on</b><span class="sub">{newWeak.length} new · {cleared.length} cleared this week</span></div>
        {s.proj.ok && <div class="kpi"><span>State exam</span><b>{fmtDay(s.proj.exam)}</b></div>}
      </div>
      {st && st.ahead <= -3 && <button class="btn btn-secondary press" onClick={() => { resetPlan(); setProfile({ lastReview: t }); close() }}>Reset the plan to today’s pace</button>}
      <button class="btn btn-primary press" onClick={() => { setProfile({ lastReview: t }); close() }}>Done{p.lastReview ? ` (last review ${fmtShort(p.lastReview)})` : ''}</button>
    </Sheet>
  )
}

export const reviewDue = (lastReview: string | undefined, startDay: string | undefined, today: string) => addDays(lastReview ?? startDay ?? today, 7) <= today
