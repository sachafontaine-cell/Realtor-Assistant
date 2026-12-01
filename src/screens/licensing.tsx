// Licensing: each step, what it waits on, its planned date and the exact next action; then the
// rules the plan relies on, each with its source and when it was last checked.
import { useState } from 'preact/hooks'
import { setAdmin, setCourse, setFact } from '../lib/data'
import { fmtShort, type Day } from '../lib/days'
import { STEPS, factList, nextStep, steps, type StepState } from '../lib/admin'
import { TIER_LABEL, updateFact } from '../lib/facts'
import { COURSES, type AdminId, type Fact, type FactKey } from '../lib/model'
import { useLive } from '../lib/live'
import { close, go, isOpen, open, overlays } from '../lib/nav'
import { Icon, Sheet, Stepper } from '../ui'

const unitText = (f: Fact) => (f.unit === '%' ? `${f.value}%` : `${f.value} ${f.value === 1 ? f.unit.replace(/s$/, '') : f.unit}`)

export function Licensing() {
  const { state, proj } = useLive()
  overlays.use()
  const list = steps(state.admin, state.courses, proj.ok ? proj : undefined)
  const next = nextStep(list)
  const facts = Object.values(state.facts)
  const stepArg = isOpen('step')?.arg as AdminId | undefined
  const factArg = isOpen('fact')?.arg as FactKey | undefined
  return (
    <main class="main">
      <h1 class="h1">Licensing</h1>
      {next && (
        <button class="banner press" onClick={() => open({ kind: 'step', arg: next.step.id })}>
          <Icon.badge />
          <span class="grow"><b>Next: {next.step.title}</b><br /><span class="muted">{next.step.action}</span></span>
          <Icon.chev />
        </button>
      )}

      <section class="section" aria-label="Steps">
        <span class="label">Steps</span>
        <div class="setgroup steps">
          {list.map((s) => (
            <button class={`step press${s.done ? ' done' : s.ready ? ' ready' : ''}`} onClick={() => open({ kind: 'step', arg: s.step.id })} aria-label={`${s.step.title}: ${s.done ? 'done' : s.ready ? 'to do now' : 'waiting'}`}>
              <span class="mark">{s.done && <Icon.check />}</span>
              <b class="title">{s.step.title}</b>
              <span class="when num">{s.done ? (s.on ? fmtShort(s.on) : 'Done') : s.planned ? `plan ${fmtShort(s.planned)}` : s.ready ? 'Now' : ''}</span>
              {s.ready && <span class="act">{s.step.action}</span>}
            </button>
          ))}
        </div>
      </section>

      <section class="section" aria-label="Rules this plan uses">
        <span class="label">Rules this plan uses</span>
        <div class="setgroup">
          {facts.map((f) => (
            <button class="fact press" onClick={() => open({ kind: 'fact', arg: f.key })}>
              <b>{f.label}</b><span class="v num">{unitText(f)}</span>
              <span class="src"><span class={`chip ${f.tier === 'official' ? 'ok' : f.tier === 'provider' ? 'plain' : 'gold'}`}>{TIER_LABEL[f.tier]}</span><span class="muted small">{f.verifiedOn ? `Checked ${fmtShort(f.verifiedOn)}` : 'Not checked yet'}</span></span>
            </button>
          ))}
        </div>
        <p class="setnote">Official DRE sources win over provider pages and estimates. Tap a rule to check it and update it: your dates move with it.</p>
      </section>

      {stepArg && <StepSheet s={list.find((x) => x.step.id === stepArg)!} />}
      {factArg && <FactSheet f={state.facts[factArg]} />}
    </main>
  )
}

function StepSheet({ s }: { s: StepState }) {
  const { state, today } = useLive()
  const [on, setOn] = useState<Day>(s.on ?? today)
  const id = s.step.id
  const waits = s.step.deps.map((d) => STEPS.find((x) => x.id === d)!.title)
  const markDone = () => {
    if (id === 'enroll') for (const c of COURSES) setCourse(c.id, { enrolledOn: on })
    else setAdmin(id, { status: 'done', on })
    close()
  }
  const undo = () => {
    if (id === 'enroll') for (const c of COURSES) setCourse(c.id, { enrolledOn: undefined })
    else setAdmin(id, undefined)
    close()
  }
  const isBooking = id === 'booked'
  return (
    <Sheet title={s.step.title}>
      <p>{s.step.action}</p>
      {s.step.url && <a class="btn btn-secondary press" href={s.step.url} target="_blank" rel="noopener">{s.step.urlLabel ?? 'Official page'}<Icon.out /></a>}
      {waits.length > 0 && <p class="muted">Waits on: {waits.join(', ')}.</p>}
      {s.planned && !s.done && <p class="muted">Planned: {fmtShort(s.planned)}.</p>}
      {s.step.factKeys && (
        <div class="setgroup">
          {factList(state.facts, s.step.factKeys).map((f) => <button class="setrow press" onClick={() => open({ kind: 'fact', arg: f.key })}><span class="grow">{f.label}</span><span class="setval num">{unitText(f)}</span><Icon.chev /></button>)}
        </div>
      )}
      {id === 'courses' || id === 'certs' ? (
        <button class="btn btn-primary press" onClick={() => go('plan')}>Update the courses in Plan</button>
      ) : s.done ? (
        <div class="row">
          <span class="chip ok grow"><Icon.check />{isBooking ? 'Exam on' : 'Done'} {s.on ? fmtShort(s.on) : ''}</span>
          <button class="btn btn-danger btn-sm press" onClick={undo}>Undo</button>
        </div>
      ) : (
        <>
          <label class="stack"><span class="muted">{s.step.dateLabel ?? (id === 'enroll' ? 'Enrollment date' : 'Date done')}</span>
            <input class="field" type="date" value={on} max={isBooking ? undefined : today} aria-label={s.step.dateLabel ?? 'Date done'} onInput={(e) => setOn(((e.target as HTMLInputElement).value || today) as Day)} />
          </label>
          <button class="btn btn-primary press" onClick={markDone}>{isBooking ? 'Save the exam date' : 'Mark done'}</button>
        </>
      )}
    </Sheet>
  )
}

function FactSheet({ f }: { f: Fact }) {
  const { today } = useLive()
  const [value, setValue] = useState(f.value)
  const step = f.unit === 'hours' ? 0.5 : 1
  const save = (verified: boolean) => { setFact(updateFact(f, value, today, verified)); close() }
  return (
    <Sheet title={f.label}>
      <div class="between"><span class={`chip ${f.tier === 'official' ? 'ok' : f.tier === 'provider' ? 'plain' : 'gold'}`}>{TIER_LABEL[f.tier]}</span><span class="muted small">{f.verifiedOn ? `Checked ${fmtShort(f.verifiedOn)}` : 'Not checked yet'}</span></div>
      {f.note && <p class="muted">{f.note}</p>}
      <a class="btn btn-secondary press" href={f.url} target="_blank" rel="noopener">{f.source}<Icon.out /></a>
      <div class="between"><b>Value</b><Stepper label={f.label} value={value} min={0} max={f.unit === 'minutes' ? 600 : f.unit === '%' ? 100 : 365} step={step} fmt={(v) => unitText({ ...f, value: v })} onChange={setValue} /></div>
      <div class="row">
        <button class="btn btn-quiet grow press" disabled={value === f.value} onClick={() => save(false)}>Save</button>
        <button class="btn btn-primary grow press" onClick={() => save(true)}>Checked today</button>
      </div>
      {f.history.length > 0 && <p class="muted small">Before: {f.history.slice(-3).reverse().map((h) => `${unitText({ ...f, value: h.value })} (${fmtShort(h.on)})`).join(' · ')}</p>}
    </Sheet>
  )
}
