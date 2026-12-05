// The daily quiz: due weak-topic review → weighted quiz → math warm-up → recap (reading lives on Today).
// Chapter quizzes and mock exams use the same runner.
// While you study, the AI (if a key is set) writes fresh questions for topics that ran short.
import { attempts, bank, saveQuestions, saveSession, settings, today } from './data'
import { createStore, uid } from './store'
import { mathFor, mathSet } from './math'
import { categoryMastery, activeWeak, weakTopics } from './mastery'
import { selectMock, selectQuiz, selectReview } from './select'
import { generate } from './questions'
import { AiError } from './ai'
import { COURSE_WEIGHTS, TOPICS, topicsIn, type CatId } from './content'
import type { Question, SessionRec, Track } from './model'

export type Step = 'review' | 'study' | 'quiz' | 'math' | 'recap'
export interface Live {
  id: string
  kind: SessionRec['kind']
  steps: Step[]
  step: Step
  at: number
  track?: Track
  review: Question[]
  quiz: Question[]
  math: Question[]
  /** Weak topics (not cleared) when the session started, to show what changed. */
  weakBefore: string[]
  rec: SessionRec
  gen?: { busy: boolean; note: string }
  endsAt?: number
  topic?: string
  /** A title for the quiz ("Chapter 3 quiz"). */
  title?: string
}

const KEY = 'ai-realtor.live'
/** The session in progress, saved on the phone so closing the app (or opening the textbook) never loses your place. */
function loadLive(): Live | null {
  try {
    const x = typeof localStorage === 'undefined' ? null : JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return x && typeof x.id === 'string' && Array.isArray(x.steps) && x.rec ? { ...x, gen: undefined } : null
  } catch { return null }
}
export const live = createStore<Live | null>(loadLive())
live.subscribe(() => {
  try {
    if (typeof localStorage === 'undefined') return
    const l = live.get()
    if (l) localStorage.setItem(KEY, JSON.stringify({ ...l, gen: undefined })); else localStorage.removeItem(KEY)
  } catch { /* storage full or blocked: the session just won't resume */ }
})
const seed = () => Math.floor(Math.random() * 1e9)

function setGen(busy: boolean, note: string) { const l = live.get(); if (l) live.set({ ...l, gen: { busy, note } }) }

/** Asks the AI for more questions on the topics that ran short (in the background). */
export async function topUp(topics: string[], count = 6): Promise<number> {
  if (!settings.get().apiKey || !topics.length) return 0
  setGen(true, `Writing ${count} new practice questions…`)
  try {
    const r = await generate(topics, count)
    saveQuestions(r.kept)
    setGen(false, r.kept.length ? `Added ${r.kept.length} new checked question${r.kept.length === 1 ? '' : 's'}${r.rejected ? ` (${r.rejected} failed the check)` : ''}.` : 'No new question passed the check this time; using the bank.')
    return r.kept.length
  } catch (e) {
    setGen(false, `No new questions (${e instanceof AiError ? e.message : 'AI error'}); using the bank.`)
    return 0
  }
}

/** Starts today's session. */
export function startDaily(track?: Track) {
  const day = today.get()
  const list = attempts.get()
  const weak = weakTopics(list, day)
  const s = seed()
  const review = selectReview({ bank: bank(), attempts: list, weak, today: day, seed: s })
  const preview = selectQuiz({ bank: bank(), attempts: list, weak, cats: categoryMastery(list), today: day, track, n: settings.get().quizSize, seed: s, exclude: new Set(review.questions.map((q) => q.id)) })
  const steps: Step[] = [...(review.questions.length ? (['review'] as const) : []), 'quiz', 'math', 'recap']
  const rec: SessionRec = { id: uid(), day, at: Date.now(), kind: 'daily', studyMin: 0 }
  live.set({ id: rec.id, kind: 'daily', steps, step: steps[0], at: rec.at, track, review: review.questions, quiz: [], math: [], weakBefore: activeWeak(weak).map((w) => w.topic), rec })
  if (steps[0] === 'quiz') buildQuiz()
  const short = [...new Set([...review.short, ...preview.short])]
  void topUp((short.length ? short : thinnest(track)).slice(0, 4))
}

/** The topics with the fewest questions in the bank, favoring the course you're on now. */
export function thinnest(track?: Track, n = 3): string[] {
  const count = new Map<string, number>()
  for (const q of bank()) count.set(q.topic, (count.get(q.topic) ?? 0) + 1)
  const course = track && track !== 'prep' ? COURSE_WEIGHTS[track] : undefined
  return TOPICS.filter((t) => !t.id.startsWith('math.'))
    .map((t) => ({ t: t.id, score: (count.get(t.id) ?? 0) - (course?.[t.cat] ?? 0) / 10 }))
    .sort((a, b) => a.score - b.score).slice(0, n).map((x) => x.t)
}

/** Quiz questions are picked when the quiz starts, so questions written meanwhile are included. */
export function buildQuiz() {
  const l = live.get()
  if (!l) return
  const day = today.get()
  const list = attempts.get()
  const weak = weakTopics(list, day)
  const pick = selectQuiz({ bank: bank(), attempts: list, weak, cats: categoryMastery(list), today: day, track: l.track, n: settings.get().quizSize, seed: seed(), exclude: new Set(l.review.map((q) => q.id)), reviewSlots: l.review.length ? 2 : undefined })
  const math = mathSet(seed(), activeWeak(weak).map((w) => w.topic))
  live.set({ ...l, quiz: pick.questions, math })
  // Keep the bank growing for tomorrow.
  if (pick.short.length) void topUp(pick.short.slice(0, 4))
}

export function goStep(step: Step) {
  const l = live.get()
  if (!l) return
  if (step === 'quiz' && !l.quiz.length) buildQuiz()
  live.set({ ...live.get()!, step })
}
export function nextStep() {
  const l = live.get()
  if (!l) return
  const i = l.steps.indexOf(l.step)
  goStep(l.steps[Math.min(l.steps.length - 1, i + 1)])
}

export function patchRec(patch: Partial<SessionRec>) {
  const l = live.get()
  if (!l) return
  const rec = { ...l.rec, ...patch }
  live.set({ ...l, rec })
  saveSession(rec)
}

/** A timed mock exam: official weights, 1.2 minutes a question (the state exam's pace). */
export function startMock(n = settings.get().mockSize) {
  const day = today.get()
  const pick = selectMock({ bank: bank(), attempts: attempts.get(), today: day, seed: seed(), n })
  const rec: SessionRec = { id: uid(), day, at: Date.now(), kind: 'mock', studyMin: 0 }
  live.set({ id: rec.id, kind: 'mock', steps: ['quiz', 'recap'], step: 'quiz', at: rec.at, review: [], quiz: pick.questions, math: [], weakBefore: [], rec, endsAt: Date.now() + Math.round(pick.questions.length * 1.2 * 60000),
    ...(pick.questions.length < n ? { gen: { busy: false, note: `Only ${pick.questions.length} questions are available for a ${n}-question mock${settings.get().apiKey ? ': more are being written for next time.' : '. Add an AI key in Settings for full-size mocks.'}` } } : {}) })
  saveSession(rec)
  if (pick.short.length) void topUp(pick.short.flatMap((c) => topicsIn(c as CatId).map((t) => t.id).filter((t) => !t.startsWith('math.'))).slice(0, 4))
}

/** A quiz on a chapter just read: up to `n` questions on its exam topics (more are written first if the bank is thin). */
export async function startChapterQuiz(title: string, topics: string[], n = 8, chapter?: string): Promise<boolean> {
  const words = topics.filter((t) => !t.startsWith('math.'))
  const sums = topics.filter((t) => t.startsWith('math.'))
  const pick = () => [...bank().filter((q) => words.includes(q.topic)), ...sums.flatMap((t, i) => mathFor(t, seed() + i, 2))]
  let pool = pick()
  if (pool.length < 5 && words.length && settings.get().apiKey) { await topUp(words.slice(0, 4), 8); pool = pick() }
  if (!pool.length) return false
  const day = today.get()
  const rec: SessionRec = { id: uid(), day, at: Date.now(), kind: 'practice', studyMin: 0, ...(chapter ? { chapter } : {}) }
  const weakBefore = activeWeak(weakTopics(attempts.get(), day)).map((w) => w.topic)
  live.set({ id: rec.id, kind: 'practice', steps: ['quiz', 'recap'], step: 'quiz', at: rec.at, review: [], quiz: [...pool].sort(() => Math.random() - 0.5).slice(0, n), math: [], weakBefore, rec, topic: topics[0], title })
  return true
}

/** Five questions on one topic (Progress → Practice now). */
export function startPractice(topicId: string) {
  const day = today.get()
  const pool = bank().filter((q) => q.topic === topicId)
  const math = topicId.startsWith('math.')
  const qs = math ? mathFor(topicId, seed()) : [...pool].sort(() => Math.random() - 0.5).slice(0, 5)
  const rec: SessionRec = { id: uid(), day, at: Date.now(), kind: 'practice', studyMin: 0 }
  const weakBefore = activeWeak(weakTopics(attempts.get(), day)).map((w) => w.topic)
  live.set({ id: rec.id, kind: 'practice', steps: ['quiz', 'recap'], step: 'quiz', at: rec.at, review: [], quiz: qs, math: [], weakBefore, rec, topic: topicId })
  if (!math && pool.length < 8) void topUp([topicId], 5)
}
