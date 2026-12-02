// The cram sheet for the last days before the exam: your weakest topics first, then the
// numbers, formulas and memory aids the exam leans on. Print or save it as a PDF from here.
import { AIDS, FORMULAS, NUMBERS } from '../lib/cram'
import { catName, topic } from '../lib/content'
import { diffDays, fmtDay } from '../lib/days'
import { activeWeak } from '../lib/mastery'
import { useStudy } from '../lib/live'
import { go, open, overlays, isOpen } from '../lib/nav'
import { Icon } from '../ui'
import { bullets, TopicSheet } from './topic'

export function Cram() {
  const s = useStudy()
  overlays.use()
  const weak = activeWeak(s.weak).slice(0, 8)
  const exam = s.proj.ok ? s.proj.exam : undefined
  return (
    <main class="main cram">
      <div class="between noprint">
        <button class="iconbtn ring press" aria-label="Back" onClick={() => go('progress', undefined, true)}><Icon.back /></button>
        <button class="btn btn-quiet btn-sm press" onClick={() => print()}><Icon.download />Print or save PDF</button>
      </div>
      <div>
        <h1 class="h1">Cram sheet</h1>
        <p class="muted">{exam ? `State exam ${fmtDay(exam)} · in ${diffDays(s.today, exam)} days. ` : ''}Read it once a day for the last week, and the morning of the exam.</p>
      </div>

      <section class="section" aria-label="Your weak topics">
        <span class="label">Your weak topics</span>
        {weak.length ? weak.map((w) => (
          <button class="card card-pad cramtopic press" onClick={() => open({ kind: 'topic', arg: w.topic })}>
            <div class="between"><b>{topic(w.topic)?.name ?? w.topic}</b><span class="muted small">{catName(w.cat)}</span></div>
            <ul class="facts small">{bullets(topic(w.topic)?.note ?? '').slice(0, 2).map((b) => <li>{b}</li>)}</ul>
          </button>
        )) : <p class="empty">{s.attempts.length ? 'No weak topics right now. Nice.' : 'Your weak topics appear here after your first quizzes.'}</p>}
      </section>

      {NUMBERS.map((g) => (
        <section class="section" aria-label={g.group}>
          <span class="label">{g.group}</span>
          <div class="setgroup">{g.items.map(([k, v]) => <div class="kv"><span>{k}</span><b>{v}</b></div>)}</div>
        </section>
      ))}

      <section class="section" aria-label="Formulas">
        <span class="label">Formulas</span>
        <div class="setgroup">{FORMULAS.map(([k, v]) => <div class="kv"><span>{k}</span><b>{v}</b></div>)}</div>
      </section>

      <section class="section" aria-label="Memory aids">
        <span class="label">Memory aids</span>
        <div class="setgroup">{AIDS.map(([k, v]) => <div class="kv"><b>{k}</b><span>{v}</span></div>)}</div>
      </section>

      <section class="section" aria-label="Exam day">
        <span class="label">Exam day</span>
        <ul class="facts">
          <li>Bring a valid photo ID (driver’s license, passport or military ID). Arrive 30 minutes early.</li>
          <li>No phone, watch or notes in the room; scratch paper is provided.</li>
          <li>Calculators: DRE’s page is contradictory. Ask DRE, or plan to do the math on paper.</li>
          <li>Pace: about 1 minute 10 seconds a question. Answer every question; skip and come back to the slow ones.</li>
        </ul>
      </section>
      <p class="setnote">Sources: DRE exam outline and pages (checked Dec 2026), and this app’s topic notes. Laws change: check DRE for anything recent.</p>
      {isOpen('topic') && <TopicSheet id={isOpen('topic')!.arg!} />}
    </main>
  )
}
