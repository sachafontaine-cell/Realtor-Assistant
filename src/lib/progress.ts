// Progress in chapters, not hours: where you are on the path, each chapter quiz's score, and
// whether you're on track (chapters ahead or behind the locked plan).
import { COURSES, type CourseId, type CourseRec, type PlanVersion, type SessionRec } from './model'
import { chapterCount, chaptersDone, position } from './chapters'
import { CHAPTER_TOPICS } from './picks'
import { TOPICS } from './content'
import { courseworkMin, plannedThrough, totalMinutes, type State } from './plan'
import { addDays, type Day } from './days'

/** The exam topics a chapter's quiz covers (empty: no quiz for that chapter yet). */
export const chapterTopics = (course: CourseId, ch: number): string[] =>
  CHAPTER_TOPICS[`${course}.${ch}`] ?? TOPICS.filter((t) => t.book?.[0] === course && t.book[1] === ch && !t.id.startsWith('math.')).map((t) => t.id)

export interface Score { correct: number; n: number; at: number }
/** The latest quiz score of each chapter ("principles.4" → 7/8). */
export function chapterScores(sessions: Record<string, SessionRec>): Record<string, Score> {
  const out: Record<string, Score> = {}
  for (const s of Object.values(sessions)) {
    if (!s.chapter || !s.quiz?.n) continue
    if (!out[s.chapter] || out[s.chapter].at < s.at) out[s.chapter] = { correct: s.quiz.correct, n: s.quiz.n, at: s.at }
  }
  return out
}

/** Chapters done across the three courses in study order after `minutes` of coursework. */
export function chaptersAt(courses: Record<CourseId, CourseRec>, minutes: number, courseMin: number): number {
  let left = Math.max(0, minutes), n = 0
  for (const c of COURSES) {
    if (left <= 0) break
    const m = Math.min(courseMin, left)
    n += Math.min(chapterCount(courses[c.id]), Math.floor(position(courses[c.id], m + 0.5, courseMin) + 1e-9))
    left -= courseMin
  }
  return n
}

/** Where you're up to: the course you're reading and its next chapter (undefined once all coursework is done). */
export function current(s: Pick<State, 'courses' | 'logs' | 'facts'>): { course: CourseId; done: number; n: number } | undefined {
  const courseMin = s.facts['course.hours'].value * 60
  for (const c of COURSES) {
    const r = s.courses[c.id]
    const done = chaptersDone(s.logs, r, courseMin)
    const n = chapterCount(r)
    if (done < n) return { course: c.id, done, n }
  }
  return undefined
}

export interface Status { ahead: number; text: string }
/**
 * On track, or chapters ahead / behind the locked plan (during the coursework): behind when you
 * haven't reached where the plan had you by last night; ahead once you pass where it has you by tonight.
 */
export function status(s: State, plan: PlanVersion | undefined, today: Day): Status | undefined {
  if (!plan) return undefined
  const courseMin = s.facts['course.hours'].value * 60
  if (courseworkMin(s) >= courseMin * COURSES.length) return undefined
  const at = (m: number) => chaptersAt(s.courses, m, courseMin)
  const done = at(totalMinutes(s.logs))
  const lastNight = at(plannedThrough(plan, addDays(today, -1)))
  const tonight = at(plannedThrough(plan, today))
  const ahead = done < lastNight ? done - lastNight : done > tonight ? done - tonight : 0
  const n = Math.abs(ahead)
  return { ahead, text: !ahead ? 'On track' : `${n} chapter${n === 1 ? '' : 's'} ${ahead > 0 ? 'ahead' : 'behind'}` }
}
