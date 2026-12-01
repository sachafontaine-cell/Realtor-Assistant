// Progress: how likely you are to pass each test, whether you're ready to book the state exam,
// mastery by exam category, weak topics (with why each ranks where it does), mock exams, and the
// weekly review: the only routine checkpoint that can propose changing the plan.
import { useState } from 'preact/hooks'
import { setProfile, profile } from '../lib/data'
import { addDays, diffDays, fmtDay, fmtMin, fmtShort, hrs } from '../lib/days'
import { CATEGORIES, catName, topic } from '../lib/content'
import { activeWeak, readinessGate } from '../lib/mastery'
import { pct, study, useStudy, type TestOdds } from '../lib/live'
import { go, isOpen, open, overlays, close } from '../lib/nav'
import { startMock, startPractice } from '../lib/session'
import { weeks } from '../lib/plan'
import { nextStep, steps } from '../lib/admin'
import { Icon, Pace, Seg, Sheet } from '../ui'

export function Odds({ t }: { t: TestOdds }) {
  const l = t.l
  return (
    <div class="odds">
      <span class="grow"><b>{t.name}</b><br /><span class="muted small">{t.questions} questions · {t.passPct}% to pass</span></span>
      {t.passed ? <span class="chip ok"><Icon.check />Passed</span>
        : l.status === 'insufficient' ? <span class="chip plain">Not enough data · {l.have}/{l.need}</span>
        : <span class="oddsval"><b class="num" style={{ color: l.p >= 0.8 ? 'var(--success)' : l.p >= 0.5 ? 'var(--gold-text)' : 'var(--danger)' }}>{pct(l.p)}</b><span class="muted small">expected {pct(l.expected)} · {l.confidence}</span></span>}
    </div>
  )
}

export function Progress() {
  const s = useStudy()
  overlays.use()
  const [filter, setFilter] = useState<'active' | 'retired' | 'all'>('active')
  const exam = s.odds[0]
  const gate = readinessGate({ cats: s.cats, exam: exam.l, weak: s.weak, mocks: s.mocks, target: s.state.settings.readyTarget, passPct: exam.passPct })
  const ready = gate.every((g) => g.ok)
  const weakList = filter === 'all' ? s.weak : filter === 'active' ? activeWeak(s.weak) : s.weak.filter((w) => w.status === 'retired')
  return (
    <main class="main">
      <div class="between"><h1 class="h1">Progress</h1><span class="chip plain num">{s.attempts.length} answers</span></div>

      <section class="card card-pad stack" aria-label="Pass likelihood">
        <span class="label">Pass likelihood</span>
        {s.odds.map((t) => <Odds t={t} />)}
        <p class="muted small">From your recent answers, weighted like each test. Course-final weights and sizes are estimates until the Easy2Pass outlines are loaded.</p>
      </section>

      <section class={`setstatus ${ready ? 'ok' : 'todo'}`} aria-label="Ready to book">
        <b>{ready ? <><Icon.check />Ready to book the state exam</> : `Book the exam when all ${gate.length} are met`}</b>
        {gate.map((g) => <span>{g.ok ? '✓' : '○'} {g.label}: {g.detail}</span>)}
      </section>

      <div class="row">
        <button class="btn btn-secondary grow press" onClick={() => { startMock(); go('session') }}><Icon.clock />Mock exam ({s.state.settings.mockSize} q, timed)</button>
        <button class="btn btn-quiet press" onClick={() => open({ kind: 'review' })}>Weekly review</button>
      </div>
      {s.mocks.length > 0 && <p class="setnote">Mock exams: {[...s.mocks].sort((a, b) => b.at - a.at).slice(0, 4).map((m) => `${pct(m.score)} (${m.n} q, ${fmtShort(new Date(m.at).toISOString().slice(0, 10))})`).join(' · ')}</p>}

      <section class="section" aria-label="Categories">
        <span class="label">By exam category</span>
        <div class="setgroup">
          {s.cats.map((c) => {
            const weakN = activeWeak(s.weak).filter((w) => w.cat === c.cat).length
            return (
              <div class="catrow">
                <span class="grow"><b>{catName(c.cat)}</b> <span class="muted small">{Math.round(c.weight * 100)}%</span></span>
                <b class="num">{c.attempts ? pct(c.m) : '–'}</b>
                <div class="bar"><span style={{ width: `${c.attempts ? c.m * 100 : 0}%`, background: c.m < 0.7 ? 'var(--danger)' : undefined }} /></div>
                <span class="muted small">{c.attempts} answers{c.attempts >= 10 && c.trend ? ` · ${c.trend > 0 ? '↑' : '↓'} ${Math.abs(Math.round(c.trend * 100))}` : ''}{weakN ? ` · ${weakN} weak` : ''}</span>
              </div>
            )
          })}
        </div>
      </section>

      <section class="section" aria-label="Weak topics">
        <span class="label">Weak topics</span>
        <Seg label="Weak topic filter" value={filter} onChange={setFilter} options={[['active', `Active ${activeWeak(s.weak).length}`], ['retired', `Cleared ${s.weak.filter((w) => w.status === 'retired').length}`], ['all', 'All']]} />
        <div class="setgroup">
          {weakList.length ? weakList.map((w) => (
            <div class="weak">
              <span class="grow"><b>{topic(w.topic)?.name ?? w.topic}</b>{w.status === 'reactivated' && <span class="chip red" style={{ marginLeft: 6 }}>Back</span>}{w.status === 'retired' && <span class="chip ok" style={{ marginLeft: 6 }}>Cleared</span>}<br />
                <span class="muted small">{catName(w.cat)} · {w.why}</span><br />
                <span class="dots5" aria-label={`Last answers: ${w.recent.map((x) => (x ? 'right' : 'missed')).join(', ')}`}>{w.recent.map((x) => <i class={x ? 'y' : 'n'} />)}</span>
                <span class="muted small"> mastery {pct(w.mastery)}</span>
              </span>
              <button class="btn btn-quiet btn-sm press" onClick={() => { startPractice(w.topic); go('session') }}>Practice now</button>
            </div>
          )) : <p class="empty">{filter === 'active' ? (s.attempts.length ? 'No weak topics right now.' : 'Weak topics appear after your first quiz.') : 'None yet.'}</p>}
        </div>
        <p class="setnote">A topic becomes weak after a miss or an unsure answer, and is cleared after 4 of the last 5 right across 2 sessions. Reviews come back after 1, 3, 7, 14 and 30 days.</p>
      </section>

      <section class="section" aria-label="All categories">
        <span class="label">Exam outline</span>
        <p class="setnote">{CATEGORIES.map((c) => `${c.short} ${c.weight}%`).join(' · ')} (DRE salesperson examination content).</p>
      </section>
      {isOpen('review') && <WeeklyReview />}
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

