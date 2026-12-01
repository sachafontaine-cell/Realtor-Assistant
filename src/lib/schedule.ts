// The projection: from where you are today and your study hours, the day each milestone lands.
// It's recomputed from your actual log every time, so a missed day pushes the dates out and a
// second session pulls them in. The Master Plan (plan.ts) is a locked copy of one projection.
//
// Critical path: coursework → course finals (each no earlier than its minimum-days date) →
// certificates → application → DRE approval → exam seat. Exam prep fills the wait after the
// coursework, so the exam date is the later of "DRE ready" and "you're ready".
import { addDays, diffDays, maxDay, weekday, type Day } from './days'
import type { CourseId, MilestoneId, Track } from './model'

export interface Avail { week: number[]; daysOff: Day[] }

export const capacity = (d: Day, a: Avail) => (a.daysOff.includes(d) ? 0 : Math.max(0, a.week[weekday(d)] ?? 0))
export const weekTotal = (a: Avail) => a.week.reduce((s, m) => s + Math.max(0, m), 0)
/** Average minutes on a study day (days with time set). */
export const studyDayMin = (week: number[]) => { const on = week.filter((m) => m > 0); return on.length ? on.reduce((a, b) => a + b, 0) / on.length : 0 }

export interface CourseInput {
  id: CourseId
  doneMin: number
  enrolledOn: Day
  /** The final is passed (the course is complete). */
  finalOn?: Day
}

export interface ProjInput {
  today: Day
  avail: Avail
  /** In study order. */
  courses: CourseInput[]
  courseMin: number
  finalMin: number
  minDays: number
  /** Minimum days between two course finals (some providers space them out). */
  finalGap: number
  prepMin: number
  prepDoneMin: number
  /** Minutes already studied today (all tracks): only the rest of today's time is left. */
  loggedToday: number
  admin: { certsOn?: Day; applyOn?: Day; authorizedOn?: Day; examOn?: Day; passedOn?: Day; licenseOn?: Day }
  days: { cert: number; processing: number; schedule: number; license: number }
}

export interface Block { track: Track | 'final'; course?: CourseId; minutes: number }
export interface DayPlan { day: Day; blocks: Block[] }

export interface Projection {
  ok: true
  /** Study days from today until you're ready (finals included as blocks). */
  days: DayPlan[]
  eligible: Record<CourseId, Day>
  hoursDone: Partial<Record<CourseId, Day>>
  finals: Partial<Record<CourseId, Day>>
  coursesDone: Day
  certs: Day
  apply: Day
  authorized: Day
  examEarliest: Day
  studyReady: Day
  exam: Day
  license: Day
  /**
   * What sets the exam date: the course-final waiting rules, your coursework pace (then DRE's
   * steps), your exam-prep pace, DRE alone (coursework finished), or a booked date.
   */
  bottleneck: Bottleneck
  /** With 'rules': calendar days the coursework could slip before any date moves. */
  slack: number
}
export type Bottleneck = 'rules' | 'coursework' | 'prep' | 'dre' | 'booked'
export type ProjResult = Projection | { ok: false; why: string }

const LIMIT = 1500

export function project(i: ProjInput): ProjResult {
  const maxCap = Math.max(0, ...i.avail.week)
  if (maxCap <= 0) return { ok: false, why: 'No study time is set: add hours in Settings → Study time.' }

  const eligible = {} as Record<CourseId, Day>
  const left = new Map<CourseId, number>()
  const hoursDone: Partial<Record<CourseId, Day>> = {}
  const finals: Partial<Record<CourseId, Day>> = {}
  for (const c of i.courses) {
    eligible[c.id] = addDays(c.enrolledOn, i.minDays)
    if (c.finalOn) { finals[c.id] = c.finalOn; left.set(c.id, 0); continue }
    const rest = Math.max(0, i.courseMin - c.doneMin)
    left.set(c.id, rest)
    if (!rest) hoursDone[c.id] = i.today
  }
  let prepLeft = Math.max(0, i.prepMin - i.prepDoneMin)
  // A final needs one sitting: the full time if any day can hold it, otherwise the longest day.
  const finalNeed = Math.min(i.finalMin, maxCap)

  const days: DayPlan[] = []
  let studyReady = i.today
  const pendingFinal = () => i.courses.some((c) => !finals[c.id])
  let lastFinal = Object.values(finals).sort().at(-1)
  const anyPending = pendingFinal()
  // Was the last final held back by a waiting rule (not by the hours)? By how many days?
  let ruleBound = false, slack = 0
  for (let n = 0, d = i.today; n < LIMIT && (pendingFinal() || prepLeft > 0); n++, d = addDays(d, 1)) {
    let cap = capacity(d, i.avail) - (n === 0 ? i.loggedToday : 0)
    if (cap <= 0) continue
    const blocks: Block[] = []
    const takeFinals = () => {
      for (const c of i.courses) {
        if (finals[c.id] || left.get(c.id)! > 0 || d < eligible[c.id] || cap < finalNeed) continue
        if (lastFinal && d < addDays(lastFinal, i.finalGap)) continue
        const ruleDay = maxDay(eligible[c.id], lastFinal && addDays(lastFinal, i.finalGap))
        const hoursDay = hoursDone[c.id] ?? i.today
        ruleBound = ruleDay > hoursDay
        slack = ruleBound ? diffDays(hoursDay, ruleDay) : 0
        blocks.push({ track: 'final', course: c.id, minutes: finalNeed })
        cap -= finalNeed
        finals[c.id] = d
        lastFinal = d
      }
    }
    takeFinals()
    for (const c of i.courses) {
      const rest = left.get(c.id)!
      if (cap <= 0 || rest <= 0) continue
      const take = Math.min(cap, rest)
      blocks.push({ track: c.id, minutes: take })
      cap -= take
      left.set(c.id, rest - take)
      if (rest - take <= 0) hoursDone[c.id] = d
    }
    takeFinals()
    const courseworkDone = [...left.values()].every((m) => m <= 0)
    if (courseworkDone && prepLeft > 0 && cap > 0) {
      const take = Math.min(cap, prepLeft)
      blocks.push({ track: 'prep', minutes: take })
      prepLeft -= take
      cap -= take
    }
    if (blocks.length) { days.push({ day: d, blocks }); if (blocks.some((b) => b.track !== 'final')) studyReady = d }
  }
  if (pendingFinal() || prepLeft > 0) return { ok: false, why: 'The plan runs past four years: add study time in Settings.' }

  const coursesDone = maxDay(...i.courses.map((c) => finals[c.id]))
  const certs = i.admin.certsOn ?? addDays(coursesDone, i.days.cert)
  const apply = i.admin.applyOn ?? maxDay(certs, i.today)
  const authorized = i.admin.authorizedOn ?? maxDay(addDays(apply, i.days.processing), i.today)
  const examEarliest = maxDay(addDays(authorized, i.days.schedule), i.today)
  let exam: Day, bottleneck: Bottleneck
  if (i.admin.examOn) { exam = i.admin.examOn; bottleneck = 'booked' }
  else {
    const ready = addDays(maxDay(studyReady, coursesDone), 1)
    exam = maxDay(examEarliest, ready)
    bottleneck = examEarliest < ready ? 'prep' : !anyPending ? 'dre' : ruleBound ? 'rules' : 'coursework'
  }
  const license = i.admin.licenseOn ?? addDays(i.admin.passedOn ?? exam, i.days.license)
  return { ok: true, days, eligible, hoursDone, finals, coursesDone, certs, apply, authorized, examEarliest, studyReady, exam, license, bottleneck, slack: bottleneck === 'rules' ? slack : 0 }
}

/** The milestone dates of a projection (what a plan version locks in). */
export function milestonesOf(p: Projection): Partial<Record<MilestoneId, Day>> {
  const m: Partial<Record<MilestoneId, Day>> = {}
  for (const [c, d] of Object.entries(p.hoursDone)) m[`hours:${c as CourseId}`] = d
  for (const [c, d] of Object.entries(p.finals)) m[`final:${c as CourseId}`] = d
  Object.assign(m, { coursesDone: p.coursesDone, apply: p.apply, authorized: p.authorized, studyReady: p.studyReady, exam: p.exam, license: p.license })
  return m
}

/** Study minutes per day (finals left out: they're not logged as study time). */
export function dailyOf(p: Projection): Record<Day, number> {
  const out: Record<Day, number> = {}
  for (const d of p.days) {
    const m = d.blocks.filter((b) => b.track !== 'final').reduce((s, b) => s + b.minutes, 0)
    if (m) out[d.day] = m
  }
  return out
}

/** Calendar days between two projections' exam dates (positive = later). */
export const examShift = (from: Projection, to: Projection) => diffDays(from.exam, to.exam)

/** One line on what sets the exam date, for Home, onboarding and Settings. */
export function whySetBy(p: Projection): string {
  switch (p.bottleneck) {
    case 'booked': return 'booked.'
    case 'rules': return `set by the course-final waiting rules: you have about ${p.slack} days of slack before a missed day moves it.`
    case 'coursework': return 'set by your coursework pace, then DRE’s steps: each missed day pushes it out.'
    case 'prep': return 'set by your exam-prep pace: each missed day pushes it out.'
    case 'dre': return 'set by DRE’s steps: your prep fits in the wait.'
  }
}
