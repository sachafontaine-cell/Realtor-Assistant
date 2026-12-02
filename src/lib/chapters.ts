// Coursework is tracked in chapters, not minutes: mark a chapter done and the plan counts its
// share of the course's 45 hours. Each day's target is the chapter to reach to stay on the plan.
import type { Block } from './schedule'
import type { CourseId, CourseRec, LogRec } from './model'

/** Until the real chapter list is entered (Plan → Courses), a course counts as this many chapters. */
export const DEFAULT_CHAPTERS = 15

export const chapterCount = (c: CourseRec) => c.chapters?.length || c.chapterCount || DEFAULT_CHAPTERS
export const perChapter = (c: CourseRec, courseMin: number) => courseMin / chapterCount(c)
const minutesFor = (logs: LogRec[], id: CourseId) => logs.filter((l) => l.track === id).reduce((s, l) => s + l.minutes, 0)

/** Chapters finished in a course (all of them once its final is passed). */
export function chaptersDone(logs: LogRec[], c: CourseRec, courseMin: number): number {
  const n = chapterCount(c)
  if (c.final === 'passed') return n
  return Math.max(0, Math.min(n, Math.floor(minutesFor(logs, c.id) / perChapter(c, courseMin) + 1e-6)))
}

export const chapterLabel = (c: CourseRec, i: number) => (c.chapters?.[i - 1] ? `Ch. ${i}: ${c.chapters[i - 1]}` : `Chapter ${i}`)
/** The same, inside a sentence: "chapter 4: Agency". */
const inline = (c: CourseRec, i: number) => (c.chapters?.[i - 1] ? `chapter ${i}: ${c.chapters[i - 1]}` : `chapter ${i}`)

export interface Target {
  course: CourseId
  /** Chapters done so far. */
  done: number
  /** Where you should be by the end of today, in chapters (2.5 = halfway through chapter 3). */
  to: number
  n: number
}

/** Today's reading targets, from the plan's remaining blocks for today. */
export function targets(blocks: Block[], courses: Record<CourseId, CourseRec>, logs: LogRec[], courseMin: number): Target[] {
  const out: Target[] = []
  for (const b of blocks) {
    if (b.track === 'final' || b.track === 'prep') continue
    const c = courses[b.track]
    const per = perChapter(c, courseMin)
    const n = chapterCount(c)
    out.push({ course: c.id, done: chaptersDone(logs, c, courseMin), to: Math.min(n, (minutesFor(logs, c.id) + b.minutes) / per), n })
  }
  return out
}

/** "Finish chapter 4 and start chapter 5", "Read about half of chapter 3". */
export function targetText(t: Target, c: CourseRec): string {
  const whole = Math.floor(t.to + 1e-6)
  const frac = t.to - whole
  if (whole > t.done) {
    const finish = whole - t.done > 1 ? `Finish chapters ${t.done + 1}–${whole}` : `Finish ${inline(c, whole)}`
    return frac >= 0.25 && whole < t.n ? `${finish}, then start chapter ${whole + 1}` : finish
  }
  const part = frac >= 0.75 ? 'most' : frac >= 0.4 ? 'about half' : 'about a third'
  return `Read ${part} of ${inline(c, t.done + 1)}`
}
