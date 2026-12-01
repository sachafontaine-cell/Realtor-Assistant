// One file with everything on this phone: settings, courses, licensing steps, rules, the study
// log and every plan version. The API key is left out on purpose (a backup file gets passed around).
import { admin, courses, facts, logs, plans, profile, settings, timer } from './data'
import { clearTable, flush, put } from './db'
import { defaultFacts } from './facts'
import { defaultCourses, defaultProfile, defaultSettings, type AdminId, type AdminRec, type CourseId, type CourseRec, type Fact, type FactKey, type LogRec, type PlanVersion, type Profile, type Settings } from './model'

export interface Backup {
  app: 'exam-coach'
  format: 1
  at: string
  settings: Omit<Settings, 'apiKey'>
  profile: Profile
  courses: Record<CourseId, CourseRec>
  admin: Partial<Record<AdminId, AdminRec>>
  facts: Record<FactKey, Fact>
  logs: LogRec[]
  plans: PlanVersion[]
}

export function makeBackup(now = new Date()): Backup {
  const { apiKey: _key, ...rest } = settings.get()
  return {
    app: 'exam-coach', format: 1, at: now.toISOString(), settings: rest, profile: profile.get(), courses: courses.get(),
    admin: admin.get(), facts: facts.get(), logs: logs.get(), plans: plans.get(),
  }
}

export const backupName = (now = new Date()) => `exam-coach-backup-${now.toISOString().slice(0, 10)}.json`

const hasId = (x: unknown): x is { id: string } => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string'
const isObj = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x)

/** Checks a file before anything is replaced. */
export function readBackup(raw: unknown): { ok: true; data: Backup } | { ok: false; why: string } {
  const b = raw as Partial<Backup> | null
  if (!b || typeof b !== 'object' || b.app !== 'exam-coach') return { ok: false, why: 'This file is not an Exam Coach backup.' }
  if (b.format !== 1) return { ok: false, why: 'This backup is from a newer version: update the app first.' }
  for (const k of ['logs', 'plans'] as const) if (!Array.isArray(b[k]) || !b[k]!.every(hasId)) return { ok: false, why: `The backup is damaged (${k}).` }
  for (const k of ['settings', 'profile', 'courses', 'admin', 'facts'] as const) if (!isObj(b[k])) return { ok: false, why: `The backup is damaged (${k}).` }
  return { ok: true, data: b as Backup }
}

/** Replaces this phone's data with the backup. The API key on this phone is kept. */
export async function restoreBackup(b: Backup) {
  const key = settings.get().apiKey
  for (const t of ['logs', 'plans'] as const) await clearTable(t)
  const s: Settings = { ...defaultSettings(), ...b.settings, ...(key ? { apiKey: key } : {}) }
  const kv = {
    settings: s, profile: { ...defaultProfile(), ...b.profile }, courses: { ...defaultCourses(), ...b.courses },
    admin: b.admin, facts: { ...defaultFacts(), ...b.facts }, timer: null,
  }
  settings.set(kv.settings); profile.set(kv.profile); courses.set(kv.courses); admin.set(kv.admin); facts.set(kv.facts); timer.set(null)
  for (const [k, v] of Object.entries(kv)) put('kv', k, v)
  logs.set([...b.logs].sort((x, y) => x.at - y.at)); b.logs.forEach((x) => put('logs', x.id, x))
  plans.set([...b.plans].sort((x, y) => x.n - y.n)); b.plans.forEach((x) => put('plans', x.id, x))
  await flush()
}
