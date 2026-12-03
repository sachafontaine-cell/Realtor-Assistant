import { describe, expect, it } from 'vitest'
import { bookSpot, chapterLabel, chaptersDone, chapterWeights, minutesThrough, targets, targetText } from './chapters'
import { courses, logs, setChaptersDone, today } from './data'
import type { CourseRec, LogRec } from './model'

// A course with chapter titles typed in by hand: 15 equal chapters (3 h each).
const C: CourseRec = { id: 'legal', final: 'pending', cert: false, chapters: Array.from({ length: 15 }, (_, i) => `Topic ${i + 1}`) }
const log = (minutes: number): LogRec => ({ id: String(Math.random()), day: '2026-12-03', at: 0, minutes, track: 'legal', how: 'chapter' })

describe('Principles textbook outline', () => {
  const P: CourseRec = { id: 'principles', final: 'pending', cert: false }
  it('has the book’s 86 chapters, weighted by pages', () => {
    const w = chapterWeights(P)
    expect(w).toHaveLength(86)
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
    // Chapter 1 runs pages 1–20, chapter 2 pages 21–24: chapter 1 weighs 5× chapter 2.
    expect(w[0] / w[1]).toBeCloseTo(5)
    expect(chapterLabel(P, 15)).toBe('Ch. 15: Condition of property: the seller\u2019s disclosures (p. 99)'.replace('\u2019', "'"))
  })
  it('the Practice book has its 56 chapters', () => {
    expect(chapterWeights({ id: 'practice', final: 'pending', cert: false })).toHaveLength(56)
  })
  it('ticks and targets follow the pages', () => {
    const per1 = minutesThrough(P, 1, 2700)
    expect(chaptersDone([{ id: 'x', day: '2026-12-03', at: 0, minutes: per1, track: 'principles', how: 'chapter' }], P, 2700)).toBe(1)
    const t = targets([{ track: 'principles', minutes: 210 }], { principles: P } as never, [], 2700)[0]
    expect(t.to).toBeGreaterThan(2) // 210 min covers chapter 1 (94 min) and more
    expect(targetText(t, P)).toMatch(/^Finish chapters 1–\d+/)
  })
})

describe('textbook link', () => {
  const P: CourseRec = { id: 'principles', final: 'pending', cert: false }
  it('opens at the next chapter, in PDF pages', () => {
    expect(bookSpot(P, 0)).toMatchObject({ page: 1, url: expect.stringMatching(/#page=11$/) })
    expect(bookSpot(P, 1)).toMatchObject({ page: 21, url: expect.stringMatching(/#page=31$/) })
    expect(bookSpot({ ...P, id: 'legal' }, 1)?.url).toMatch(/Legal_Aspects.*#page=17$/)
    expect(bookSpot({ ...P, id: 'practice' }, 28)?.url).toMatch(/#page=282$/)
  })
  it('uses a saved page only while it is inside the next chapter', () => {
    expect(bookSpot({ ...P, page: 24 }, 1)).toMatchObject({ page: 24, why: 'your bookmark', ch: 2, url: expect.stringMatching(/#page=34$/) })
    expect(bookSpot({ ...P, page: 24 }, 2)?.page).toBe(25)
  })
})

describe('chapters', () => {
  it('counts chapters from logged hours (45 h / 15 chapters = 3 h each)', () => {
    expect(chaptersDone([], C, 2700)).toBe(0)
    expect(chaptersDone([log(180), log(180)], C, 2700)).toBe(2)
    expect(chaptersDone([log(170)], C, 2700)).toBe(0)
    expect(chaptersDone([], { ...C, final: 'passed' }, 2700)).toBe(15)
    expect(chaptersDone([log(300)], { ...C, chapters: ['A', 'B', 'C', 'D', 'E'] }, 2700)).toBe(0) // 9 h per chapter
    // Without typed titles, Legal Aspects follows its textbook: 40 chapters.
    expect(chapterWeights({ id: 'legal', final: 'pending', cert: false })).toHaveLength(40)
  })
  it('turns today’s planned time into a chapter target', () => {
    const t = targets([{ track: 'legal', minutes: 210 }], { legal: C } as never, [log(180)], 2700)[0]
    expect(t.done).toBe(1)
    expect(t.to).toBeCloseTo(390 / 180)
    expect(targetText(t, C)).toBe('Finish chapter 2: Topic 2')
    expect(targetText({ ...t, to: 2.6 }, C)).toBe('Finish chapter 2: Topic 2, then start chapter 3')
    expect(targetText({ ...t, to: 1.5 }, C)).toBe('Read about half of chapter 2: Topic 2')
    expect(targetText({ ...t, done: 1, to: 3 }, C)).toBe('Finish chapters 2–3')
  })
  it('marking chapters done and undoing them adjusts the log', () => {
    today.set('2026-12-03')
    courses.set({ ...courses.get(), legal: C })
    logs.set([])
    setChaptersDone('legal', 3)
    expect(chaptersDone(logs.get(), C, 2700)).toBe(3)
    setChaptersDone('legal', 1)
    expect(chaptersDone(logs.get(), C, 2700)).toBe(1)
    setChaptersDone('legal', 0)
    expect(logs.get().reduce((s, l) => s + l.minutes, 0)).toBe(0)
  })
})
