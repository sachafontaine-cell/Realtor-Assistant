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
const E2P = 'https://www.easy2pass.com/'
const E2P_FAQ = 'https://www.easy2pass.com/frequently-asked-questions/'
const HANDOUT: Day = '2026-12-04'

type Seed = Omit<Fact, 'history'>
const SEEDS: Seed[] = [
  { key: 'course.hours', label: 'Reading time per course', value: 20, unit: 'hours', tier: 'estimate', source: 'Your target: skim each course (headings, key terms, definitions, chapter summaries), enough to pass the open-book final comfortably (60% needed, 2 tries). The school’s advice: read just enough for the final and save your effort for the state exam.', url: E2P, verifiedOn: HANDOUT, note: 'DRE calls each course 45 hours, but nobody checks reading time: only the final counts. Raise this if practice finals feel tight.' },
  { key: 'course.minDays', label: 'Minimum days per course', value: 18, unit: 'days', tier: 'provider', source: 'Easy2Pass: open-book finals after each 18 days', url: E2P, verifiedOn: CHECKED, note: 'Easy2Pass: “as little as 2½ weeks each course (× 3 courses) equaling 7½ weeks total.” DRE’s rule: no course in under 2½ weeks.' },
  { key: 'course.finalGap', label: 'Each next final unlocks after', value: 18, unit: 'days', tier: 'provider', source: 'Easy2Pass course instructions: finals unlock 18 days apart from enrollment (day 18, 36, 54)', url: E2P_FAQ, verifiedOn: HANDOUT, note: 'Counted from enrollment, not from your last final: once 54 days have passed, all three finals are open. Principles first; your Easy2Pass account shows each activation date.' },
  { key: 'course.finalHours', label: 'Course final (time limit)', value: 2.5, unit: 'hours', tier: 'provider', source: 'Easy2Pass course instructions: each final is timed, 2½ hours, no pausing', url: E2P, verifiedOn: HANDOUT },
  { key: 'exam.passPct', label: 'State exam: passing score', value: 70, unit: '%', tier: 'official', source: 'DRE: salesperson examination content', url: DRE_CONTENT, verifiedOn: CHECKED },
  { key: 'exam.questions', label: 'State exam: questions', value: 150, unit: 'questions', tier: 'official', source: 'DRE: taking the exam', url: DRE_EXAM, verifiedOn: CHECKED },
  { key: 'exam.minutes', label: 'State exam: time allowed', value: 180, unit: 'minutes', tier: 'official', source: 'DRE: taking the exam', url: DRE_EXAM, verifiedOn: CHECKED },
  { key: 'final.passPct', label: 'Course final: passing score', value: 60, unit: '%', tier: 'provider', source: 'Easy2Pass: open-book final, pass with 60% or higher', url: E2P, verifiedOn: CHECKED },
  { key: 'final.questions', label: 'Course final: questions', value: 100, unit: 'questions', tier: 'provider', source: 'Easy2Pass: 100 multiple-choice questions', url: E2P, verifiedOn: CHECKED },
  { key: 'admin.certDays', label: 'Certificate after a final', value: 0, unit: 'days', tier: 'provider', source: 'Easy2Pass: certificate downloadable right after passing', url: E2P, verifiedOn: CHECKED },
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
