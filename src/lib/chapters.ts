// Coursework is tracked in chapters, not minutes: tick a chapter and the plan counts its share
// of the course's reading time (Plan → Rules). With the textbook's outline, a chapter's share follows its page
// count; otherwise chapters count equally. Each day's target is the chapter to reach.
import type { Block } from './schedule'
import type { CourseId, CourseRec, LogRec } from './model'
import { OUTLINES } from './outlines'

/** Until a chapter list is known, a course counts as this many equal chapters. */
export const DEFAULT_CHAPTERS = 15

/** Chapter titles: the ones you typed, else the textbook's, else none. */
export const chapterTitles = (c: CourseRec): string[] | undefined => c.chapters?.length ? c.chapters : OUTLINES[c.id]?.chapters.map(([t]) => t)

/** Each chapter's share of the course (sums to 1). */
export function chapterWeights(c: CourseRec): number[] {
  const o = OUTLINES[c.id]
  if (!c.chapters?.length && o) {
    const pages = o.chapters.map(([, p], i) => (o.chapters[i + 1]?.[1] ?? o.end) - p)
    const total = pages.reduce((a, b) => a + b, 0)
    return pages.map((p) => p / total)
  }
  const n = c.chapters?.length || c.chapterCount || DEFAULT_CHAPTERS
  return Array.from({ length: n }, () => 1 / n)
}
export const chapterCount = (c: CourseRec) => chapterWeights(c).length
/** Course minutes up to the end of chapter k. */
export function minutesThrough(c: CourseRec, k: number, courseMin: number): number {
  const w = chapterWeights(c)
  let s = 0
  for (let i = 0; i < Math.min(k, w.length); i++) s += w[i]
  return s * courseMin
}
const minutesFor = (logs: LogRec[], id: CourseId) => logs.filter((l) => l.track === id).reduce((s, l) => s + l.minutes, 0)

/** Where `minutes` of work lands, in chapters (2.5 = halfway through chapter 3). */
export function position(c: CourseRec, minutes: number, courseMin: number): number {
  const w = chapterWeights(c)
  let left = minutes / courseMin
  for (let i = 0; i < w.length; i++) {
    if (left < w[i] - 1e-9) return i + Math.max(0, left) / w[i]
    left -= w[i]
  }
  return w.length
}

/** Chapters finished in a course (all of them once its final is passed). */
export function chaptersDone(logs: LogRec[], c: CourseRec, courseMin: number): number {
  if (c.final === 'passed') return chapterCount(c)
  return Math.floor(position(c, minutesFor(logs, c.id) + 0.5, courseMin) + 1e-9)
}

const page = (c: CourseRec, i: number) => (!c.chapters?.length ? OUTLINES[c.id]?.chapters[i - 1]?.[1] : undefined)
export const chapterLabel = (c: CourseRec, i: number) => {
  const t = chapterTitles(c)?.[i - 1]
  const p = page(c, i)
  return t ? `Ch. ${i}: ${t}${p ? ` (p. ${p})` : ''}` : `Chapter ${i}`
}
export interface BookSpot {
  url: string
  /** Printed page to open at. */
  page: number
  /** "your bookmark" or the chapter it starts. */
  why: string
  /** The chapter to open (1-based). */
  ch: number
}

/** Where to open the textbook: your saved page if it's inside the next chapter, else that chapter's first page. */
export function bookSpot(c: CourseRec, done: number): BookSpot | undefined {
  const o = OUTLINES[c.id]
  if (!o) return undefined
  if (c.chapters?.length || done >= o.chapters.length) return { url: o.url, page: 1, why: 'the start', ch: 1 }
  const from = o.chapters[done][1]
  const to = o.chapters[done + 1]?.[1] ?? o.end
  if (c.page && c.page >= from && c.page < to && (c.page > from || (c.pos ?? 0) > 2)) return { url: `${o.url}#page=${c.page + o.offset}`, page: c.page, why: 'your bookmark', ch: done + 1 }
  return { url: `${o.url}#page=${from + o.offset}`, page: from, why: `chapter ${done + 1}`, ch: done + 1 }
}

/** The same, inside a sentence: "chapter 4: Conflict of interest". */
const inline = (c: CourseRec, i: number) => { const t = chapterTitles(c)?.[i - 1]; return t ? `chapter ${i}: ${t}` : `chapter ${i}` }

export interface Target {
  course: CourseId
  /** Chapters done so far. */
  done: number
  /** Where you should be by the end of today, in chapters (2.5 = halfway through chapter 3). */
  to: number
  n: number
}

/** Today's reading targets, from the plan's remaining blocks for today. */
export function targets(blocks: Block[], courses: Record<CourseId, CourseRec>, logs: LogRec[], courseMin: number): Target[] {
  const out: Target[] = []
  for (const b of blocks) {
    if (b.track === 'final' || b.track === 'prep') continue
    const c = courses[b.track]
    out.push({ course: c.id, done: chaptersDone(logs, c, courseMin), to: Math.min(chapterCount(c), position(c, minutesFor(logs, c.id) + b.minutes, courseMin)), n: chapterCount(c) })
  }
  return out
}

/** "Skim chapter 4: Conflict of interest", "Skim chapters 3–8, then start chapter 9" (skimming is enough for the open-book finals). */
export function targetText(t: Target, c: CourseRec): string {
  const whole = Math.floor(t.to + 1e-6)
  const frac = t.to - whole
  if (whole > t.done) {
    const finish = whole - t.done > 1 ? `Skim chapters ${t.done + 1}–${whole}` : `Skim ${inline(c, whole)}`
    return frac >= 0.25 && whole < t.n ? `${finish}, then start chapter ${whole + 1}` : finish
  }
  const part = frac >= 0.75 ? 'most' : frac >= 0.4 ? 'about half' : 'about a third'
  return `Skim ${part} of ${inline(c, t.done + 1)}`
}
