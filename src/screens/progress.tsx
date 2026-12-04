// Progress: how likely you are to pass each test, whether you're ready to book the state exam,
// mock exams, mastery by exam category, weak topics (tap to practice), and the weekly review:
// the only routine checkpoint that can propose changing the plan.
import { useState } from 'preact/hooks'
import { setProfile, profile } from '../lib/data'
import { addDays, diffDays, fmtDay, fmtMin, fmtShort, hrs } from '../lib/days'
import { catName, topic } from '../lib/content'
import { activeWeak, readinessGate } from '../lib/mastery'
import { pct, study, useStudy, type TestOdds } from '../lib/live'
import { go, isOpen, open, overlays, close } from '../lib/nav'
import { startMock, startPractice } from '../lib/session'
import { weeks } from '../lib/plan'
import { nextStep, steps } from '../lib/admin'
import { Icon, Pace, Seg, Sheet } from '../ui'
import { TopicSheet } from './topic'

export function Odds({ t }: { t: TestOdds }) {
  const l = t.l
  return (
    <div class="odds">
      <span class="grow"><b>{t.name}</b><br /><span class="muted small">{t.questions} questions · {t.passPct}% to pass</span></span>
      {t.passed ? <span class="chip ok"><Icon.check />Passed</span>
        : l.status === 'insufficient' ? <span class="chip plain num">{l.have}/{l.need} answers</span>
        : <span class="oddsval"><b class="num" style={{ color: l.p >= 0.8 ? 'var(--success)' : l.p >= 0.5 ? 'var(--gold-text)' : 'var(--danger)' }}>{pct(l.p)}</b><span class="muted small">expected {pct(l.expected)} · {l.confidence}</span></span>}
    </div>
  )
}

export function Progress() {
  const s = useStudy()
  overlays.use()
  const [filter, setFilter] = useState<'active' | 'retired'>('active')
  const [more, setMore] = useState(false)
  const [gateOpen, setGateOpen] = useState(false)
  const exam = s.odds[0]
  const gate = readinessGate({ cats: s.cats, exam: exam.l, weak: s.weak, mocks: s.mocks, target: s.state.settings.readyTarget, passPct: exam.passPct })
  const met = gate.filter((g) => g.ok).length
  const ready = met === gate.length
  const list = filter === 'active' ? activeWeak(s.weak) : s.weak.filter((w) => w.status === 'retired')
  const shown = more ? list : list.slice(0, 5)
  const lastMock = [...s.mocks].sort((a, b) => b.at - a.at)[0]
  return (
    <main class="main">
      <div class="between"><h1 class="h1">Progress</h1><span class="chip plain num">{s.attempts.length} answers</span></div>

      <section class="card card-pad stack" aria-label="Pass likelihood">
        <span class="label">Pass likelihood</span>
        {s.odds.map((t) => <Odds t={t} />)}
        {exam.l.status === 'insufficient' && <p class="muted small">Odds appear after {exam.l.need} answers across the main topics. Course-final weights are estimates.</p>}
      </section>

      <button class={`setstatus press ${ready ? 'ok' : 'todo'}`} style={{ textAlign: 'left', width: '100%' }} aria-expanded={gateOpen} onClick={() => setGateOpen(!gateOpen)}>
        <b>{ready ? <><Icon.check />Ready to book the state exam</> : `Ready to book: ${met} of ${gate.length} checks`}</b>
        {gateOpen ? gate.map((g) => <span>{g.ok ? '✓' : '○'} {g.label}: {g.detail}</span>) : <span>Tap for the checklist · booking at {s.state.settings.readyTarget}% expected</span>}
      </button>

      <div class="row">
        <button class="btn btn-secondary grow press" onClick={() => { startMock(); go('session') }}><Icon.clock />Mock exam</button>
        <button class="btn btn-secondary grow press" onClick={() => go('cram')}><Icon.plan />Cram sheet</button>
      </div>
      <p class="setnote">Mock exam: {s.state.settings.mockSize} questions, timed like the real exam.{lastMock ? ` Last: ${pct(lastMock.score)} on ${fmtShort(new Date(lastMock.at).toISOString().slice(0, 10))}.` : ''}</p>
      <button class="link press" style={{ alignSelf: 'flex-start' }} onClick={() => open({ kind: 'review' })}>Weekly review</button>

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
        <p class="setnote">Tap a topic to review it and practice it. Ranked by exam weight and recent misses; cleared after 4 of the last 5 right across 2 sessions.</p>
      </section>
      {isOpen('review') && <WeeklyReview />}
      {isOpen('topic') && <TopicSheet id={isOpen('topic')!.arg!} />}
    </main>
  )
}

/** The weekly checkpoint: progress, pace, the smallest catch-up, readiness, weak topics, licensing. */
export function WeeklyReview() {
  const s = useStudy()
  const t = s.today
  const p = profile.use()
  const weekAgo = addDays(t, -7)
  const before = study(s.attempts.filter((a) => a.day < weekAgo), weekAgo, s.state.facts, s.state.courses)
  const w = s.plan ? weeks(s.plan, s.state.logs, s.proj.ok ? s.proj : undefined, t) : []
  const cur = w.find((x) => x.current), prev = w[w.indexOf(cur!) - 1]
  const behind = s.v && s.v.minutes < -15 ? -s.v.minutes : 0
  const nextDays = Array.from({ length: 7 }, (_, i) => addDays(t, i + 1)).filter((d) => !s.state.settings.daysOff.includes(d) && s.state.settings.week[new Date(d + 'T00:00:00Z').getUTCDay()] > 0)
  const per = nextDays.length ? Math.ceil(behind / Math.min(5, nextDays.length) / 5) * 5 : 0
  const catchUp = behind ? (per <= 60 ? `Add ${fmtMin(per)} on each of your next ${Math.min(5, nextDays.length)} study days.` : `You’re ${fmtMin(behind)} behind: more than an hour a day to catch up. Update the plan instead.`) : 'No catch-up needed.'
  const newWeak = activeWeak(s.weak).filter((x) => !activeWeak(before.weak).some((y) => y.topic === x.topic))
  const cleared = s.weak.filter((x) => x.status === 'retired' && activeWeak(before.weak).some((y) => y.topic === x.topic))
  const e0 = before.odds[0].l, e1 = s.odds[0].l
  const shift = s.proj.ok && s.plan?.milestones.exam ? diffDays(s.plan.milestones.exam, s.proj.exam) : 0
  const next = nextStep(steps(s.state.admin, s.state.courses, s.proj.ok ? s.proj : undefined))
  const bigShift = Math.abs(shift) >= 7 || (s.v && s.v.days <= -3) || per > 60
  return (
    <Sheet title="Weekly review">
      <div class="card card-pad kpis">
        <div class="kpi"><span>This week</span><b class="num">{cur ? `${hrs(cur.done)}/${hrs(cur.planned)} h` : '–'}</b>{prev && <span class="sub">Last week {hrs(prev.done)}/{hrs(prev.planned)} h</span>}</div>
        {s.v && <div class="kpi"><span>Pace</span><Pace days={s.v.days} /></div>}
        <div class="kpi"><span>Smallest catch-up</span><span class="sub" style={{ gridColumn: '1 / -1' }}>{catchUp}</span></div>
        <div class="kpi"><span>State exam</span><b>{e1.status === 'ok' ? `${pct(e1.p)} likely` : `${e1.have}/${e1.need} answers`}</b><span class="sub">A week ago: {e0.status === 'ok' ? pct(e0.p) : 'not enough data'}</span></div>
        <div class="kpi"><span>Weak topics</span><b class="num">{activeWeak(s.weak).length} active</b><span class="sub">{newWeak.length} new · {cleared.length} cleared this week</span></div>
        {s.proj.ok && <div class="kpi"><span>Exam date</span><b>{fmtDay(s.proj.exam)}</b><span class="sub">{shift ? `${shift > 0 ? '+' : ''}${shift} days vs plan v${s.plan?.n}` : `As in plan v${s.plan?.n}`}</span></div>}
        {next && <div class="kpi"><span>Licensing</span><b>{next.step.title}</b></div>}
      </div>
      {bigShift && <button class="btn btn-secondary press" onClick={() => { setProfile({ lastReview: t }); go('plan', undefined, true); open({ kind: 'rebase' }) }}>Propose a new plan version…</button>}
      <button class="btn btn-primary press" onClick={() => { setProfile({ lastReview: t }); close() }}>Done{p.lastReview ? ` (last review ${fmtShort(p.lastReview)})` : ''}</button>
    </Sheet>
  )
}

export const reviewDue = (lastReview: string | undefined, startDay: string | undefined, today: string) => diffDays(lastReview ?? startDay ?? today, today) >= 7

