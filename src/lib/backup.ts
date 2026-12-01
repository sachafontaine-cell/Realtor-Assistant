// One file with everything on this phone: settings, courses, licensing steps, rules, the study
// log, every plan version, questions, answers and sessions. The API key is left out on purpose
// (a backup file gets passed around).
import { admin, attempts, courses, facts, logs, plans, profile, questions, sessions, settings, timer } from './data'
import { clearTable, flush, put } from './db'
import { defaultFacts } from './facts'
import { defaultCourses, defaultProfile, defaultSettings, type AdminId, type AdminRec, type CourseId, type CourseRec, type Fact, type FactKey, type Attempt, type LogRec, type PlanVersion, type Profile, type Question, type SessionRec, type Settings } from './model'

// The file format keeps its original id ('exam-coach') so older backups still restore.
export interface Backup {
  app: 'exam-coach'
  format: 1 | 2
  at: string
  settings: Omit<Settings, 'apiKey'>
  profile: Profile
  courses: Record<CourseId, CourseRec>
  admin: Partial<Record<AdminId, AdminRec>>
  facts: Record<FactKey, Fact>
  logs: LogRec[]
  plans: PlanVersion[]
  /** From format 2: AI-written questions, answers, study sessions. */
  questions?: Question[]
  attempts?: Attempt[]
  sessions?: SessionRec[]
}

export function makeBackup(now = new Date()): Backup {
  const { apiKey: _key, ...rest } = settings.get()
  return {
    app: 'exam-coach', format: 2, at: now.toISOString(), settings: rest, profile: profile.get(), courses: courses.get(),
    admin: admin.get(), facts: facts.get(), logs: logs.get(), plans: plans.get(),
    questions: Object.values(questions.get()), attempts: attempts.get(), sessions: Object.values(sessions.get()),
  }
}

export const backupName = (now = new Date()) => `realtor-sidekick-backup-${now.toISOString().slice(0, 10)}.json`

const hasId = (x: unknown): x is { id: string } => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string'
const isObj = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x)

/** Checks a file before anything is replaced. */
export function readBackup(raw: unknown): { ok: true; data: Backup } | { ok: false; why: string } {
  const b = raw as Partial<Backup> | null
  if (!b || typeof b !== 'object' || b.app !== 'exam-coach') return { ok: false, why: 'This file is not a Realtor Sidekick backup.' }
  if (b.format !== 1 && b.format !== 2) return { ok: false, why: 'This backup is from a newer version: update the app first.' }
  for (const k of ['logs', 'plans', 'questions', 'attempts', 'sessions'] as const) if ((k === 'logs' || k === 'plans' || b[k] !== undefined) && (!Array.isArray(b[k]) || !b[k]!.every(hasId))) return { ok: false, why: `The backup is damaged (${k}).` }
  for (const k of ['settings', 'profile', 'courses', 'admin', 'facts'] as const) if (!isObj(b[k])) return { ok: false, why: `The backup is damaged (${k}).` }
  return { ok: true, data: b as Backup }
}

/** Replaces this phone's data with the backup. The API key on this phone is kept. */
export async function restoreBackup(b: Backup) {
  const key = settings.get().apiKey
  for (const t of ['logs', 'plans', 'questions', 'attempts', 'sessions'] as const) await clearTable(t)
  const s: Settings = { ...defaultSettings(), ...b.settings, ...(key ? { apiKey: key } : {}) }
  const kv = {
    settings: s, profile: { ...defaultProfile(), ...b.profile }, courses: { ...defaultCourses(), ...b.courses },
    admin: b.admin, facts: { ...defaultFacts(), ...b.facts }, timer: null,
  }
  settings.set(kv.settings); profile.set(kv.profile); courses.set(kv.courses); admin.set(kv.admin); facts.set(kv.facts); timer.set(null)
  for (const [k, v] of Object.entries(kv)) put('kv', k, v)
  logs.set([...b.logs].sort((x, y) => x.at - y.at)); b.logs.forEach((x) => put('logs', x.id, x))
  plans.set([...b.plans].sort((x, y) => x.n - y.n)); b.plans.forEach((x) => put('plans', x.id, x))
  const qs = b.questions ?? [], as = b.attempts ?? [], ss = b.sessions ?? []
  questions.set(Object.fromEntries(qs.map((x) => [x.id, x]))); qs.forEach((x) => put('questions', x.id, x))
  attempts.set([...as].sort((x, y) => x.at - y.at)); as.forEach((x) => put('attempts', x.id, x))
  sessions.set(Object.fromEntries(ss.map((x) => [x.id, x]))); ss.forEach((x) => put('sessions', x.id, x))
  await flush()
}
