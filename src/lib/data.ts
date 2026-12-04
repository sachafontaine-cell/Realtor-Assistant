// The app's data in memory, saved to IndexedDB in the background (db.ts).
import { createStore, uid } from './store'
import { del, put, readAll } from './db'
import { dayKey, type Day } from './days'
import { defaultFacts } from './facts'
import { defaultCourses, defaultProfile, defaultSettings, type AdminId, type AdminRec, type Attempt, type CourseId, type CourseRec, type Fact, type FactKey, type LogRec, type PlanVersion, type Profile, type Question, type SessionRec, type Settings, type Track } from './model'
import { SEED } from './seed'
import { STYLE } from './questions'
import { chapterCount, minutesThrough } from './chapters'
import type { State } from './plan'

export const settings = createStore<Settings>(defaultSettings())
export const profile = createStore<Profile>(defaultProfile())
export const courses = createStore<Record<CourseId, CourseRec>>(defaultCourses())
export const admin = createStore<Partial<Record<AdminId, AdminRec>>>({})
export const facts = createStore<Record<FactKey, Fact>>(defaultFacts())
export const logs = createStore<LogRec[]>([])
export const plans = createStore<PlanVersion[]>([])
/** Questions written by the AI (the starter bank is in seed.ts). */
export const questions = createStore<Record<string, Question>>({})
export const attempts = createStore<Attempt[]>([])
export const sessions = createStore<Record<string, SessionRec>>({})
/** Every question available: the starter bank plus the AI's (only those in the current exam style). */
export const bank = () => [...SEED, ...Object.values(questions.get()).filter((q) => (q.style ?? 1) >= STYLE)]

export const loaded = createStore(false)

/** Today's date; changes at midnight while the app is open. */
export const today = createStore<Day>(dayKey())
if (typeof setInterval === 'function' && typeof document !== 'undefined') {
  const tick = () => today.set(dayKey())
  setInterval(tick, 60000)
  document.addEventListener('visibilitychange', tick)
}

/** Reads everything from the phone once, at start (a few milliseconds). */
export async function load() {
  const [kv, ls, ps, qs, as, ss] = await Promise.all([readAll<unknown>('kv'), readAll<LogRec>('logs'), readAll<PlanVersion>('plans'), readAll<Question>('questions'), readAll<Attempt>('attempts'), readAll<SessionRec>('sessions')])
  const k = Object.fromEntries(kv)
  const savedSettings = k.settings as Partial<Settings> | undefined
  // Dec 4, 2026: the target is a comfortable pass, not a high score: book at 78% expected (was 80%).
  if (savedSettings && (savedSettings.v ?? 1) < 2) {
    if (savedSettings.readyTarget === 80) savedSettings.readyTarget = 78
    savedSettings.v = 2
    put('kv', 'settings', { ...defaultSettings(), ...savedSettings })
  }
  settings.set({ ...defaultSettings(), ...savedSettings })
  profile.set({ ...defaultProfile(), ...(k.profile as Partial<Profile> | undefined) })
  // The third course was Real Estate Finance until Dec 2, 2026; it is now Legal Aspects.
  const savedCourses = { ...(k.courses as Record<string, CourseRec> | undefined) }
  if (savedCourses.finance && !savedCourses.legal) { savedCourses.legal = { ...savedCourses.finance, id: 'legal' }; delete savedCourses.finance; put('kv', 'courses', savedCourses) }
  courses.set({ ...defaultCourses(), ...(savedCourses as Record<CourseId, CourseRec>) })
  admin.set((k.admin as Partial<Record<AdminId, AdminRec>> | undefined) ?? {})
  // New rules added in an update join the saved ones; your edits are kept.
  // Rules you changed are kept; rules you never touched follow the app's latest checked values.
  const saved = (k.facts as Record<FactKey, Fact> | undefined) ?? ({} as Record<FactKey, Fact>)
  const base = defaultFacts()
  for (const key of Object.keys(saved) as FactKey[]) if (saved[key].history?.length) base[key] = saved[key]
  // Reading time per course changed with an update (45 h → 30 h on Dec 4, 2026): rescale the course
  // time already logged so the chapters you've done stay done (a chapter is worth its share of the hours).
  const was = saved['course.hours'], now = base['course.hours']
  const rescale = was && !was.history?.length && was.value !== now.value && was.value > 0 ? now.value / was.value : 1
  if (rescale !== 1) {
    for (const [, l] of ls) if (l.track !== 'prep') { l.minutes = Math.round(l.minutes * rescale); put('logs', l.id, l) }
    put('kv', 'facts', base)
  }
  facts.set(base)
  logs.set(ls.map(([, l]) => ((l.track as string) === 'finance' ? (put('logs', l.id, { ...l, track: 'legal' }), { ...l, track: 'legal' as const }) : l)).sort((a, b) => a.at - b.at))
  plans.set(ps.map(([, p]) => {
    const m = p.milestones as Record<string, string>
    if (!m['hours:finance'] && !m['final:finance']) return p
    const { ['hours:finance']: h, ['final:finance']: f, ...rest } = m
    const q = { ...p, milestones: { ...rest, ...(h ? { 'hours:legal': h } : {}), ...(f ? { 'final:legal': f } : {}) } }
    put('plans', q.id, q)
    return q
  }).sort((a, b) => a.n - b.n))
  questions.set(Object.fromEntries(qs))
  attempts.set(as.map(([, a]) => a).sort((a, b) => a.at - b.at))
  sessions.set(Object.fromEntries(ss))
  loaded.set(true)
}

/** Everything the plan engine needs, as one value. */
export const state = (): State => ({
  settings: settings.get(), startDay: profile.get().startDay ?? today.get(), courses: courses.get(), logs: logs.get(), admin: admin.get(), facts: facts.get(),
})
/** Re-render on any change the plan depends on. */
export function useAll() { settings.use(); profile.use(); courses.use(); logs.use(); admin.use(); facts.use(); plans.use(); return { state: state(), today: today.use() } }

export function setSettings(patch: Partial<Settings>) {
  const next = { ...settings.get(), ...patch }
  for (const k of Object.keys(next) as (keyof Settings)[]) if (next[k] === undefined) delete next[k]
  settings.set(next)
  put('kv', 'settings', next)
}
export function setProfile(patch: Partial<Profile>) {
  const next = { ...profile.get(), ...patch }
  profile.set(next)
  put('kv', 'profile', next)
}
export function setCourse(id: CourseId, patch: Partial<CourseRec>) {
  const next = { ...courses.get(), [id]: { ...courses.get()[id], ...patch } }
  courses.set(next)
  put('kv', 'courses', next)
}
export function setAdmin(id: AdminId, rec: AdminRec | undefined) {
  const next = { ...admin.get() }
  if (rec) next[id] = rec; else delete next[id]
  admin.set(next)
  put('kv', 'admin', next)
}
export function setFact(f: Fact) {
  const next = { ...facts.get(), [f.key]: f }
  facts.set(next)
  put('kv', 'facts', next)
}

export function addLog(day: Day, minutes: number, track: Track, how: LogRec['how']): LogRec {
  const l: LogRec = { id: uid(), day, at: Date.now(), minutes: Math.round(minutes), track, how }
  logs.set([...logs.get(), l])
  put('logs', l.id, l)
  return l
}
export function removeLog(id: string) {
  logs.set(logs.get().filter((l) => l.id !== id))
  del('logs', id)
}

/** Saves a new plan version; the one it replaces is kept as superseded. */
export function savePlan(p: PlanVersion) {
  const old = plans.get().map((x) => (x.status === 'active' ? { ...x, status: 'superseded' as const } : x))
  for (const x of old) put('plans', x.id, x)
  plans.set([...old, p])
  put('plans', p.id, p)
}

export function saveQuestions(list: Question[]) {
  if (!list.length) return
  const next = { ...questions.get() }
  for (const q of list) { next[q.id] = q; put('questions', q.id, q) }
  questions.set(next)
}
export function addAttempt(a: Attempt) {
  attempts.set([...attempts.get(), a])
  put('attempts', a.id, a)
}
export function saveSession(s: SessionRec) {
  sessions.set({ ...sessions.get(), [s.id]: s })
  put('sessions', s.id, s)
}

/**
 * Sets how many chapters of a course are done. Going up adds a "chapter" entry for today worth
 * those chapters' share of the course hours; going down removes the latest chapter entries
 * (or, for hours entered another way, records a correction).
 */
/** Saves where you are in the chapter you're up to (the reader calls this as you scroll). */
export function setReadSpot(id: CourseId, page: number | undefined, pos: number | undefined) {
  const c = courses.get()[id]
  if (c.page === page && c.pos === pos) return
  setCourse(id, { page: page && page > 0 ? Math.round(page) : undefined, pos })
}

export function setChaptersDone(id: CourseId, k: number) {
  const c = courses.get()[id]
  const courseMin = facts.get()['course.hours'].value * 60
  const target = minutesThrough(c, Math.max(0, Math.min(chapterCount(c), k)), courseMin)
  const have = logs.get().filter((l) => l.track === id).reduce((s, l) => s + l.minutes, 0)
  let diff = Math.round(target - have)
  if (Math.abs(diff) < 1) return
  if (diff > 0) { addLog(today.get(), diff, id, 'chapter'); return }
  for (const l of [...logs.get()].reverse()) {
    if (diff >= 0) break
    if (l.track !== id || l.how !== 'chapter' || l.minutes > -diff + 1) continue
    removeLog(l.id)
    diff += l.minutes
  }
  if (diff <= -1) addLog(today.get(), diff, id, 'manual')
}
