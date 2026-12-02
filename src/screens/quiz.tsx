// One run through a list of questions. Each answer is saved the moment it's checked, so closing
// the app never loses one. Practice mode explains every answer; exam mode (timed mocks) stays
// silent until the end, like the real thing.
import { useEffect, useState } from 'preact/hooks'
import { addAttempt, attempts as attemptsStore, today as todayStore } from '../lib/data'
import { catName, topic } from '../lib/content'
import type { Attempt, Question } from '../lib/model'
import { uid } from '../lib/store'
import { Icon, Switch } from '../ui'
import { isOpen, open, overlays } from '../lib/nav'
import { TopicSheet } from './topic'

export interface QuizResult { n: number; correct: number; attempts: Attempt[] }

export function QuizRunner({ questions, mode, session, timed, endsAt, onDone, title }: {
  questions: Question[]; mode: Attempt['mode']; session: string; timed?: boolean; endsAt?: number; title: string; onDone: (r: QuizResult) => void
}) {
  // Answers already given in this session (the app was closed mid-quiz) count, and it resumes after them.
  const [done, setDone] = useState<Attempt[]>(() => attemptsStore.get().filter((a) => a.session === session && a.mode === mode && questions.some((q) => q.id === a.q)))
  const [i, setI] = useState(() => Math.max(0, Math.min(done.length, questions.length - 1)))
  const [pick, setPick] = useState<number | null>(null)
  const [sure, setSure] = useState(true)
  const [checked, setChecked] = useState(false)
  const [shownAt, setShownAt] = useState(Date.now())
  const [, tick] = useState(0)
  const exam = mode === 'mock'
  overlays.use()
  useEffect(() => { if (!endsAt) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [endsAt])
  const left = endsAt ? Math.max(0, endsAt - Date.now()) : 0
  useEffect(() => { if (endsAt && left <= 0 && done.length < questions.length) finish(done) }, [left])
  useEffect(() => { if (questions.length && done.length >= questions.length) finish(done) }, [])

  if (!questions.length) return <p class="empty">No questions available right now.</p>
  const q = questions[i]
  const finish = (list: Attempt[]) => onDone({ n: list.length, correct: list.filter((a) => a.correct).length, attempts: list })
  const check = () => {
    if (pick == null) return
    const a: Attempt = { id: uid(), q: q.id, topic: q.topic, cat: q.cat, correct: pick === q.answer, sure, ms: Date.now() - shownAt, session, mode, timed, day: todayStore.get(), at: Date.now() }
    addAttempt(a)
    const list = [...done, a]
    setDone(list)
    if (exam) next(list); else setChecked(true)
  }
  const next = (list = done) => {
    if (i + 1 >= questions.length) { finish(list); return }
    setI(i + 1); setPick(null); setSure(true); setChecked(false); setShownAt(Date.now())
  }
  const right = pick === q.answer
  const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000)

  return (
    <section class="quiz stack" aria-label={title}>
      <div class="between">
        <span class="label">{title} · {i + 1} of {questions.length}</span>
        {endsAt ? <span class={`chip ${left < 300000 ? 'red' : 'plain'} num`} role="timer"><Icon.clock />{mm}:{String(ss).padStart(2, '0')}</span> : <span class="chip plain">Practice question</span>}
      </div>
      <div class="bar" aria-hidden="true"><span style={{ width: `${(i / questions.length) * 100}%` }} /></div>
      <div class="card card-pad stack">
        <span class="muted small">{catName(q.cat)} · {topic(q.topic)?.name ?? q.topic}{q.source === 'ai' ? ' · AI-written, checked' : ''}</span>
        <p class="stem">{q.stem}</p>
        <div class="options" role="radiogroup" aria-label="Answers">
          {q.options.map((o, k) => {
            const state = !checked ? (pick === k ? ' on' : '') : k === q.answer ? ' right' : k === pick ? ' wrong' : ' dim'
            return (
              <button class={`opt press${state}`} role="radio" aria-checked={pick === k} disabled={checked} onClick={() => setPick(k)}>
                <span class="letter">{'abcd'[k]}</span><span class="grow">{o}</span>
                {checked && k === q.answer && <Icon.check />}
              </button>
            )
          })}
        </div>
      </div>

      {!checked ? (
        <div class="actionbar">
          {!exam && <label class="guess press"><Switch on={!sure} label="I’m guessing" onChange={(v) => setSure(!v)} /><span>I’m guessing <span class="muted small">(counts as weak even if right)</span></span></label>}
          <button class="btn btn-primary press" disabled={pick == null} onClick={check}>{exam ? (i + 1 >= questions.length ? 'Finish the exam' : 'Next') : 'Check'}</button>
        </div>
      ) : (
        <div class="stack" role="status">
          {right ? (
            <div class="verdict ok"><b><Icon.check />Right{sure ? '' : ', but you guessed'}</b>{sure ? (q.tip ? <span>{q.tip}</span> : null) : <span>{q.explain}</span>}{!sure && q.tip && <span class="tip">{q.tip}</span>}</div>
          ) : (
            <div class="verdict no">
              <b>Answer: ({'abcd'[q.answer]}) {q.options[q.answer]}</b>
              {pick != null && q.why?.[pick] && <span><i>Why not ({'abcd'[pick]}):</i> {q.why[pick]}</span>}
              <span>{q.explain}</span>
              {q.tip && <span class="tip">{q.tip}</span>}
            </div>
          )}
          {(!right || !sure) && <button class="btn btn-quiet btn-sm press" onClick={() => open({ kind: 'topic', arg: q.topic })}>Review this topic</button>}
          <div class="actionbar"><button class="btn btn-primary press" onClick={() => next()}>{i + 1 >= questions.length ? 'Done' : 'Next question'}</button></div>
        </div>
      )}
      {isOpen('topic') && <TopicSheet id={isOpen('topic')!.arg!} />}
    </section>
  )
}
