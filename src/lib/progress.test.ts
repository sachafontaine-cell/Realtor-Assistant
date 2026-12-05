import { describe, expect, it } from 'vitest'
import { makePlan, projectState, type State } from './plan'
import { defaultFacts } from './facts'
import { defaultCourses, defaultSettings, type LogRec, type SessionRec } from './model'
import { chapterScores, chapterTopics, chaptersAt, current, status } from './progress'
import { addDays } from './days'

const T = '2026-12-01'
const WEEK = [120, 210, 210, 210, 210, 210, 120]
let n = 0
const log = (day: string, minutes: number): LogRec => ({ id: `l${n++}`, day, at: 0, minutes, track: 'principles', how: 'chapter' })
const state = (logs: LogRec[] = []): State => ({ settings: { ...defaultSettings(), week: WEEK }, startDay: T, courses: Object.fromEntries(Object.entries(defaultCourses()).map(([k, c]) => [k, { ...c, enrolledOn: T }])) as State['courses'], logs, admin: {}, facts: defaultFacts() })
const plan = () => { const s = state(); const p = projectState(s, T); if (!p.ok) throw new Error(p.why); return makePlan(s, p, T, 1, 'First plan', 'p1', 0) }
const courseMin = defaultFacts()['course.hours'].value * 60

describe('progress in chapters', () => {
  it('maps coursework minutes to chapters in study order', () => {
    const s = state()
    expect(chaptersAt(s.courses, 0, courseMin)).toBe(0)
    expect(chaptersAt(s.courses, courseMin, courseMin)).toBe(86)
    expect(chaptersAt(s.courses, courseMin * 3, courseMin)).toBe(182)
  })
  it('is on track on day 1, behind after missed days, and reading catches up', () => {
    const p = plan()
    expect(status(state(), p, T)?.text).toBe('On track')
    const day3 = addDays(T, 2)
    const behind = status(state(), p, day3)!
    expect(behind.ahead).toBeLessThan(-10)
    // Reading today counts against the backlog right away.
    const after = status(state([log(day3, 250)]), p, day3)!
    expect(after.ahead).toBeGreaterThan(behind.ahead)
    expect(after.text).toMatch(/chapters? behind|On track/)
    // Far past tonight's goal: ahead.
    expect(status(state([log(T, 600)]), p, T)!.text).toMatch(/chapters? ahead/)
  })
  it('knows the chapter you are up to', () => {
    expect(current(state())).toEqual({ course: 'principles', done: 0, n: 86 })
  })
  it('keeps the latest score of each chapter quiz', () => {
    const rec = (id: string, at: number, correct: number, chapter?: string): SessionRec => ({ id, day: T, at, kind: 'practice', studyMin: 0, quiz: { n: 8, correct }, ...(chapter ? { chapter } : {}) })
    const s = chapterScores({ a: rec('a', 1, 4, 'principles.1'), b: rec('b', 2, 7, 'principles.1'), c: rec('c', 3, 8) })
    expect(s).toEqual({ 'principles.1': { correct: 7, n: 8, at: 2 } })
  })
  it('has quiz topics for every Principles chapter', () => {
    for (let ch = 1; ch <= 86; ch++) expect(chapterTopics('principles', ch).length, `chapter ${ch}`).toBeGreaterThan(0)
  })
})
