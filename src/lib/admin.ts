// Licensing as a dependency chain, not a checklist: each step shows what it waits on, its
// planned date and one exact next action. Steps tied to the courses are read from the courses.
import { addDays, type Day } from './days'
import { COURSES, type AdminId, type AdminRec, type CourseId, type CourseRec, type Fact, type FactKey } from './model'
import type { Projection } from './schedule'

export interface Step {
  id: AdminId
  title: string
  deps: AdminId[]
  action: string
  url?: string
  urlLabel?: string
  /** Read from the courses, not ticked by hand. */
  auto?: boolean
  /** "Booked" asks for the exam date, not the day it was done. */
  dateLabel?: string
  /** How hard it is: "Guaranteed pass", "Optional"… shown next to the title. */
  effort?: string
  factKeys?: FactKey[]
}

export const STEPS: Step[] = [
  { id: 'enroll', title: 'Enroll in the 3 courses', deps: [], auto: true, factKeys: ['course.minDays'],
    action: 'Buy the Easy2Pass salesperson package (Principles, Practice, Legal Aspects) and start all three the same day: each course’s minimum-days clock starts at enrollment.',
    url: 'https://reschool.com', urlLabel: 'Easy2Pass' },
  { id: 'bias', title: 'Implicit Bias & Fair Housing module', deps: ['enroll'], effort: 'Guaranteed pass · ~20 min',
    action: 'Guaranteed pass: a wrong answer just lets you try again. Skim it: 1) Easy2Pass account → Implicit Bias and Fair Housing Game, sign in with your name. 2) Skip the Implicit Bias reading (not required). 3) Tap ACCESS FOR ALL and click through the short videos. 4) Answer each question; if wrong, pick another. Done in about 15–20 minutes. The school then opens the Practice final within 1–2 business days, so do it early.',
    url: 'https://www.easy2pass.com/', urlLabel: 'Easy2Pass' },
  { id: 'courses', title: 'Pass the 3 course finals', deps: ['enroll'], auto: true, effort: 'Open book · 60% · 2 tries', factKeys: ['course.hours', 'course.finalGap', 'course.finalHours'],
    action: 'Take each final as soon as it opens (Principles first; day 18, 36, 54 from enrollment). Sign in with your LEGAL name, as it must appear on the certificate. Timed 2½ hours, no pausing; 100 questions; 60% to pass; open book (use the PDF’s search). One retake if you fail.' },
  { id: 'certs', title: 'Get the 3 completion certificates', deps: ['courses'], auto: true, factKeys: ['admin.certDays'],
    action: 'Right after passing, tap PRINT and save the certificate as a PDF (turn off headers and footers). Keep it with your license papers; you upload all three when you apply.' },
  { id: 'livescan', title: 'Live Scan fingerprints', deps: ['certs'],
    action: 'The week you apply (DRE: at the time you submit the application or after): print form RE 237, take it with photo ID to a Live Scan site, pay the $49 DRE fee plus the site’s own fee, and keep your copy for the application.',
    url: 'https://www.dre.ca.gov/files/pdf/forms/re237.pdf', urlLabel: 'Form RE 237' },
  { id: 'apply', title: 'Submit the exam + license application (RE 435)', deps: ['certs', 'livescan'],
    action: 'Apply online in DRE eLicensing (Apply for your exam/license) with the 3 certificates, your RE 237 copy and the fee. When it asks for a certificate number, enter the CalDRE approval number printed on each certificate.',
    url: 'https://dre.ca.gov/Examinees/ComboSales.html', urlLabel: 'DRE: combined application' },
  { id: 'authorized', title: 'DRE approves the application', deps: ['apply'], factKeys: ['admin.processingDays'],
    action: 'Watch your email and eLicensing. Once a week, compare DRE’s posted processing date with your filing date.',
    url: 'https://www.dre.ca.gov/licensees/CurrentTimeframes_ExamLicense.html', urlLabel: 'DRE processing times' },
  { id: 'booked', title: 'Book the state exam', deps: ['authorized'], dateLabel: 'Exam date', factKeys: ['admin.scheduleDays'],
    action: 'Schedule in eLicensing the day you’re approved: take the first seat on or after your readiness date.' },
  { id: 'exam', title: 'Pass the state exam', deps: ['booked'], factKeys: ['exam.passPct', 'exam.questions', 'exam.minutes'],
    action: 'Bring photo ID; arrive early. 150 questions, 3 hours, 70% to pass.',
    url: 'https://dre.ca.gov/Examinees/TakingExam.html', urlLabel: 'DRE: taking the exam' },
  { id: 'license', title: 'License issued', deps: ['exam'], factKeys: ['admin.licenseDays'],
    action: 'With the combined application, DRE issues the license after you pass. Check eLicensing and save the license.' },
  { id: 'broker', title: 'Join Premier Realty Associates', deps: ['license'],
    action: 'Ask Premier Realty to certify you as its salesperson in eLicensing. You can’t act as an agent until a broker employs you.' },
]

export interface StepState { step: Step; done: boolean; on?: Day; ready: boolean; planned?: Day }

/** Status of every step: done, ready to do now (all it waits on is done), or waiting. */
export function steps(admin: Partial<Record<AdminId, AdminRec>>, courses: Record<CourseId, CourseRec>, p?: Projection): StepState[] {
  const list = COURSES.map((c) => courses[c.id])
  const auto: Partial<Record<AdminId, { done: boolean; on?: Day }>> = {
    enroll: { done: list.every((c) => c.enrolledOn), on: list.map((c) => c.enrolledOn).filter(Boolean).sort().at(-1) },
    courses: { done: list.every((c) => c.final === 'passed'), on: list.map((c) => c.finalOn).filter(Boolean).sort().at(-1) },
    certs: { done: list.every((c) => c.cert), on: list.map((c) => c.certOn).filter(Boolean).sort().at(-1) },
  }
  const planned: Partial<Record<AdminId, Day | undefined>> = p ? {
    bias: addDays(p.eligible.practice, -3), livescan: p.apply, courses: p.coursesDone, certs: p.certs, apply: p.apply, authorized: p.authorized, booked: p.exam, exam: p.exam, license: p.license, broker: p.license,
  } : {}
  const state = new Map<AdminId, { done: boolean; on?: Day }>()
  for (const s of STEPS) {
    const a = auto[s.id] ?? { done: admin[s.id]?.status === 'done', on: admin[s.id]?.on }
    state.set(s.id, a)
  }
  return STEPS.map((s) => {
    const st = state.get(s.id)!
    return { step: s, done: st.done, on: st.on, ready: !st.done && s.deps.every((d) => state.get(d)!.done), planned: planned[s.id] }
  })
}

/** The one step to do now: the first that's ready. */
export function nextStep(list: StepState[]): StepState | undefined {
  return list.find((s) => s.ready)
}

export const factList = (facts: Record<FactKey, Fact>, keys: FactKey[] = []) => keys.map((k) => facts[k])
