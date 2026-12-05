// The app's records. Everything lives on this phone (IndexedDB), with a JSON backup.
import type { Day } from './days'
import type { CatId } from './content'

export type CourseId = 'principles' | 'practice' | 'legal'
/** What a study block was for: one of the three courses, or exam prep after the coursework. */
export type Track = CourseId | 'prep'

export const COURSES: { id: CourseId; name: string; short: string }[] = [
  { id: 'principles', name: 'Real Estate Principles', short: 'Principles' },
  { id: 'practice', name: 'Real Estate Practice', short: 'Practice' },
  { id: 'legal', name: 'Legal Aspects of Real Estate', short: 'Legal Aspects' },
]
export const trackName = (t: Track) => (t === 'prep' ? 'Exam prep' : COURSES.find((c) => c.id === t)!.short)

export interface Settings {
  apiKey?: string
  geminiModel?: string
  /** Study minutes per weekday, Sunday first. */
  week: number[]
  /** Days with no study (vacations, family weekends). */
  daysOff: Day[]
  /** Exam-prep hours after the coursework (practice exams, review). */
  prepHours: number
  /** Book the state exam when the expected score reaches this (%), above the 70% legal pass. */
  readyTarget: number
  /** Settings version, for one-time changes of defaults (2: booking target 78%). */
  v?: number
  quizSize: number
  mockSize: number
}
export const defaultSettings = (): Settings => ({ week: [120, 210, 210, 210, 210, 210, 120], daysOff: [], prepHours: 24, readyTarget: 78, quizSize: 15, mockSize: 50, v: 2 })

export interface Profile {
  onboarded: boolean
  /** The first day of the plan. */
  startDay?: Day
  /** The last weekly review. */
  lastReview?: Day
}
export const defaultProfile = (): Profile => ({ onboarded: false })

export interface CourseRec {
  id: CourseId
  /** Enrollment starts the provider's minimum-days clock. */
  enrolledOn?: Day
  final: 'pending' | 'passed' | 'failed'
  finalOn?: Day
  finalScore?: number
  cert: boolean
  certOn?: Day
  /** Chapter titles from the course (when known); otherwise `chapterCount` numbered chapters. */
  chapters?: string[]
  chapterCount?: number
  /** Where you are in the chapter you're up to: printed page, and the reader's block index. */
  page?: number
  pos?: number
}
export const defaultCourses = (): Record<CourseId, CourseRec> =>
  Object.fromEntries(COURSES.map((c) => [c.id, { id: c.id, final: 'pending', cert: false }])) as Record<CourseId, CourseRec>

/** One block of study time. Two sessions on the same day are two records. */
export interface LogRec {
  id: string
  day: Day
  at: number
  minutes: number
  track: Track
  /** 'chapter': a chapter marked done (worth its share of the course hours). */
  how: 'chapter' | 'timer' | 'manual' | 'before'
}

export type AdminId = 'enroll' | 'bias' | 'livescan' | 'courses' | 'certs' | 'apply' | 'authorized' | 'booked' | 'exam' | 'license' | 'broker'
export interface AdminRec {
  status: 'todo' | 'done'
  /** When it was done. For "booked": the exam date. */
  on?: Day
}

/** A licensing or provider rule the plan depends on: stored with its source, never assumed timeless. */
export interface Fact {
  key: FactKey
  label: string
  value: number
  unit: 'days' | 'hours' | 'minutes' | 'questions' | '%'
  tier: 'official' | 'provider' | 'estimate'
  source: string
  url: string
  note?: string
  verifiedOn?: Day
  history: { value: number; on: Day; verifiedOn?: Day }[]
}
export type FactKey =
  | 'course.hours' | 'course.minDays' | 'course.finalGap' | 'course.finalHours'
  | 'exam.passPct' | 'exam.questions' | 'exam.minutes' | 'final.passPct' | 'final.questions'
  | 'admin.certDays' | 'admin.processingDays' | 'admin.scheduleDays' | 'admin.licenseDays'

export type MilestoneId = `hours:${CourseId}` | `final:${CourseId}` | 'coursesDone' | 'apply' | 'authorized' | 'studyReady' | 'exam' | 'license'

/** One locked version of the Master Plan. A new version only with your approval. */
export interface PlanVersion {
  id: string
  n: number
  at: number
  reason: string
  status: 'active' | 'superseded'
  startDay: Day
  /** Study minutes logged before the plan's first day. */
  baseDone: number
  inputs: { week: number[]; daysOff: Day[]; prepHours: number }
  /** Planned study minutes per day (finals not included). */
  daily: Record<Day, number>
  milestones: Partial<Record<MilestoneId, Day>>
}


/** A practice question (never a copy of a real exam or provider question bank). */
export interface Question {
  id: string
  topic: string
  cat: CatId
  stem: string
  options: string[]
  answer: number
  explain: string
  /** Why each wrong option is wrong (same order as options; empty for the right one). */
  why?: string[]
  /** One memorable distinction or example. */
  tip?: string
  difficulty: 1 | 2 | 3
  source: 'seed' | 'ai' | 'math'
  /** The AI that wrote it (and checked it). */
  model?: string
  /** Question style version: 2 = DRE exam style (Dec 2026). Older AI questions are retired. */
  style?: number
  at: number
}

/** One answer. "Not sure" answers count as weak even when right. */
export interface Attempt {
  id: string
  q: string
  topic: string
  cat: CatId
  correct: boolean
  sure: boolean
  ms: number
  session: string
  mode: 'review' | 'quiz' | 'math' | 'mock' | 'practice'
  timed?: boolean
  day: Day
  at: number
}

/** A study session: the steps you did and their results. */
export interface SessionRec {
  id: string
  day: Day
  at: number
  end?: number
  kind: 'daily' | 'mock' | 'practice'
  /** A chapter quiz: the chapter ("principles.4"). */
  chapter?: string
  studyMin: number
  review?: { n: number; correct: number }
  quiz?: { n: number; correct: number }
  math?: { n: number; correct: number }
  newWeak?: string[]
  cleared?: string[]
  prepLogged?: boolean
}
