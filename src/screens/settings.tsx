// Settings: study time (with a live preview of how your dates move), AI key, backup, version.
// Each of these is changed here and nowhere else.
import { useEffect, useState } from 'preact/hooks'
import { facts, settings, setSettings, logs, plans, state as getState } from '../lib/data'
import { diffDays, fmtDay, fmtShift, fmtShort, hrs, WEEKDAYS, type Day } from '../lib/days'
import { projectState } from '../lib/plan'
import { whySetBy } from '../lib/schedule'
import { useLive } from '../lib/live'
import { AiError, checkKey, cleanKey, provider } from '../lib/ai'
import { backupName, makeBackup, readBackup, restoreBackup } from '../lib/backup'
import { checkForUpdate, updateNow } from '../lib/update'
import { go, route } from '../lib/nav'
import { Fleur, Icon, Seg, Spinner, Stepper } from '../ui'
import { openListen } from './listen'
import { episodes } from '../lib/audio'

const AI_STUDIO = 'https://aistudio.google.com/apikey'
const CONSOLE = 'https://console.anthropic.com/settings/keys'

export function Settings() {
  const s = settings.use()
  const r = route.use()
  useEffect(() => { if (r.section) document.getElementById(r.section)?.scrollIntoView({ block: 'start' }) }, [r.section])
  return (
    <main class="main">
      <h1 class="h1">Settings</h1>
      <div class={`setstatus ${s.apiKey ? 'ok' : 'todo'}`} role="status">
        <b>{s.apiKey ? <><Icon.check />Ready</> : 'Optional for now'}</b>
        <span>{s.apiKey ? 'Your AI key is set up on this phone.' : 'Add your free Gemini key below for fresh, checked quiz questions.'}</span>
      </div>
      <StudyTime />
      <QuizSettings />
      <KeySection />
      <BackupSection />
      <About />
    </main>
  )
}

type Draft = { week: number[]; daysOff: Day[]; prepHours: number }

function StudyTime() {
  const { state, today, proj } = useLive()
  const s = state.settings
  const [d, setD] = useState<Draft>({ week: s.week, daysOff: s.daysOff, prepHours: s.prepHours })
  const [day, setDay] = useState<number | null>(null)
  const [off, setOff] = useState<Day>(today)
  const dirty = JSON.stringify(d) !== JSON.stringify({ week: s.week, daysOff: s.daysOff, prepHours: s.prepHours })
  const next = projectState(getState(), today, d)
  const weekday = d.week[1], weekend = d.week[0]
  const sameWeekdays = d.week.slice(1, 6).every((m) => m === weekday)
  const sameWeekend = d.week[0] === d.week[6]
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch })
  const setDays = (idx: number[], h: number) => set({ week: d.week.map((m, i) => (idx.includes(i) ? Math.round(h * 60) : m)) })
  const shift = proj.ok && next.ok ? diffDays(proj.exam, next.exam) : 0
  const readyShift = proj.ok && next.ok ? diffDays(proj.studyReady, next.studyReady) : 0

  return (
    <section class="section" id="time" aria-label="Study time">
      <span class="label">Study time</span>
      <div class="setgroup">
        <div class="setrow"><span class="grow"><b>Weekdays</b><br /><span class="muted">{sameWeekdays ? 'Monday to Friday' : 'Varies: tap a day below'}</span></span><Stepper label="weekday hours" value={weekday / 60} max={12} step={0.5} fmt={(v) => `${v} h`} onChange={(v) => setDays([1, 2, 3, 4, 5], v)} /></div>
        <div class="setrow"><span class="grow"><b>Weekends</b><br /><span class="muted">{sameWeekend ? 'Saturday and Sunday' : 'Varies: tap a day below'}</span></span><Stepper label="weekend hours" value={weekend / 60} max={12} step={0.5} fmt={(v) => `${v} h`} onChange={(v) => setDays([0, 6], v)} /></div>
        <div class="setrow" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div class="daygrid" role="group" aria-label="Each day">
            {[1, 2, 3, 4, 5, 6, 0].map((i) => (
              <button class={`press${d.week[i] ? '' : ' off'}`} aria-label={`${WEEKDAYS[i]}: ${hrs(d.week[i])} hours`} aria-pressed={day === i} onClick={() => setDay(day === i ? null : i)} style={day === i ? { borderColor: 'var(--text)', borderWidth: '2px' } : undefined}>
                {WEEKDAYS[i].slice(0, 3)}<b class="num">{hrs(d.week[i])}</b>
              </button>
            ))}
          </div>
          {day != null && <div class="between" style={{ paddingTop: '8px' }}><b>{WEEKDAYS[day]}</b><Stepper label={`${WEEKDAYS[day]} hours`} value={d.week[day] / 60} max={12} step={0.5} fmt={(v) => `${v} h`} onChange={(v) => setDays([day], v)} /></div>}
        </div>
        <div class="setrow"><span class="grow"><b>Exam prep</b><br /><span class="muted">After the {facts.use()['course.hours'].value * 3} h of course reading</span></span><Stepper label="exam prep hours" value={d.prepHours} max={120} step={2} fmt={(v) => `${v} h`} onChange={(v) => set({ prepHours: v })} /></div>
        <div class="setrow" style={{ flexWrap: 'wrap' }}>
          <span class="grow"><b>Days off</b><br /><span class="muted">Trips, family days</span></span>
          <input class="field" style={{ width: '44%' }} type="date" min={today} value={off} aria-label="Day off" onInput={(e) => setOff(((e.target as HTMLInputElement).value || today) as Day)} />
          <button class="round press" aria-label="Add day off" onClick={() => { if (!d.daysOff.includes(off)) set({ daysOff: [...d.daysOff, off].sort() }) }}><Icon.plus /></button>
        </div>
        {d.daysOff.filter((x) => x >= today).length > 0 && (
          <div class="setrow wrapline">
            {d.daysOff.filter((x) => x >= today).map((x) => <button class="pill press" aria-label={`Remove day off ${fmtDay(x)}`} onClick={() => set({ daysOff: d.daysOff.filter((y) => y !== x) })}>{fmtShort(x)}<Icon.x /></button>)}
          </div>
        )}
      </div>

      <div class={`preview${shift < 0 || (!shift && readyShift < 0) ? ' better' : shift > 0 || readyShift > 0 ? ' worse' : ''}`} role="status" aria-label="Effect on your dates">
        <span class="label" style={{ color: 'inherit' }}>{dirty ? 'With these hours' : 'Now'} · {hrs(d.week.reduce((a, b) => a + b, 0))} h a week</span>
        {next.ok ? (
          <>
            <b>State exam {fmtDay(next.exam)}{dirty && proj.ok ? ` (${shift ? fmtShift(shift) : 'no change'})` : ''}</b>
            <span>Ready to test {fmtDay(next.studyReady)}{dirty && readyShift ? ` (${fmtShift(readyShift)})` : ''} · coursework done {fmtShort(next.coursesDone)}</span>
            {dirty && !shift && readyShift < 0 && <span class="small">The exam date is {whySetBy(next)} You’d be ready {-readyShift} days sooner, with more margin.</span>}
            {!dirty && <span class="small">The exam date is {whySetBy(next)}</span>}
          </>
        ) : <b>{next.why}</b>}
      </div>
      {dirty && (
        <div class="row">
          <button class="btn btn-quiet grow press" onClick={() => setD({ week: s.week, daysOff: s.daysOff, prepHours: s.prepHours })}>Undo</button>
          <button class="btn btn-primary grow press" disabled={!next.ok} onClick={() => setSettings(d)}>Save hours</button>
        </div>
      )}
      <p class="setnote">Saving moves the projected dates. Your locked plan stays as it is: update it from Plan → Update the plan.</p>
    </section>
  )
}

function QuizSettings() {
  const s = settings.use()
  return (
    <section class="section" id="quiz" aria-label="Quizzes and readiness">
      <span class="label">Quizzes and readiness</span>
      <div class="setgroup">
        <div class="setrow" style={{ flexWrap: 'wrap' }}><span class="grow"><b>Daily quiz</b></span><div style={{ width: '58%' }}><Seg label="Daily quiz size" value={s.quizSize} onChange={(v) => setSettings({ quizSize: v })} options={[[10, '10'], [15, '15'], [20, '20']]} /></div></div>
        <div class="setrow" style={{ flexWrap: 'wrap' }}><span class="grow"><b>Mock exam</b><br /><span class="muted">Timed at the state exam’s pace (1.2 min a question)</span></span><div style={{ width: '100%' }}><Seg label="Mock exam size" value={s.mockSize} onChange={(v) => setSettings({ mockSize: v })} options={[[25, '25'], [50, '50'], [100, '100'], [150, '150']]} /></div></div>
        <div class="setrow"><span class="grow"><b>Book the exam at</b><br /><span class="muted">Expected score: a comfortable margin over the 70% pass, not a high score</span></span><Stepper label="booking threshold" value={s.readyTarget} min={72} max={90} step={1} fmt={(v) => `${v}%`} onChange={(v) => setSettings({ readyTarget: v })} /></div>
      </div>
      <p class="setnote">Without an AI key, quizzes use the built-in bank (35 questions) and the math warm-up; with one, new checked questions are added as you go.</p>
    </section>
  )
}

function KeySection() {
  const s = settings.use()
  const [key, setKey] = useState('')
  const [st, setSt] = useState<{ busy?: boolean; err?: string; ok?: string }>({})
  const [change, setChange] = useState(!s.apiKey)
  const save = async (raw: string) => {
    const k = cleanKey(raw)
    if (!k) return
    if (k.length < 10) { setSt({ err: 'That key looks too short: copy the whole key again.' }); return }
    setSt({ busy: true })
    try {
      const model = await checkKey(k)
      setSettings({ apiKey: k, geminiModel: model })
      setKey(''); setChange(false); setSt({ ok: 'Key checked and saved on this phone.' })
    } catch (e) {
      if (e instanceof AiError && (e.code === 'offline' || e.code === 'busy')) {
        setSettings({ apiKey: k }); setKey(''); setChange(false); setSt({ ok: 'Key saved. It will be checked on first use.' })
      } else setSt({ err: e instanceof Error ? e.message : 'Could not check the key.' })
    }
  }
  const paste = async () => {
    try { const t = (await navigator.clipboard.readText()).trim(); if (t) { setKey(t); void save(t) } else setSt({ err: 'The clipboard is empty: copy the key first.' }) } catch { setSt({ err: 'Paste was blocked: long-press the box below and paste.' }) }
  }
  return (
    <section class="section" id="key" aria-label="AI key">
      <span class="label">AI key</span>
      <div class="card card-pad stack">
        {!change && s.apiKey ? (
          <>
            <div class="between"><span class="chip ok"><Icon.check />{provider(s.apiKey) === 'gemini' ? 'Gemini' : 'Claude'} key saved</span><span class="muted num">…{s.apiKey.slice(-4)}</span></div>
            {st.ok && <p class="muted">{st.ok}</p>}
            <div class="row">
              <button class="btn btn-quiet btn-sm grow press" onClick={() => { setChange(true); setSt({}) }}>Change</button>
              <button class="btn btn-danger btn-sm grow press" onClick={() => { if (confirm('Remove the key from this phone?')) { setSettings({ apiKey: undefined, geminiModel: undefined }); setChange(true); setSt({}) } }}>Remove</button>
            </div>
          </>
        ) : (
          <>
            <ol class="muted" style={{ margin: 0, paddingLeft: '20px' }}>
              <li>In Google AI Studio: <b>Create API key</b> → <b>Create in new project</b>. Copy it.</li>
              <li>Come back and tap <b>Paste key</b>.</li>
            </ol>
            <a class="btn btn-secondary press" href={AI_STUDIO} target="_blank" rel="noopener">Get a free Gemini key<Icon.out /></a>
            {'clipboard' in navigator && <button class="btn btn-primary press" disabled={st.busy} onClick={paste}>{st.busy ? <Spinner /> : 'Paste key'}</button>}
            <form class="row" onSubmit={(e) => { e.preventDefault(); void save(key) }}>
              <input class="field grow" type="password" value={key} placeholder="Paste the key" aria-label="API key" autoComplete="off" onInput={(e) => setKey((e.target as HTMLInputElement).value)} />
              <button class="btn btn-quiet btn-sm press" type="submit" disabled={!key.trim() || st.busy}>Save</button>
            </form>
            {st.err && <p class="muted" style={{ color: 'var(--danger)' }} role="alert">{st.err}</p>}
            <p class="muted small">Prefer Claude (paid)? Paste a Claude key from the <a href={CONSOLE} target="_blank" rel="noopener">Claude Console</a> instead: the app picks the AI from the key.</p>
          </>
        )}
      </div>
      <p class="setnote">Stored only on this phone, sent only to {provider(s.apiKey) === 'gemini' ? 'Google' : 'Anthropic'}, never in backups.{provider(s.apiKey) === 'gemini' ? ` Free tier: never turn on billing in that Google project.${s.geminiModel ? ` Model: ${s.geminiModel}.` : ''}` : ''}</p>
    </section>
  )
}

function BackupSection() {
  const [msg, setMsg] = useState('')
  logs.use(); plans.use()
  const exportIt = () => {
    const blob = new Blob([JSON.stringify(makeBackup(), null, 1)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = backupName()
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    setMsg('Backup saved to Downloads.')
  }
  const importIt = async (f: File | undefined) => {
    if (!f) return
    try {
      const r = readBackup(JSON.parse(await f.text()))
      if (!r.ok) { setMsg(r.why); return }
      if (!confirm(`Replace everything on this phone with the backup from ${r.data.at.slice(0, 10)}? (Your API key stays.)`)) return
      await restoreBackup(r.data)
      setMsg(`Restored: ${r.data.logs.length} study entries, ${r.data.plans.length} plan versions.`)
      go('home', undefined, true)
    } catch { setMsg('That file can’t be read.') }
  }
  return (
    <>
    <section class="section" id="audio" aria-label="Audio">
      <span class="label">Audio</span>
      <div class="setgroup">
        <button class="setrow press" onClick={() => openListen()}>
          <span class="grow"><b>Audio files</b><br /><span class="muted small">{episodes.use().length ? `${episodes.get().length} on this phone · plays with the screen locked` : 'Optional: add the MP3s from your Drive for screen-off listening'}</span></span><Icon.chev />
        </button>
      </div>
      <p class="setnote">Without files, Listen reads each chapter aloud with your phone’s own voice (keep the app open).</p>
    </section>

    <section class="section" id="backup" aria-label="Backup">
      <span class="label">Backup</span>
      <div class="setgroup">
        <button class="setrow press" onClick={exportIt}><Icon.download /><span class="grow">Export a backup (JSON)</span></button>
        <label class="setrow press" style={{ cursor: 'pointer' }}>
          <Icon.upload /><span class="grow">Import a backup</span>
          <input type="file" accept="application/json,.json" class="sr" aria-label="Import a backup" onChange={(e) => { const i = e.target as HTMLInputElement; void importIt(i.files?.[0]); i.value = '' }} />
        </label>
      </div>
      <p class="setnote">{msg || 'Everything lives on this phone only. Export a backup now and then (and before changing phones). The API key is never in a backup.'}</p>
    </section>
    </>
  )
}

function About() {
  const [st, setSt] = useState('')
  useEffect(() => { void checkForUpdate() }, [])
  return (
    <button class="ver press" onClick={async () => { setSt('Checking…'); setSt((await updateNow()) === 'latest' ? 'Up to date' : 'Updating…') }}>
      <Fleur size={18} /> AI-Realtor {__VERSION__} · {st || 'Check for updates'}
    </button>
  )
}
