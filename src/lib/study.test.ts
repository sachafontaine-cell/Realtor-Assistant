import { describe, expect, it } from 'vitest'
import { MATH_KINDS, mathQuestion, mathSet } from './math'
import { categoryMastery, dueWeak, passLikelihood, examWeights, readinessGate, weakTopics, WEAK } from './mastery'
import { allocate, selectMock, selectQuiz, selectReview } from './select'
import { SEED } from './seed'
import { CATEGORIES, TOPICS, topic } from './content'
import type { Attempt } from './model'
import { parseQuestion } from './questions'
import { parseName } from './audio'
import { speakable, speechParts } from './speech'
import { OUTLINES } from './outlines'
import { addDays } from './days'

const T = '2026-12-01'
let n = 0
const att = (t: string, correct: boolean, o: Partial<Attempt> = {}): Attempt => ({ id: `a${n++}`, q: `q${n}`, topic: t, cat: topic(t)!.cat, correct, sure: true, ms: 20000, session: 's1', mode: 'quiz', day: T, at: n, ...o })

describe('content', () => {
  it('weights add to 100 and every seed question has a known topic and one right answer', () => {
    expect(CATEGORIES.reduce((a, c) => a + c.weight, 0)).toBe(100)
    for (const q of SEED) {
      expect(topic(q.topic)).toBeTruthy()
      expect(q.options).toHaveLength(4)
      expect(new Set(q.options).size).toBe(4)
      expect(q.answer).toBeGreaterThanOrEqual(0)
      expect(q.answer).toBeLessThan(4)
    }
    for (const c of CATEGORIES) expect(SEED.filter((q) => q.cat === c.id).length).toBeGreaterThanOrEqual(5)
    expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length)
    // Every textbook reference points at a real chapter.
    for (const t of TOPICS) if (t.book) { expect(t.book[1]).toBeGreaterThanOrEqual(1); expect(t.book[1]).toBeLessThanOrEqual(OUTLINES[t.book[0]]!.chapters.length) }
    expect(TOPICS.filter((t) => !t.book).map((t) => t.id).sort()).toEqual(['own.prop19', 'own.taxes'])
  })
})

describe('DRE exam style', () => {
  it('every starter question reads like DRE’s samples', () => {
    for (const q of SEED) {
      expect(/[:?]$/.test(q.stem), q.stem).toBe(true)
      for (const o of q.options) {
        expect(o.endsWith('.'), o).toBe(true)
        expect(/all of the above|none of the above/i.test(o)).toBe(false)
      }
      // A colon stem is completed by each option, so options start in lower case (or a number).
      if (q.stem.endsWith(':')) for (const o of q.options) expect(/^([a-z$0-9]|[A-Z](?=[A-Z\s’'-])|Cal-Vet)/.test(o), o).toBe(true) // capitals only for names: B, FHA, CLTA
    }
  })
})

describe('math warm-up', () => {
  it('makes four distinct options with the right one marked, for many seeds', () => {
    for (const k of MATH_KINDS) for (let s = 1; s < 60; s++) {
      const q = mathQuestion(k, s)
      expect(new Set(q.options).size).toBe(4)
      expect(q.options[q.answer]).toBeTruthy()
      expect(q.explain).not.toContain('NaN')
    }
  })
  it('computes known answers', () => {
    // Cap rate: value = NOI / rate.
    const q = mathQuestion('cap', 7)
    const noi = Number(q.stem.match(/income of \$([\d,]+)/)![1].replace(/,/g, ''))
    const rate = Number(q.stem.match(/rate of ([\d.]+)%/)![1])
    expect(q.options[q.answer]).toBe('$' + Math.round(noi / (rate / 100)).toLocaleString('en-US') + '.')
  })
  it('is repeatable and puts weak calculation types first', () => {
    expect(mathSet(5).map((q) => q.id)).toEqual(mathSet(5).map((q) => q.id))
    expect(mathSet(5, ['math.proration'])[0].topic).toBe('math.proration')
    expect(mathSet(5)).toHaveLength(5)
  })
})

describe('weak topics', () => {
  it('a miss activates a topic; an unsure right answer counts as weak too', () => {
    expect(weakTopics([att('agency.dual', false)], T)[0].status).toBe('active')
    expect(weakTopics([att('agency.dual', true, { sure: false })], T)[0].status).toBe('active')
    expect(weakTopics([att('agency.dual', true)], T)).toHaveLength(0)
  })
  it('clears only after 4 of the last 5 right, across 2 sessions', () => {
    const one = [att('own.title', false), ...[1, 2, 3, 4, 5].map(() => att('own.title', true, { session: 's1' }))]
    expect(weakTopics(one, T)[0].status).toBe('active') // all in one session
    const two = [att('own.title', false), ...[1, 2, 3, 4, 5].map((i) => att('own.title', true, { session: i > 2 ? 's2' : 's1' }))]
    expect(weakTopics(two, T)[0].status).toBe('retired')
  })
  it('a cleared topic comes back after repeated misses', () => {
    const list = [att('own.title', false), ...[1, 2, 3, 4, 5].map((i) => att('own.title', true, { session: `s${i}` })), att('own.title', false, { session: 's6' }), att('own.title', false, { session: 's7' })]
    expect(weakTopics(list, T)[0].status).toBe('reactivated')
  })
  it('spaces reviews: a miss is due tomorrow; a streak waits longer', () => {
    const w = weakTopics([att('practice.trust', false)], T)[0]
    expect(w.nextReview).toBe(addDays(T, WEAK.intervals[0]))
    expect(dueWeak([w], T)).toHaveLength(0)
    expect(dueWeak([w], addDays(T, 1))).toHaveLength(1)
  })
  it('ranks by exam weight and explains why', () => {
    const ws = weakTopics([att('transfer.deeds', false), att('practice.trust', false)], addDays(T, 1))
    expect(ws[0].topic).toBe('practice.trust') // 25% of the exam vs 8%
    expect(ws[0].why).toContain('25% of the exam')
  })
})

describe('mastery and pass likelihood', () => {
  const many = (right: number, of: number) => CATEGORIES.flatMap((c) => {
    const t = TOPICS.find((x) => x.cat === c.id)!.id
    return Array.from({ length: of }, (_, i) => att(t, i < right))
  })
  it('reports insufficient evidence with few answers', () => {
    const l = passLikelihood(categoryMastery([att('agency.dual', true)]), examWeights(), 150, 70)
    expect(l.status).toBe('insufficient')
    expect(l.have).toBe(1)
  })
  it('strong answers give a high likelihood; weak ones a low one', () => {
    const strong = passLikelihood(categoryMastery(many(18, 20)), examWeights(), 150, 70)
    const weak = passLikelihood(categoryMastery(many(10, 20)), examWeights(), 150, 70)
    expect(strong.status).toBe('ok')
    expect(strong.p).toBeGreaterThan(0.9)
    expect(weak.p).toBeLessThan(0.2)
    expect(weak.blocking.length).toBeGreaterThan(0)
  })
  it('uses the test’s weights, not a plain average', () => {
    // Strong in financing only: a finance-heavy test looks better than the state exam.
    const list = [...many(12, 20).filter((a) => a.cat !== 'finance'), ...Array.from({ length: 20 }, () => att('finance.trustdeeds', true))]
    const cats = categoryMastery(list)
    const state = passLikelihood(cats, examWeights(), 150, 70)
    const fin = passLikelihood(cats, { finance: 60, value: 25, transfer: 10, contracts: 5 }, 100, 70)
    expect(fin.p).toBeGreaterThan(state.p)
  })
  it('the readiness gate wants timed mocks', () => {
    const cats = categoryMastery(many(19, 20))
    const exam = passLikelihood(cats, examWeights(), 150, 70)
    const g = readinessGate({ cats, exam, weak: [], mocks: [], target: 80, passPct: 70 })
    expect(g.find((x) => x.label.includes('mock'))!.ok).toBe(false)
    const g2 = readinessGate({ cats, exam, weak: [], mocks: [{ score: 0.85, at: 1 }, { score: 0.82, at: 2 }], target: 80, passPct: 70 })
    expect(g2.every((x) => x.ok)).toBe(true)
  })
})

describe('question selection', () => {
  it('allocates by weight', () => {
    const a = allocate({ practice: 25, agency: 17, own: 15, value: 14, contracts: 12, finance: 9, transfer: 8 }, 50)
    expect(a).toHaveLength(50)
    expect(a.filter((c) => c === 'practice').length).toBeGreaterThanOrEqual(12)
  })
  it('a quiz starts with due weak topics and still covers several categories', () => {
    const weak = weakTopics([att('agency.dual', false, { day: addDays(T, -1) })], T)
    const p = selectQuiz({ bank: SEED, attempts: [], weak, cats: categoryMastery([]), today: T, n: 15, seed: 3 })
    expect(p.questions).toHaveLength(15)
    expect(p.questions[0].topic).toBe('agency.dual')
    expect(new Set(p.questions.map((q) => q.cat)).size).toBeGreaterThanOrEqual(5)
    expect(new Set(p.questions.map((q) => q.id)).size).toBe(15)
  })
  it('avoids questions seen in the last days while others remain, and reports what ran short', () => {
    const seenAll = SEED.filter((q) => q.cat === 'transfer').map((q) => att(q.topic, true, { q: q.id }))
    const p = selectQuiz({ bank: SEED, attempts: seenAll, weak: [], cats: categoryMastery([]), today: T, n: 15, seed: 1, track: 'legal' })
    expect(p.short.some((t) => t.startsWith('transfer.'))).toBe(true)
  })
  it('review asks one question per due weak topic; a mock follows exam weights', () => {
    const weak = weakTopics([att('agency.dual', false, { day: addDays(T, -2) }), att('own.title', false, { day: addDays(T, -2) })], T)
    expect(selectReview({ bank: SEED, attempts: [], weak, today: T, seed: 1 }).questions.map((q) => q.topic).sort()).toEqual(['agency.dual', 'own.title'])
    expect(selectMock({ bank: SEED, attempts: [], today: T, seed: 1, n: 20 }).questions).toHaveLength(20)
    // A bigger mock than the bank can fill says which categories need more questions.
    const big = selectMock({ bank: SEED, attempts: [], today: T, seed: 1, n: 50 })
    expect(big.short).toContain('practice')
  })
})

describe('AI questions are checked before use', () => {
  const good = { topic: 'agency.dual', stem: 'Two agents of one brokerage represent both sides. This is:', options: ['Dual agency', 'Subagency', 'No agency', 'Illegal'], answer: 0, explain: 'One brokerage on both sides is dual agency.', why: ['', 'a', 'b', 'c'], tip: 'One brokerage, both sides.', difficulty: 2 }
  it('keeps a well-formed question', () => { expect(parseQuestion(good, ['agency.dual'])?.cat).toBe('agency') })
  it('allows DRE-style "all of the above" only as the last option', () => {
    expect(parseQuestion({ ...good, options: ['Dual agency', 'Subagency', 'No agency', 'All of the above'] }, ['agency.dual'])?.options[3]).toBe('All of the above.')
  })
  it('rejects bad shapes, unknown topics and filler options', () => {
    expect(parseQuestion({ ...good, topic: 'own.title' }, ['agency.dual'])).toBeNull()
    expect(parseQuestion({ ...good, options: ['a', 'b', 'c'] }, ['agency.dual'])).toBeNull()
    expect(parseQuestion({ ...good, answer: 4 }, ['agency.dual'])).toBeNull()
    expect(parseQuestion({ ...good, options: ['A', 'a', 'c', 'd'] }, ['agency.dual'])).toBeNull()
    expect(parseQuestion({ ...good, options: ['All of the above', 'Subagency', 'No agency', 'Dual agency'] }, ['agency.dual'])).toBeNull()
    expect(parseQuestion({ ...good, options: ['Dual agency', 'Subagency', 'Both a and b', 'No agency'] }, ['agency.dual'])).toBeNull()
    expect(parseQuestion('nope', ['agency.dual'])).toBeNull()
  })
})

describe('audio guide', () => {
  it('reads episode number, chapters and title from the file name', () => {
    expect(parseName('Principles 03 of 10 - Ch 19-26 - Prior occupant’s use, affliction and death.mp3')).toEqual({ n: 3, of: 10, from: 19, to: 26, title: 'Prior occupant’s use, affliction and death' })
    expect(parseName('my episode 7.mp3')).toMatchObject({ n: 7, title: 'my episode 7' })
  })
})

describe('reading aloud on the phone', () => {
  it('speaks acronyms, amounts and cross-references sensibly', () => {
    expect(speakable('The DRE fines $20,000 [See RPI Form 102] under §10176.')).toBe('The D R E fines 20,000 dollars under section 10176.')
    expect(speakable('Remember OLD CAR.')).toBe('Remember OLD CAR.')
  })
  it('reads the chapter title, the shown blocks, then the exam notes', () => {
    const parts = speechParts([{ k: 'page', page: 1 }, { k: 'h', text: 'Licensing' }, null, { k: 'p', runs: [['A license lasts four years.', 0]] }, { k: 'def', term: 'agent', runs: [['One who acts for another.', 0]] }],
      [{ id: 'x', cat: 'practice', name: 'Licensing', note: 'Renewal needs 45 hours.', since: 'Newer rule.' } as never], 1, 'Licensing')
    expect(parts.map((p) => p.text)).toEqual(['Chapter 1. Licensing.', 'Licensing.', 'A license lasts four years.', 'Agent: One who acts for another.', 'On the state exam: the app’s notes for this chapter.', 'Licensing. Renewal needs 45 hours.', 'Heads up: newer than your textbook. Newer rule.', 'End of chapter 1.'])
    expect(parts[2].i).toBe(3)
  })
})
