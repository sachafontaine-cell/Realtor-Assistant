// The licensing and provider rules the plan uses, each with its source and the day it was last
// checked. Official DRE sources win over provider pages; estimates are labelled as such.
// Edit them in Licensing → Rules this plan uses (the old value is kept in the history).
import type { Day } from './days'
import type { Fact, FactKey } from './model'

const DRE_EXAM = 'https://dre.ca.gov/Examinees/TakingExam.html'
const DRE_CONTENT = 'https://dre.ca.gov/examinees/SalesExamContent.html'
const DRE_COMBO = 'https://dre.ca.gov/Examinees/ComboSales.html'
const DRE_TIMES = 'https://www.dre.ca.gov/licensees/CurrentTimeframes_ExamLicense.html'
const CSRE_TIME = 'https://reschool.com/?p=5155'
const CHECKED: Day = '2026-12-01'

type Seed = Omit<Fact, 'history'>
const SEEDS: Seed[] = [
  { key: 'course.hours', label: 'Hours per course', value: 45, unit: 'hours', tier: 'official', source: 'DRE: salesperson education (3 courses × 45 hours)', url: DRE_COMBO, verifiedOn: CHECKED },
  { key: 'course.minDays', label: 'Minimum days per course', value: 18, unit: 'days', tier: 'provider', source: 'California School of Real Estate: time to complete', url: CSRE_TIME, verifiedOn: CHECKED, note: 'DRE rule: a course can’t be finished in under 2½ weeks. Providers apply 18 days from enrollment. Confirm with Easy2Pass when you enroll.' },
  { key: 'course.finalGap', label: 'Minimum days between finals', value: 18, unit: 'days', tier: 'provider', source: 'Some providers space finals 2½ weeks apart (e.g. CE Shop)', url: CSRE_TIME, note: 'Kept at 18 to be safe. If Easy2Pass lets you take finals back to back, set this to 0: your dates move earlier.' },
  { key: 'course.finalHours', label: 'Course final (time to set aside)', value: 2, unit: 'hours', tier: 'estimate', source: 'Estimate until the Easy2Pass rules are loaded', url: 'https://reschool.com', note: 'Replace with Easy2Pass’s final-exam length.' },
  { key: 'exam.passPct', label: 'State exam: passing score', value: 70, unit: '%', tier: 'official', source: 'DRE: salesperson examination content', url: DRE_CONTENT, verifiedOn: CHECKED },
  { key: 'exam.questions', label: 'State exam: questions', value: 150, unit: 'questions', tier: 'official', source: 'DRE: taking the exam', url: DRE_EXAM, verifiedOn: CHECKED },
  { key: 'exam.minutes', label: 'State exam: time allowed', value: 180, unit: 'minutes', tier: 'official', source: 'DRE: taking the exam', url: DRE_EXAM, verifiedOn: CHECKED },
  { key: 'final.passPct', label: 'Course final: passing score', value: 70, unit: '%', tier: 'estimate', source: 'Estimate until the Easy2Pass rules are loaded', url: 'https://reschool.com', note: 'Used for the pass likelihood of each course final. Replace with Easy2Pass’s passing score.' },
  { key: 'final.questions', label: 'Course final: questions', value: 100, unit: 'questions', tier: 'estimate', source: 'Estimate until the Easy2Pass rules are loaded', url: 'https://reschool.com' },
  { key: 'admin.certDays', label: 'Certificate after a final', value: 3, unit: 'days', tier: 'estimate', source: 'Estimate until the Easy2Pass rules are loaded', url: 'https://reschool.com' },
  { key: 'admin.processingDays', label: 'DRE application processing', value: 14, unit: 'days', tier: 'estimate', source: 'DRE: current processing timeframes (updated weekly)', url: DRE_TIMES, note: 'A spring 2026 snapshot showed about 2 weeks. Check the page and update this number before you apply.' },
  { key: 'admin.scheduleDays', label: 'From approval to exam seat', value: 21, unit: 'days', tier: 'estimate', source: 'Estimate: exam seat availability', url: DRE_COMBO, note: 'Update once you see the dates offered in eLicensing.' },
  { key: 'admin.licenseDays', label: 'License after passing', value: 14, unit: 'days', tier: 'estimate', source: 'DRE: combined exam and license application', url: DRE_COMBO },
]

export const defaultFacts = (): Record<FactKey, Fact> =>
  Object.fromEntries(SEEDS.map((s) => [s.key, { ...s, history: [] }])) as unknown as Record<FactKey, Fact>

/** A new value (or a fresh check): the previous value goes into the history. */
export function updateFact(f: Fact, value: number, today: Day, verified: boolean): Fact {
  const changed = value !== f.value
  return {
    ...f,
    value,
    verifiedOn: verified ? today : changed ? undefined : f.verifiedOn,
    history: changed || verified ? [...f.history, { value: f.value, on: today, verifiedOn: f.verifiedOn }] : f.history,
  }
}

export const TIER_LABEL: Record<Fact['tier'], string> = { official: 'Official DRE', provider: 'Provider', estimate: 'Estimate' }
