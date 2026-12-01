// From your answers: weak topics (when they become weak, when they're cleared, when they come
// back), mastery per exam category, and the likelihood of passing each test. All recomputed from
// the answer log, so nothing can drift out of sync.
import { addDays, diffDays, type Day } from './days'
import { CATEGORIES, catWeight, topic as topicOf, type CatId } from './content'
import type { Attempt } from './model'

// ---------- Weak topics ----------

export type WeakStatus = 'active' | 'retired' | 'reactivated'
export interface WeakTopic {
  topic: string
  cat: CatId
  status: WeakStatus
  attempts: number
  correct: number
  /** Last five answers, oldest first (true = right and sure). */
  recent: boolean[]
  streak: number
  /** 0..1, recent answers count most. */
  mastery: number
  nextReview: Day
  priority: number
  why: string
  last: Day
}

/** Rules (all in one place). */
export const WEAK = {
  /** Cleared after this many right-and-sure answers among the last five… */
  clearRight: 4, clearOf: 5,
  /** …across at least this many sessions… */
  clearSessions: 2,
  /** …with mastery at least this high. */
  clearMastery: 0.75,
  /** Days until the next review after 0, 1, 2, 3, 4+ right answers in a row. */
  intervals: [1, 3, 7, 14, 30],
}

const value = (a: Attempt) => (a.correct ? (a.sure ? 1 : 0.6) : 0)
const ok = (a: Attempt) => a.correct && a.sure

/** Recency-weighted accuracy with a weak prior, so 2 answers don't look like 100%. */
export function masteryOf(list: Attempt[], decay = 0.8, prior = 1): { m: number; n: number } {
  let s = 0, w = 0, k = 1
  for (let i = list.length - 1; i >= 0 && i >= list.length - 12; i--, k *= decay) { s += k * value(list[i]); w += k }
  return { m: (s + 0.5 * prior) / (w + prior), n: w }
}

export function weakTopics(attempts: Attempt[], today: Day): WeakTopic[] {
  const by = new Map<string, Attempt[]>()
  for (const a of [...attempts].sort((x, y) => x.at - y.at)) { if (!by.has(a.topic)) by.set(a.topic, []); by.get(a.topic)!.push(a) }
  const out: WeakTopic[] = []
  for (const [t, list] of by) {
    let status: WeakStatus | null = null
    let streak = 0
    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      streak = ok(a) ? streak + 1 : 0
      const upto = list.slice(0, i + 1)
      const last = upto.slice(-WEAK.clearOf)
      if (!ok(a)) {
        if (status === null) status = 'active'
        else if (status === 'retired') {
          // One slip after clearing schedules a review; two misses in the last three bring it back.
          const misses = upto.slice(-3).filter((x) => !ok(x)).length
          if (misses >= 2) status = 'reactivated'
        }
      } else if (status === 'active' || status === 'reactivated') {
        const right = last.filter(ok).length
        const sessions = new Set(last.map((x) => x.session)).size
        if (last.length >= WEAK.clearOf && right >= WEAK.clearRight && sessions >= WEAK.clearSessions && masteryOf(upto).m >= WEAK.clearMastery) status = 'retired'
      }
    }
    if (!status) continue
    const lastA = list[list.length - 1]
    const { m } = masteryOf(list)
    const nextReview = addDays(lastA.day, WEAK.intervals[Math.min(streak, WEAK.intervals.length - 1)])
    const cat = topicOf(t)?.cat ?? lastA.cat
    const recent = list.slice(-5).map(ok)
    const unsure = list.slice(-5).filter((x) => x.correct && !x.sure).length
    const overdue = Math.max(0, diffDays(nextReview, today))
    // Priority: exam weight × error × due × confidence gap, each capped so none dominates.
    const due = nextReview <= today ? Math.min(2, 1.3 + overdue * 0.1) : 1
    const priority = status === 'retired' ? 0 : Math.round(100 * (catWeight(cat) / 0.25) * Math.max(0.1, 1 - m) * due * (1 + 0.1 * unsure)) / 100
    const misses = recent.filter((x) => !x).length
    const why = [`${Math.round(catWeight(cat) * 100)}% of the exam`, `${misses} of the last ${recent.length} missed or unsure`, nextReview <= today ? (overdue ? `review ${overdue} day${overdue === 1 ? '' : 's'} overdue` : 'review due today') : `next review ${nextReview.slice(5)}`].join(' · ')
    out.push({ topic: t, cat, status, attempts: list.length, correct: list.filter((x) => x.correct).length, recent, streak, mastery: m, nextReview, priority, why, last: lastA.day })
  }
  return out.sort((a, b) => b.priority - a.priority)
}

export const activeWeak = (w: WeakTopic[]) => w.filter((x) => x.status !== 'retired')
export const dueWeak = (w: WeakTopic[], today: Day) => activeWeak(w).filter((x) => x.nextReview <= today)

// ---------- Category mastery ----------

export interface CatMastery { cat: CatId; weight: number; m: number; n: number; v: number; attempts: number; trend: number }

/** Per category: recent accuracy (timed answers count a bit more), how much evidence, trend. */
export function categoryMastery(attempts: Attempt[]): CatMastery[] {
  return CATEGORIES.map((c) => {
    const list = attempts.filter((a) => a.cat === c.id).sort((a, b) => a.at - b.at).slice(-60)
    let s = 0, w = 0, k = 1
    for (let i = list.length - 1; i >= 0; i--, k *= 0.96) { const t = list[i].timed ? 1.2 : 1; s += k * t * value(list[i]); w += k * t }
    const prior = 2
    const m = (s + 0.5 * prior) / (w + prior)
    const v = (m * (1 - m)) / (w + prior + 1)
    const half = Math.floor(list.length / 2)
    const acc = (xs: Attempt[]) => (xs.length ? xs.filter((x) => x.correct).length / xs.length : 0)
    const trend = list.length >= 10 ? acc(list.slice(half)) - acc(list.slice(0, half)) : 0
    return { cat: c.id, weight: c.weight / 100, m, n: w, v, attempts: list.length, trend }
  })
}

// ---------- Pass likelihood ----------

export interface Likelihood {
  status: 'ok' | 'insufficient'
  /** Probability of passing, 0..1. */
  p: number
  /** Expected score, 0..1. */
  expected: number
  confidence: 'low' | 'medium' | 'high'
  have: number
  need: number
  /** Categories that most hold the score down. */
  blocking: CatId[]
}

const phi = (z: number) => {
  // Normal CDF (Abramowitz–Stegun 7.1.26).
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2)
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2)
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2
}

export const EVIDENCE = { minAnswers: 30, minPerMajorCat: 3, majorCat: 0.1 }

/**
 * Chance of reaching the passing score on a test of `questions` questions whose content is
 * split across categories by `weights` (percent). Uncertainty about your true level (few
 * answers) and the luck of which questions show up both widen the spread.
 */
export function passLikelihood(cats: CatMastery[], weights: Partial<Record<CatId, number>>, questions: number, passPct: number): Likelihood {
  const total = Object.values(weights).reduce((a, b) => a + (b ?? 0), 0) || 1
  const parts = cats.filter((c) => weights[c.cat]).map((c) => ({ ...c, w: weights[c.cat]! / total }))
  const have = parts.reduce((a, c) => a + c.attempts, 0)
  const thin = parts.filter((c) => c.w >= EVIDENCE.majorCat && c.attempts < EVIDENCE.minPerMajorCat)
  const expected = parts.reduce((a, c) => a + c.w * c.m, 0)
  const varE = parts.reduce((a, c) => a + c.w * c.w * c.v, 0)
  const varS = (expected * (1 - expected)) / Math.max(1, questions)
  const pass = passPct / 100
  const p = phi((expected - pass + 0.5 / questions) / Math.sqrt(varE + varS))
  const blocking = parts.filter((c) => c.m < pass + 0.05).sort((a, b) => b.w * (pass - b.m) - a.w * (pass - a.m)).slice(0, 3).map((c) => c.cat)
  const minPer = Math.min(...parts.filter((c) => c.w >= EVIDENCE.majorCat).map((c) => c.attempts))
  const confidence = have >= 150 && minPer >= 10 ? 'high' : have >= 60 && minPer >= 5 ? 'medium' : 'low'
  const status = have < EVIDENCE.minAnswers || thin.length ? 'insufficient' : 'ok'
  return { status, p, expected, confidence, have, need: EVIDENCE.minAnswers, blocking }
}

/** The four tests and their weights. */
export const examWeights = (): Partial<Record<CatId, number>> => Object.fromEntries(CATEGORIES.map((c) => [c.id, c.weight]))

// ---------- Readiness gate (when to book the state exam) ----------

export interface Gate { label: string; ok: boolean; detail: string }

export function readinessGate(o: { cats: CatMastery[]; exam: Likelihood; weak: WeakTopic[]; mocks: { score: number; at: number }[]; target: number; passPct: number }): Gate[] {
  const pass = o.passPct / 100, target = o.target / 100
  const low = o.cats.filter((c) => c.m < pass)
  const lastMocks = [...o.mocks].sort((a, b) => b.at - a.at).slice(0, 2)
  const highWeak = activeWeak(o.weak).filter((w) => w.priority >= 0.5)
  const thin = o.cats.filter((c) => c.attempts < 10)
  return [
    { label: `Expected score ≥ ${o.target}%`, ok: o.exam.status === 'ok' && o.exam.expected >= target, detail: o.exam.status === 'ok' ? `${Math.round(o.exam.expected * 100)}% now` : `${o.exam.have}/${o.exam.need} answers so far` },
    { label: `No category under ${o.passPct}%`, ok: o.exam.status === 'ok' && !low.length, detail: o.exam.status !== 'ok' ? 'Not enough data yet' : low.length ? low.map((c) => CATEGORIES.find((x) => x.id === c.cat)!.short).join(', ') : 'All above' },
    { label: 'High-priority weak topics under control', ok: highWeak.length <= 2, detail: `${highWeak.length} high-priority active` },
    { label: `Last 2 timed mock exams ≥ ${o.target}%`, ok: lastMocks.length >= 2 && lastMocks.every((m) => m.score >= target), detail: lastMocks.length ? lastMocks.map((m) => `${Math.round(m.score * 100)}%`).join(', ') : 'None yet' },
    { label: 'At least 10 answers in every category', ok: !thin.length, detail: thin.length ? `${thin.length} categories short` : 'Covered' },
  ]
}
