// Marking chapters done (from Home, or after reading). Every change moves the projected dates.
import { courses, facts, logs, setBookmark, setChaptersDone } from '../lib/data'
import { bookSpot, chapterCount, chapterLabel, chaptersDone } from '../lib/chapters'
import { COURSES, type CourseId, type Track } from '../lib/model'
import type { Block } from '../lib/schedule'
import { close } from '../lib/nav'
import { Icon, Sheet } from '../ui'

/** What you'd most likely be studying now: today's first planned course. */
export const suggestTrack = (blocks: Block[]): Track => (blocks.find((b) => b.track !== 'final')?.track as Track | undefined) ?? 'principles'

/** One course: chapters done, the next chapter to tick, and undo. */
export function ChapterRow({ id }: { id: CourseId }) {
  const cs = courses.use()
  const ls = logs.use()
  const f = facts.use()
  const c = cs[id]
  const n = chapterCount(c)
  const done = chaptersDone(ls, c, f['course.hours'].value * 60)
  const name = COURSES.find((x) => x.id === id)!.short
  return (
    <div class="chrow">
      <span class="grow"><b>{name}</b> <span class="muted small num">{done}/{n} chapters</span><br />
        <span class="muted small">{done < n ? `Next: ${chapterLabel(c, done + 1)}` : 'All chapters done'}</span></span>
      {done > 0 && <button class="iconbtn ring press" aria-label={`Undo ${name} chapter ${done}`} onClick={() => setChaptersDone(id, done - 1)}>−</button>}
      {done < n && <button class="btn btn-primary btn-sm press" aria-label={`Mark ${name} chapter ${done + 1} done`} onClick={() => setChaptersDone(id, done + 1)}><Icon.check />Ch. {done + 1}</button>}
    </div>
  )
}

/** Opens the textbook where you left off (next chapter, or the page you saved), and saves that page. */
export function BookRow({ id, save = true }: { id: CourseId; save?: boolean }) {
  const cs = courses.use()
  const ls = logs.use()
  const f = facts.use()
  const c = cs[id]
  const spot = bookSpot(c, chaptersDone(ls, c, f['course.hours'].value * 60))
  if (!spot) return null
  const name = COURSES.find((x) => x.id === id)!.short
  return (
    <div class="bookrow">
      <a class="btn btn-quiet btn-sm press" href={spot.url} target="_blank" rel="noopener" aria-label={`Open the ${name} textbook at page ${spot.page}`}><Icon.book />Open book · p. {spot.page}</a>
      {save && (
        <label class="muted small pagefield">Stopped at p.
          <input class="field num" type="number" inputMode="numeric" min={1} placeholder="—" value={spot.why === 'your bookmark' ? c.page : ''} aria-label={`${name}: page you stopped at`}
            onChange={(e) => setBookmark(id, Number((e.target as HTMLInputElement).value) || undefined)} />
        </label>
      )}
    </div>
  )
}

export function ChapterSheet() {
  return (
    <Sheet title="Chapters done">
      <div class="setgroup">{COURSES.map((c) => <><ChapterRow id={c.id} /><BookRow id={c.id} /></>)}</div>
      <p class="setnote">Tick a chapter when you finish it in the textbook or Easy2Pass. Each one counts as its share of the course’s 45 hours.</p>
      <button class="btn btn-quiet press" onClick={close}>Done</button>
    </Sheet>
  )
}
