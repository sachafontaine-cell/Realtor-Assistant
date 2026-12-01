// Which questions to ask. Weak topics that are due come first, then a mix weighted by the exam
// (and toward the course you're on now), favoring categories where you're weaker, without
// letting weak-topic drilling crowd out broad coverage. Questions seen in the last few days are
// avoided while there are others.
import { CATEGORIES, COURSE_WEIGHTS, topicsIn, type CatId } from './content'
import { addDays, type Day } from './days'
import { rng } from './math'
import type { Attempt, Question, Track } from './model'
import { dueWeak, type CatMastery, type WeakTopic } from './mastery'

const FRESH_DAYS = 3

export interface Pick { questions: Question[]; /** Topics that ran out of fresh questions (ask the AI for more). */ short: string[] }

function lastSeen(attempts: Attempt[]) {
  const m = new Map<string, Day>()
  for (const a of attempts) if ((m.get(a.q) ?? '') < a.day) m.set(a.q, a.day)
  return m
}

/** The best question for a topic or a category: never asked, then not seen lately, then oldest. */
function best(pool: Question[], seen: Map<string, Day>, today: Day, taken: Set<string>, r: ReturnType<typeof rng>): { q?: Question; fresh: boolean } {
  const avail = pool.filter((q) => !taken.has(q.id))
  if (!avail.length) return { fresh: false }
  const never = avail.filter((q) => !seen.has(q.id))
  if (never.length) return { q: never[Math.floor(r.next() * never.length)], fresh: true }
  const cutoff = addDays(today, -FRESH_DAYS)
  const old = avail.filter((q) => seen.get(q.id)! < cutoff).sort((a, b) => (seen.get(a.id)! < seen.get(b.id)! ? -1 : 1))
  if (old.length) return { q: old[0], fresh: true }
  return { q: [...avail].sort((a, b) => (seen.get(a.id)! < seen.get(b.id)! ? -1 : 1))[0], fresh: false }
}

/** Categories drawn in proportion to the weights, most-needed first (largest remainder). */
export function allocate(weights: Partial<Record<CatId, number>>, n: number): CatId[] {
  const total = Object.values(weights).reduce((a, b) => a + (b ?? 0), 0) || 1
  const exact = Object.entries(weights).map(([c, w]) => ({ c: c as CatId, x: ((w ?? 0) / total) * n }))
  const out: CatId[] = []
  for (const e of exact) for (let i = 0; i < Math.floor(e.x); i++) out.push(e.c)
  for (const e of [...exact].sort((a, b) => (b.x % 1) - (a.x % 1))) { if (out.length >= n) break; out.push(e.c) }
  return out
}

export function selectQuiz(o: { bank: Question[]; attempts: Attempt[]; weak: WeakTopic[]; cats: CatMastery[]; today: Day; track?: Track; n?: number; seed: number; reviewSlots?: number; exclude?: Set<string> }): Pick {
  const n = o.n ?? 15
  const r = rng(o.seed)
  const seen = lastSeen(o.attempts)
  const taken = new Set<string>(o.exclude ?? [])
  const short = new Set<string>()
  const out: Question[] = []
  const bank = o.bank.filter((q) => q.source !== 'math')
  const add = (pool: Question[], need: string) => {
    const b = best(pool, seen, o.today, taken, r)
    if (!b.fresh) short.add(need)
    if (b.q) { out.push(b.q); taken.add(b.q.id) }
  }
  // 1. Due weak topics (at most a third of the quiz).
  for (const w of dueWeak(o.weak, o.today).slice(0, o.reviewSlots ?? Math.floor(n / 3))) add(bank.filter((q) => q.topic === w.topic), w.topic)
  // 2. The rest: exam weights, nudged toward the current course and toward weaker categories.
  const course = o.track && o.track !== 'prep' ? COURSE_WEIGHTS[o.track] : undefined
  const mastery = Object.fromEntries(o.cats.map((c) => [c.cat, c.m]))
  const weights: Partial<Record<CatId, number>> = {}
  for (const c of CATEGORIES) weights[c.id] = (c.weight * 0.6 + (course?.[c.id] ?? 0) * (course ? 0.4 : 0)) * (1.3 - (mastery[c.id] ?? 0.5))
  for (const cat of allocate(weights, n - out.length).sort(() => r.next() - 0.5)) {
    const pool = bank.filter((q) => q.cat === cat)
    const b = best(pool, seen, o.today, taken, r)
    if (!b.fresh) for (const t of topicsIn(cat)) if (!t.id.startsWith('math.')) short.add(t.id)
    if (b.q) { out.push(b.q); taken.add(b.q.id) }
  }
  return { questions: out, short: [...short] }
}

/** Weak-topic review: one question per due weak topic, up to `max`. */
export function selectReview(o: { bank: Question[]; attempts: Attempt[]; weak: WeakTopic[]; today: Day; seed: number; max?: number }): Pick {
  const r = rng(o.seed)
  const seen = lastSeen(o.attempts)
  const taken = new Set<string>()
  const out: Question[] = []
  const short: string[] = []
  for (const w of dueWeak(o.weak, o.today).slice(0, o.max ?? 5)) {
    const b = best(o.bank.filter((q) => q.topic === w.topic && q.source !== 'math'), seen, o.today, taken, r)
    if (!b.fresh) short.push(w.topic)
    if (b.q) { out.push(b.q); taken.add(b.q.id) }
  }
  return { questions: out, short }
}

/** A mock exam: the official category weights exactly, no course nudging. */
export function selectMock(o: { bank: Question[]; attempts: Attempt[]; today: Day; seed: number; n: number }): Pick {
  const r = rng(o.seed)
  const seen = lastSeen(o.attempts)
  const taken = new Set<string>()
  const out: Question[] = []
  const short = new Set<string>()
  for (const cat of allocate(Object.fromEntries(CATEGORIES.map((c) => [c.id, c.weight])), o.n)) {
    const b = best(o.bank.filter((q) => q.cat === cat && q.source !== 'math'), seen, o.today, taken, r)
    if (!b.fresh) short.add(cat)
    if (b.q) { out.push(b.q); taken.add(b.q.id) }
  }
  return { questions: out.sort(() => r.next() - 0.5), short: [...short] }
}
