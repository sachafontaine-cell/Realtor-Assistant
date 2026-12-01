// The Master Plan: one locked version at a time. Your log moves the projection, never the plan.
// A new version is made only when you approve it (old and new shown side by side), and every
// earlier version is kept.
import { addDays, diffDays, type Day } from './days'
import { COURSES, type AdminId, type AdminRec, type CourseId, type CourseRec, type Fact, type FactKey, type LogRec, type MilestoneId, type PlanVersion, type Settings } from './model'
import { dailyOf, milestonesOf, project, studyDayMin, type ProjInput, type ProjResult, type Projection } from './schedule'

export interface State {
  settings: Settings
  startDay: Day
  courses: Record<CourseId, CourseRec>
  logs: LogRec[]
  admin: Partial<Record<AdminId, AdminRec>>
  facts: Record<FactKey, Fact>
}

const done = (a: Partial<Record<AdminId, AdminRec>>, id: AdminId) => (a[id]?.status === 'done' ? a[id]!.on : undefined)

export const minutesOn = (logs: LogRec[], day: Day) => logs.filter((l) => l.day === day).reduce((s, l) => s + l.minutes, 0)
export const minutesFor = (logs: LogRec[], track: LogRec['track']) => logs.filter((l) => l.track === track).reduce((s, l) => s + l.minutes, 0)
export const totalMinutes = (logs: LogRec[]) => logs.reduce((s, l) => s + l.minutes, 0)
/** Coursework minutes that count (each course stops at its required hours). */
export function courseworkMin(s: Pick<State, 'logs' | 'courses' | 'facts'>) {
  const need = s.facts['course.hours'].value * 60
  return COURSES.reduce((sum, c) => sum + (s.courses[c.id].final === 'passed' ? need : Math.min(need, minutesFor(s.logs, c.id))), 0)
}

export function projInput(s: State, today: Day, override?: Partial<Pick<Settings, 'week' | 'daysOff' | 'prepHours'>>): ProjInput {
  const st = { ...s.settings, ...override }
  const f = (k: FactKey) => s.facts[k].value
  const certs = COURSES.every((c) => s.courses[c.id].cert) ? COURSES.map((c) => s.courses[c.id].certOn).filter(Boolean).sort().at(-1) : undefined
  return {
    today,
    avail: { week: st.week, daysOff: st.daysOff.filter((d) => d >= today) },
    courses: COURSES.map((c) => {
      const r = s.courses[c.id]
      return { id: c.id, doneMin: minutesFor(s.logs, c.id), enrolledOn: r.enrolledOn ?? s.startDay, finalOn: r.final === 'passed' ? r.finalOn ?? today : undefined }
    }),
    courseMin: f('course.hours') * 60,
    finalMin: Math.round(f('course.finalHours') * 60),
    minDays: f('course.minDays'),
    finalGap: f('course.finalGap'),
    prepMin: Math.round(st.prepHours * 60),
    prepDoneMin: minutesFor(s.logs, 'prep'),
    loggedToday: minutesOn(s.logs, today),
    admin: {
      certsOn: done(s.admin, 'certs') ?? certs,
      applyOn: done(s.admin, 'apply'),
      authorizedOn: done(s.admin, 'authorized'),
      examOn: s.admin.booked?.status === 'done' ? s.admin.booked.on : undefined,
      passedOn: done(s.admin, 'exam'),
      licenseOn: done(s.admin, 'license'),
    },
    days: { cert: f('admin.certDays'), processing: f('admin.processingDays'), schedule: f('admin.scheduleDays'), license: f('admin.licenseDays') },
  }
}

export const projectState = (s: State, today: Day, override?: Parameters<typeof projInput>[2]): ProjResult => project(projInput(s, today, override))

/** A locked plan version from today's projection. */
export function makePlan(s: State, p: Projection, today: Day, n: number, reason: string, id: string, at: number): PlanVersion {
  const daily = dailyOf(p)
  // Today's planned time includes what's already been done today.
  const doneToday = minutesOn(s.logs, today)
  if (doneToday) daily[today] = (daily[today] ?? 0) + doneToday
  return {
    id, n, at, reason, status: 'active', startDay: today,
    baseDone: s.logs.filter((l) => l.day < today).reduce((a, l) => a + l.minutes, 0),
    inputs: { week: [...s.settings.week], daysOff: [...s.settings.daysOff], prepHours: s.settings.prepHours },
    daily, milestones: milestonesOf(p),
  }
}

/** Planned study minutes from the plan's start through the end of `day`. */
export function plannedThrough(plan: PlanVersion, day: Day): number {
  let sum = plan.baseDone
  for (const [d, m] of Object.entries(plan.daily)) if (d <= day) sum += m
  return sum
}

export interface Variance {
  /** Minutes ahead (+) or behind (−) the plan. */
  minutes: number
  /** The same in study days (your average study day). */
  days: number
  plannedToday: number
  doneToday: number
}

/**
 * Plan vs actual. Being behind counts once a day is over; being ahead counts at once
 * (a second session today shows up right away).
 */
export function variance(plan: PlanVersion, logs: LogRec[], today: Day): Variance {
  const planned = plannedThrough(plan, addDays(today, -1))
  const plannedToday = plan.daily[today] ?? 0
  const doneToday = minutesOn(logs, today)
  const before = logs.filter((l) => l.day < today).reduce((s, l) => s + l.minutes, 0)
  const minutes = before - planned + Math.max(0, doneToday - plannedToday)
  const per = studyDayMin(plan.inputs.week) || 60
  return { minutes, days: Math.round((minutes / per) * 10) / 10, plannedToday, doneToday }
}

/** How each milestone moved: projected date vs the plan's date (positive = later). */
export function milestoneShift(plan: PlanVersion, p: Projection, id: MilestoneId): number | undefined {
  const a = plan.milestones[id]
  const b = milestonesOf(p)[id]
  return a && b ? diffDays(a, b) : undefined
}

/** Calendar weeks of the plan with planned vs done minutes (Monday first). */
export function weeks(plan: PlanVersion, logs: LogRec[], p: Projection | undefined, today: Day) {
  const days = Object.keys(plan.daily).sort()
  const projected = p ? Object.fromEntries(p.days.map((d) => [d.day, d.blocks.filter((b) => b.track !== 'final').reduce((s, b) => s + b.minutes, 0)])) : {}
  const last = [days.at(-1), p?.studyReady, today].filter(Boolean).sort().at(-1)!
  const monday = (d: Day) => { const w = (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; return addDays(d, -w) }
  const out: { start: Day; planned: number; done: number; ahead: number; current: boolean }[] = []
  for (let w = monday(plan.startDay); w <= last; w = addDays(w, 7)) {
    const end = addDays(w, 6)
    const inWeek = (d: Day) => d >= w && d <= end
    out.push({
      start: w,
      planned: Object.entries(plan.daily).filter(([d]) => inWeek(d)).reduce((s, [, m]) => s + m, 0),
      done: logs.filter((l) => inWeek(l.day)).reduce((s, l) => s + l.minutes, 0),
      ahead: Object.entries(projected).filter(([d]) => inWeek(d) && d >= today).reduce((s, [, m]) => s + m, 0),
      current: inWeek(today),
    })
  }
  return out
}

export const activePlan = (plans: PlanVersion[]) => plans.find((p) => p.status === 'active')
