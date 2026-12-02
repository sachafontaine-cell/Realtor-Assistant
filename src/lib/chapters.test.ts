import { describe, expect, it } from 'vitest'
import { chaptersDone, targets, targetText } from './chapters'
import { courses, logs, setChaptersDone, today } from './data'
import type { CourseRec, LogRec } from './model'

const C: CourseRec = { id: 'principles', final: 'pending', cert: false }
const log = (minutes: number): LogRec => ({ id: String(Math.random()), day: '2026-12-03', at: 0, minutes, track: 'principles', how: 'chapter' })

describe('chapters', () => {
  it('counts chapters from logged hours (45 h / 15 chapters = 3 h each)', () => {
    expect(chaptersDone([], C, 2700)).toBe(0)
    expect(chaptersDone([log(180), log(180)], C, 2700)).toBe(2)
    expect(chaptersDone([log(170)], C, 2700)).toBe(0)
    expect(chaptersDone([], { ...C, final: 'passed' }, 2700)).toBe(15)
    expect(chaptersDone([log(300)], { ...C, chapters: ['A', 'B', 'C', 'D', 'E'] }, 2700)).toBe(0) // 9 h per chapter
  })
  it('turns today’s planned time into a chapter target', () => {
    const t = targets([{ track: 'principles', minutes: 210 }], { principles: C } as never, [log(180)], 2700)[0]
    expect(t.done).toBe(1)
    expect(t.to).toBeCloseTo(390 / 180)
    expect(targetText(t, C)).toBe('Finish chapter 2')
    const named = { ...C, chapters: Array.from({ length: 15 }, (_, i) => `Topic ${i + 1}`) }
    expect(targetText({ ...t, to: 2.6 }, named)).toBe('Finish chapter 2: Topic 2, then start chapter 3')
    expect(targetText({ ...t, to: 1.5 }, C)).toBe('Read about half of chapter 2')
    expect(targetText({ ...t, done: 1, to: 3 }, C)).toBe('Finish chapters 2–3')
  })
  it('marking chapters done and undoing them adjusts the log', () => {
    today.set('2026-12-03')
    courses.set({ ...courses.get(), principles: C })
    logs.set([])
    setChaptersDone('principles', 3)
    expect(chaptersDone(logs.get(), C, 2700)).toBe(3)
    setChaptersDone('principles', 1)
    expect(chaptersDone(logs.get(), C, 2700)).toBe(1)
    setChaptersDone('principles', 0)
    expect(logs.get().reduce((s, l) => s + l.minutes, 0)).toBe(0)
  })
})
