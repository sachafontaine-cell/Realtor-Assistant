import { describe, expect, it } from 'vitest'
import { addDays, diffDays, fmtMin, fmtShift, weekday } from './days'
import { capacity, project, type ProjInput, type Projection } from './schedule'
import { makePlan, projectState, variance, weeks, courseworkMin, type State } from './plan'
import { defaultFacts, updateFact } from './facts'
import { defaultCourses, defaultSettings, type LogRec } from './model'
import { nextStep, steps } from './admin'

// 2026-12-01 is a Tuesday.
const T = '2026-12-01'
const WEEK = [120, 210, 210, 210, 210, 210, 120] // 21.5 h

function input(over: Partial<ProjInput> = {}): ProjInput {
  return {
    today: T, avail: { week: WEEK, daysOff: [] },
    courses: [
      { id: 'principles', doneMin: 0, enrolledOn: T },
      { id: 'practice', doneMin: 0, enrolledOn: T },
      { id: 'legal', doneMin: 0, enrolledOn: T },
    ],
    courseMin: 2700, finalMin: 120, minDays: 18, finalGap: 0, prepMin: 24 * 60, prepDoneMin: 0, loggedToday: 0,
    admin: {}, days: { cert: 3, processing: 14, schedule: 21, license: 14 }, ...over,
  }
}
const ok = (r: ReturnType<typeof project>) => { if (!r.ok) throw new Error(r.why); return r as Projection }
const sum = (p: Projection, track?: string) => p.days.flatMap((d) => d.blocks).filter((b) => !track || b.track === track).reduce((s, b) => s + b.minutes, 0)

let n = 0
const log = (day: string, minutes: number, track: LogRec['track'] = 'principles'): LogRec => ({ id: `l${n++}`, day, at: 0, minutes, track, how: 'manual' })

function state(logs: LogRec[] = []): State {
  return { settings: { ...defaultSettings(), week: WEEK }, startDay: T, courses: Object.fromEntries(Object.entries(defaultCourses()).map(([k, c]) => [k, { ...c, enrolledOn: T }])) as State['courses'], logs, admin: {}, facts: defaultFacts() }
}

describe('days', () => {
  it('adds days across months and DST', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-13', 1)).toBe('2027-03-14')
    expect(diffDays('2026-12-01', '2027-01-01')).toBe(31)
    expect(weekday(T)).toBe(2)
  })
  it('formats', () => {
    expect(fmtMin(210)).toBe('3 h 30 min')
    expect(fmtMin(60)).toBe('1 h')
    expect(fmtMin(25)).toBe('25 min')
    expect(fmtShift(-1)).toBe('−1 day')
    expect(fmtShift(3)).toBe('+3 days')
  })
})

describe('projection', () => {
  it('uses the weekly template and days off', () => {
    expect(capacity('2026-12-05', { week: WEEK, daysOff: [] })).toBe(120) // Saturday
    expect(capacity('2026-12-02', { week: WEEK, daysOff: ['2026-12-02'] })).toBe(0)
  })

  it('schedules all 135 hours and the prep, then finals and DRE steps', () => {
    const p = ok(project(input()))
    expect(sum(p, 'principles') + sum(p, 'practice') + sum(p, 'legal')).toBe(135 * 60)
    expect(sum(p, 'prep')).toBe(24 * 60)
    expect(sum(p, 'final')).toBe(3 * 120)
    // Each final no earlier than 18 days after enrollment.
    for (const c of ['principles', 'practice', 'legal'] as const) expect(p.finals[c]! >= addDays(T, 18)).toBe(true)
    expect(p.certs).toBe(addDays(p.coursesDone, 3))
    expect(p.authorized).toBe(addDays(p.apply, 14))
    expect(p.exam >= p.examEarliest).toBe(true)
    expect(p.license).toBe(addDays(p.exam, 14))
  })

  it('never plans more study than a day holds; a final can run past it, on a study day', () => {
    const p = ok(project(input()))
    for (const d of p.days) {
      const cap = capacity(d.day, { week: WEEK, daysOff: [] })
      expect(d.blocks.filter((b) => b.track !== 'final').reduce((s, b) => s + b.minutes, 0)).toBeLessThanOrEqual(cap)
      if (d.blocks.some((b) => b.track === 'final')) expect(cap).toBeGreaterThan(0)
    }
  })

  it('a final that unlocks on a short day (a 2 h Saturday) is taken that day', () => {
    // Enrolled Dec 1 (a Tuesday): Principles unlocks Saturday Dec 19.
    const p = ok(project(input({ finalMin: 150, courses: input().courses.map((c) => ({ ...c, doneMin: 2700 })) })))
    expect(p.finals.principles).toBe(addDays(T, 18))
  })

  it('a missed day pushes the dates out; a second session pulls them in', () => {
    const base = ok(project(input({ today: '2026-12-10', courses: input().courses.map((c, i) => ({ ...c, doneMin: i === 0 ? 1800 : 0 })) })))
    const missed = ok(project(input({ today: '2026-12-10', courses: input().courses.map((c, i) => ({ ...c, doneMin: i === 0 ? 1590 : 0 })) })))
    const extra = ok(project(input({ today: '2026-12-10', courses: input().courses.map((c, i) => ({ ...c, doneMin: i === 0 ? 2010 : 0 })) })))
    expect(base.bottleneck).toBe('coursework')
    expect(missed.coursesDone > base.coursesDone).toBe(true)
    expect(missed.exam > base.exam).toBe(true)
    expect(extra.coursesDone <= base.coursesDone).toBe(true)
    expect(missed.exam >= base.exam).toBe(true)
  })

  it('counts only the rest of today once some time is logged', () => {
    const p = ok(project(input({ loggedToday: 200 })))
    expect(p.days[0].day).toBe(T)
    expect(p.days[0].blocks.reduce((s, b) => s + b.minutes, 0)).toBe(10)
  })

  it('waits for the minimum-days date before a final', () => {
    // All hours done on day one, but the final opens on day 18.
    const p = ok(project(input({ courses: input().courses.map((c) => ({ ...c, doneMin: 2700 })) })))
    expect(p.finals.principles).toBe(addDays(T, 18))
  })

  it('spaces finals when the provider requires it', () => {
    const p = ok(project(input({ finalGap: 18, courses: input().courses.map((c) => ({ ...c, doneMin: 2700 })) })))
    expect(p.finals.principles).toBe(addDays(T, 18))
    expect(p.finals.practice).toBe(addDays(T, 36))
    expect(p.finals.legal).toBe(addDays(T, 54))
  })

  it('later finals unlock from enrollment, so a late first final doesn’t push them back', () => {
    // Principles already passed: Practice still opens on day 36 from enrollment, whatever day Principles was taken.
    const p = ok(project(input({ finalGap: 18, courses: input().courses.map((c) => ({ ...c, doneMin: 2700, ...(c.id === 'principles' ? { finalOn: addDays(T, -1) } : {}) })) })))
    expect(p.eligible.practice).toBe(addDays(T, 36))
    expect(p.finals.practice).toBe(addDays(T, 36))
  })

  it('a booked exam date is kept; DRE steps can be the bottleneck', () => {
    expect(ok(project(input({ admin: { examOn: '2027-03-03' } }))).exam).toBe('2027-03-03')
    expect(ok(project(input())).bottleneck).toBe('coursework')
    const fast = ok(project(input({ prepMin: 200 * 60, days: { cert: 1, processing: 1, schedule: 1, license: 14 } })))
    expect(fast.bottleneck).toBe('prep')
    // Finals spaced 18 days apart: the rule, not the hours, sets the last final.
    const spaced = ok(project(input({ finalGap: 18 })))
    expect(spaced.bottleneck).toBe('rules')
    expect(spaced.slack).toBeGreaterThan(0)
    // All finals passed: only DRE is left.
    const passed = ok(project(input({ courses: input().courses.map((c) => ({ ...c, finalOn: '2026-11-30' })) })))
    expect(passed.bottleneck).toBe('dre')
  })

  it('more weekly hours mean an earlier finish', () => {
    const a = ok(project(input()))
    const b = ok(project(input({ avail: { week: WEEK.map((m) => m + 60), daysOff: [] } })))
    expect(b.studyReady < a.studyReady).toBe(true)
  })

  it('says so when no time is set', () => {
    expect(project(input({ avail: { week: [0, 0, 0, 0, 0, 0, 0], daysOff: [] } })).ok).toBe(false)
  })
})

describe('plan and variance', () => {
  it('locks a plan; missing a day shows behind without changing the plan', () => {
    const s = state()
    const p = ok(projectState(s, T))
    const plan = makePlan(s, p, T, 1, 'First plan', 'p1', 0)
    expect(plan.daily[T]).toBe(210)
    const before = JSON.stringify(plan)
    // Dec 1 studied, Dec 2 missed: on Dec 3 you're one study day behind.
    const v = variance(plan, [log(T, 210)], '2026-12-03')
    expect(v.minutes).toBe(-210)
    expect(v.days).toBe(-1.1) // 210 min vs a 192.9-min average study day
    expect(JSON.stringify(plan)).toBe(before)
  })

  it('today counts only when ahead; two sessions show at once', () => {
    const s = state()
    const plan = makePlan(s, ok(projectState(s, T)), T, 1, 'First plan', 'p1', 0)
    expect(variance(plan, [log(T, 60)], T).minutes).toBe(0)
    expect(variance(plan, [log(T, 210), log(T, 90)], T).minutes).toBe(90)
  })

  it('time logged before the plan starts counts as already done', () => {
    const s = state([log('2026-11-28', 300)])
    const plan = makePlan(s, ok(projectState(s, T)), T, 1, 'First plan', 'p1', 0)
    expect(plan.baseDone).toBe(300)
    expect(variance(plan, s.logs, T).minutes).toBe(0)
  })

  it('weeks add up to the plan', () => {
    const s = state()
    const plan = makePlan(s, ok(projectState(s, T)), T, 1, 'First plan', 'p1', 0)
    const w = weeks(plan, [], undefined, T)
    expect(w.reduce((a, x) => a + x.planned, 0)).toBe(Object.values(plan.daily).reduce((a, m) => a + m, 0))
    expect(w[0].start).toBe('2026-11-30') // the Monday of the first week
  })

  it('coursework counts at most the reading time per course (30 h)', () => {
    const s = state([log(T, 3000, 'principles'), log(T, 100, 'practice'), log(T, 500, 'prep')])
    expect(courseworkMin(s)).toBe(1900)
  })
})

describe('facts and licensing', () => {
  it('keeps the old value when a fact changes', () => {
    const f = defaultFacts()['admin.processingDays']
    const g = updateFact(f, 21, T, true)
    expect(g.value).toBe(21)
    expect(g.verifiedOn).toBe(T)
    expect(g.history[0].value).toBe(14)
    expect(updateFact(g, 28, T, false).verifiedOn).toBeUndefined()
  })

  it('a step is ready only when what it waits on is done', () => {
    const c = defaultCourses()
    let list = steps({}, c)
    expect(nextStep(list)!.step.id).toBe('enroll')
    for (const k of Object.keys(c) as (keyof typeof c)[]) c[k].enrolledOn = T
    list = steps({}, c)
    expect(nextStep(list)!.step.id).toBe('bias') // the Practice final needs the Fair Housing module: do it early
    list = steps({ bias: { status: 'done', on: T } }, c)
    expect(nextStep(list)!.step.id).toBe('courses')
    expect(list.find((s) => s.step.id === 'livescan')!.ready).toBe(false) // DRE: at application time or after
    expect(list.find((s) => s.step.id === 'apply')!.ready).toBe(false)
    for (const k of Object.keys(c) as (keyof typeof c)[]) Object.assign(c[k], { final: 'passed', cert: true })
    list = steps({ bias: { status: 'done', on: T } }, c)
    expect(nextStep(list)!.step.id).toBe('livescan')
  })
})
