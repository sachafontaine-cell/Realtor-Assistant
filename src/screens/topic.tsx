// "Review this topic": the facts that matter for one exam topic on one screen, opened from a
// missed or guessed question, or from a weak topic in Progress.
import { catName, catWeight, topic } from '../lib/content'
import { attempts as attemptsStore, today } from '../lib/data'
import { weakTopics } from '../lib/mastery'
import { go, route } from '../lib/nav'
import { startPractice } from '../lib/session'
import { Icon, Sheet } from '../ui'
import { OUTLINES } from '../lib/outlines'
import { openReader } from './reader'

/** A topic note as short bullet points. */
export const bullets = (note: string) => note.split(/(?<=[.;])\s+(?=[A-Z0-9“"(])/).map((x) => x.trim()).filter(Boolean)

const LAW_BOOK = 'https://dre.ca.gov/Publications/RealEstateLaw.html'

export function TopicSheet({ id }: { id: string }) {
  const t = topic(id)
  const day = today.use()
  const w = weakTopics(attemptsStore.use(), day).find((x) => x.topic === id)
  const inSession = route.get().name === 'session'
  if (!t) return null
  return (
    <Sheet title={t.name}>
      <div class="wrapline">
        <span class="chip plain">{catName(t.cat)} · {Math.round(catWeight(t.cat) * 100)}% of the exam</span>
        {w && w.status !== 'retired' && <span class="chip red">Weak · {w.recent.filter((x) => !x).length} of last {w.recent.length} missed</span>}
        {w?.status === 'retired' && <span class="chip ok"><Icon.check />Cleared</span>}
      </div>
      <ul class="facts">{bullets(t.note).map((b) => <li>{b}</li>)}</ul>
      {t.since && <p class="newer" role="note"><b>Newer than the in-app (2019) text.</b> {t.since}</p>}
      {t.book ? (() => { const o = OUTLINES[t.book[0]]!; const [title, pg] = o.chapters[t.book[1] - 1]; const [cid, ch] = t.book!; return <button class="btn btn-quiet btn-sm press bookref" onClick={() => openReader(cid, ch)}><Icon.book /><span class="grow">Read it: {o.book}, ch. {ch}: {title} <span class="muted">(p. {pg})</span></span></button> })()
        : <p class="muted small">Not covered in your three textbooks: these notes are your source.</p>}
      {!inSession && <button class="btn btn-primary press" onClick={() => { startPractice(id); go('session') }}>Practice 5 questions</button>}
      <p class="setnote">Study notes written for this app from the DRE exam outline. Official text: <a href={LAW_BOOK} target="_blank" rel="noopener">DRE Real Estate Law book</a>; DRE’s Reference Book (2010) is older, so check for later changes.</p>
    </Sheet>
  )
}
