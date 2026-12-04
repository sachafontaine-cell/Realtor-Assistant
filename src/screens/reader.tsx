// The textbook, in the app: one chapter at a time as phone-sized text, opening where you left off.
// Key terms stand out, glossary definitions sit beside the text they explain, and every printed
// page is marked, and tables and forms appear as their printed picture right in the text.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { courses, facts, logs, setChaptersDone, setReadSpot } from '../lib/data'
import { chapter, downloadBook, hasBook, renderPage, renderRegion, BOOK_MB } from '../lib/book'
import { chaptersDone, bookSpot } from '../lib/chapters'
import { OUTLINES } from '../lib/outlines'
import { COURSES, type CourseId } from '../lib/model'
import { isBookQuiz, picksMatch, skimView, type Block, type Run } from '../lib/reflow'
import { SKIM_PICKS } from '../lib/picks'
import { TOPICS } from '../lib/content'
import { bullets } from './topic'
import { canSpeak, pauseReading, reading, setReadingRate, SPEAK_RATES, speechParts, startReading, stepReading, stopReading, toggleReading } from '../lib/speech'
import { go, isOpen, open, overlays, route, type Route } from '../lib/nav'
import { Icon, Seg, Sheet, Spinner } from '../ui'

const FONT_KEY = 'ai-realtor.font'
const SIZES = [17, 19, 21, 23]
const MODE_KEY = 'ai-realtor.readmode'
const loadMode = (): 'skim' | 'full' => { try { return localStorage.getItem(MODE_KEY) === 'full' ? 'full' : 'skim' } catch { return 'skim' } }
const loadFont = () => { try { const n = Number(localStorage.getItem(FONT_KEY)); return SIZES.includes(n) ? n : 19 } catch { return 19 } }

let from: Route | undefined
let autoListen = false
/** Opens a chapter and starts reading it aloud (when there's no audio file for it). */
export function openReaderListening(id: CourseId, ch: number) { autoListen = true; openReader(id, ch) }
/** Opens a chapter in the reader; its Back returns to the screen it was opened from. */
export function openReader(id: CourseId, ch: number) {
  from = route.get()
  go('read', `${id}.${ch}`)
  history.replaceState({ reader: true }, '')
}
/** Back to where the reader was opened from; after a restart (no such page behind it), Home. */
const back = () => {
  const f = from
  from = undefined
  if (f && (history.state as { reader?: boolean } | null)?.reader) history.back()
  else go(f?.name ?? 'home', f?.section, true)
}

export function Reader() {
  const r = route.use()
  const [rawId, rawCh] = (r.section ?? '').split('.')
  const id = (OUTLINES[rawId as CourseId] ? rawId : 'principles') as CourseId
  const o = OUTLINES[id]!
  const n = o.chapters.length
  const ch = Math.min(n, Math.max(1, Math.floor(Number(rawCh)) || 1))
  const c = courses.use()[id]
  const done = chaptersDone(logs.use(), c, facts.use()['course.hours'].value * 60)
  const name = COURSES.find((x) => x.id === id)!.short
  overlays.use()

  const [stage, setStage] = useState<'check' | 'need' | 'download' | 'load' | 'ready' | 'error'>('check')
  const [prog, setProg] = useState(0)
  const [err, setErr] = useState('')
  const [blocks, setBlocks] = useState<Block[]>([])
  const [size, setSize] = useState(loadFont)
  const [mode, setModeState] = useState(loadMode)
  const setMode = (m: 'skim' | 'full') => { setModeState(m); try { localStorage.setItem(MODE_KEY, m) } catch { /* fine */ } }
  const [justDone, setJustDone] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  // Only the chapter you're up to keeps a bookmark (reviewing an old one doesn't move it).
  const current = ch === done + 1

  const load = async () => {
    setStage('load'); setErr('')
    try { setBlocks(await chapter(id, ch)); setStage('ready') } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setStage('error') }
  }
  useEffect(() => {
    let live = true
    setJustDone(false); setBlocks([])
    hasBook(id).then((has) => { if (live) { if (has) load(); else setStage('need') } })
    return () => { live = false }
  }, [id, ch])

  // Back to where you were: the saved block in the chapter you're up to, else the top.
  useLayoutEffect(() => {
    const el = scroller.current
    if (stage !== 'ready' || !el) return
    // The saved block, or (in Skim, where it may be hidden) the next one shown.
    const at = current && c.pos ? [...el.querySelectorAll<HTMLElement>('[data-i]')].find((x) => Number(x.dataset.i) >= c.pos!) : undefined
    if (at) el.scrollTop = at.offsetTop - 8; else el.scrollTop = 0
  }, [stage, blocks, mode])

  // Remember the spot as you read (the first block on screen, and its printed page).
  useEffect(() => {
    const el = scroller.current
    if (stage !== 'ready' || !el || !current) return
    let t: ReturnType<typeof setTimeout> | undefined
    const onScroll = () => {
      clearTimeout(t)
      t = setTimeout(() => {
        const top = el.scrollTop + 4
        let i = 0
        for (const b of el.querySelectorAll<HTMLElement>('[data-i]')) { if (b.offsetTop + b.offsetHeight > top) { i = Number(b.dataset.i); break } }
        let page = blocks[0]?.k === 'page' ? blocks[0].page : undefined
        for (let k = 0; k <= i && k < blocks.length; k++) { const b = blocks[k]; if (b.k === 'page') page = b.page }
        if (page) setReadSpot(id, page, i)
      }, 400)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => { el.removeEventListener('scroll', onScroll); clearTimeout(t) }
  }, [stage, blocks, current, mode])

  const download = async () => {
    setStage('download'); setProg(0); setErr('')
    try { await downloadBook(id, setProg); await load() } catch (e) { setErr(e instanceof Error ? e.message : 'The download failed. Check your connection and try again.'); setStage('error') }
  }
  const fontStep = () => { const next = SIZES[(SIZES.indexOf(size) + 1) % SIZES.length]; setSize(next); try { localStorage.setItem(FONT_KEY, String(next)) } catch { /* fine */ } }
  const toChapter = (k: number) => { const st = history.state; go('read', `${id}.${k}`, true); history.replaceState(st, '') }
  const finish = () => { setChaptersDone(id, Math.max(done, ch)); setReadSpot(id, undefined, undefined); setJustDone(true) }
  const spot = bookSpot(c, done)
  const picks = SKIM_PICKS[`${id}.${ch}`]
  // The app's exam notes for the topics this chapter covers (written from DRE's exam outline).
  const notes = TOPICS.filter((t) => t.book?.[0] === id && t.book[1] === ch && !t.id.startsWith('math.'))
  // Reading aloud on the phone: the skim (or the full text) and then the exam notes.
  const rd = reading.use()
  const key = `${id}.${ch}`
  const mine = rd.key === key
  const listen = () => {
    if (mine) { toggleReading(); return }
    const view = mode === 'skim' ? skimView(blocks, picks) : blocks
    startReading(key, o.chapters[ch - 1][0], speechParts(view, notes, ch, o.chapters[ch - 1][0]))
  }
  useEffect(() => { if (stage === 'ready' && autoListen && canSpeak()) { autoListen = false; listen() } }, [stage])
  useEffect(() => () => { if (reading.get().key === key) stopReading() }, [key])
  // Follow the reading: bring the block being read into view.
  useEffect(() => {
    if (!mine || !rd.playing || rd.block == null) return
    const el = scroller.current?.querySelector<HTMLElement>(`[data-i="${rd.block}"]`)
    if (el && scroller.current) scroller.current.scrollTo({ top: el.offsetTop - 80, behavior: 'smooth' })
  }, [rd.block, mine, rd.playing])

  return (
    <div class="reader-wrap">
      <header class="reader-bar">
        <button class="iconbtn press" aria-label="Back" onClick={back}><Icon.back /></button>
        <button class="grow reader-title press" aria-label="Chapters" onClick={() => open({ kind: 'toc' })}>
          <span class="muted small">{name} · Ch. {ch} of {n}</span>
          <b>{o.chapters[ch - 1][0]}</b>
        </button>
        {canSpeak() && stage === 'ready' && <button class={`iconbtn press${mine && rd.playing ? ' on' : ''}`} aria-label={mine && rd.playing ? 'Pause reading aloud' : 'Read aloud'} onClick={listen}>{mine && rd.playing ? <Icon.pause /> : <Icon.headphones />}</button>}
        <button class="iconbtn press" aria-label="Text size" onClick={fontStep}><span class="aa">Aa</span></button>
      </header>

      <div class="reader-scroll" ref={scroller}>
        <article class="reader" style={{ fontSize: `${size}px` }} aria-label={`Chapter ${ch}: ${o.chapters[ch - 1][0]}`}>
          <p class="muted small">Chapter {ch} · p. {o.chapters[ch - 1][1]}{ch <= done ? ' · done' : ''}</p>
          <h1 class="reader-h1">{o.chapters[ch - 1][0]}</h1>
          {stage === 'ready' && <>
            <Seg label="Reading mode" value={mode} onChange={setMode} options={[['skim', 'Skim'], ['full', 'Full text']]} />
            <p class="muted small">{mode === 'full' ? 'Every paragraph. Skim covers what the exams ask; use Full text when a topic keeps tripping you up.' : picks && picksMatch(blocks, picks) ? 'Skim: hand-picked for the DRE state exam, in the book’s own words, plus the exam notes at the end.' : 'Skim: key terms, definitions, rules, numbers and deadlines, and the chapter summary, in the book’s own words.'}</p>
          </>}

          {stage === 'check' && <p class="muted"><Spinner /> Opening…</p>}
          {stage === 'need' && (
            <div class="card card-pad stack">
              <b>Get the {o.book} textbook</b>
              <span class="muted small">A one-time download of the school’s free copy ({BOOK_MB[id] ?? '?'} MB). After that it opens instantly, even offline, and nothing leaves your phone.</span>
              <button class="btn btn-primary press" onClick={download}><Icon.download />Download the book</button>
            </div>
          )}
          {stage === 'download' && (
            <div class="card card-pad stack" role="status">
              <b>Downloading… {Math.round(prog * 100)}%</b>
              <div class="bar" aria-hidden="true"><span style={{ width: `${prog * 100}%` }} /></div>
              <span class="muted small">Keep the app open; it takes a minute on mobile data.</span>
            </div>
          )}
          {stage === 'load' && <p class="muted" role="status"><Spinner /> Setting out the chapter…</p>}
          {stage === 'error' && (
            <div class="card card-pad stack" role="alert">
              <b>That didn’t work</b>
              <span class="muted small">{err}</span>
              <button class="btn btn-primary press" onClick={() => hasBook(id).then((h) => (h ? load() : download()))}>Try again</button>
              <a class="link small" href={`${o.url}#page=${o.chapters[ch - 1][1] + o.offset}`} target="_blank" rel="noopener">Open the PDF instead</a>
            </div>
          )}
          {stage === 'ready' && <Blocks id={id} view={mode === 'skim' ? skimView(blocks, picks) : blocks} onPage={(p) => open({ kind: 'page', arg: String(p) })} />}
          {stage === 'ready' && mode === 'skim' && notes.length > 0 && (
            <section class="examnotes" aria-label="On the state exam">
              <h2>On the state exam</h2>
              {notes.map((t) => (
                <div class="stack" style={{ gap: '4px' }}>
                  <b>{t.name}</b>
                  <ul>{bullets(t.note).map((x) => <li>{x}</li>)}</ul>
                  {t.since && <p class="newer" role="note"><b>Newer than your textbook.</b> {t.since}</p>}
                </div>
              ))}
            </section>
          )}

          {stage === 'ready' && (
            <footer class="reader-end stack">
              {ch > done && !justDone && <button class="btn btn-primary btn-big press" onClick={finish}><Icon.check />Done with chapter {ch}</button>}
              {(justDone || ch <= done) && <p class="verdict ok" role="status"><b><Icon.check />Chapter {ch} is done</b><span>{done >= ch ? `${done} of ${n} chapters done in ${name}.` : ''}</span></p>}
              {ch < n && <button class={`btn ${justDone || ch <= done ? 'btn-primary btn-big' : 'btn-quiet'} press`} onClick={() => toChapter(ch + 1)}>Next: Ch. {ch + 1}, {o.chapters[ch][0]}</button>}
              {ch > 1 && <button class="link press" style={{ alignSelf: 'center' }} onClick={() => toChapter(ch - 1)}>Previous chapter</button>}
              {spot && ch !== done + 1 && done < n && <button class="link press" style={{ alignSelf: 'center' }} onClick={() => toChapter(done + 1)}>Back to where you’re up to (ch. {done + 1})</button>}
            </footer>
          )}
        </article>
      </div>

      {mine && (
        <div class="speakbar" role="region" aria-label="Reading aloud">
          <button class="iconbtn press" aria-label="Previous sentence" onClick={() => stepReading(-1)}><span class="ctl">⏮</span></button>
          <button class="playbtn small press" aria-label={rd.playing ? 'Pause' : 'Play'} onClick={toggleReading}>{rd.playing ? <Icon.pause /> : <Icon.play />}</button>
          <button class="iconbtn press" aria-label="Next sentence" onClick={() => stepReading(1)}><span class="ctl">⏭</span></button>
          <button class="speed press" aria-label="Reading speed" onClick={() => setReadingRate(SPEAK_RATES[(SPEAK_RATES.indexOf(rd.rate) + 1) % SPEAK_RATES.length])}>{rd.rate}×</button>
          <span class="grow muted small num">{rd.i + 1}/{rd.n}</span>
          <button class="iconbtn press" aria-label="Stop reading aloud" onClick={() => { pauseReading(); stopReading() }}><Icon.x /></button>
        </div>
      )}
      {isOpen('toc') && <TocSheet id={id} ch={ch} done={done} onPick={(k) => { history.back(); setTimeout(() => toChapter(k), 0) }} />}
      {isOpen('page') && <PageSheet id={id} page={Number(isOpen('page')!.arg)} />}
    </div>
  )
}

/** Styled text, with spaces kept outside the highlight. */
function runs(rs: Run[]): ComponentChildren {
  return rs.map(([t, s]) => {
    if (s === 0) return t
    const [, lead, core, tail] = t.match(/^(\s*)([\s\S]*?)(\s*)$/)!
    return <>{lead}{s === 1 ? <b>{core}</b> : s === 2 ? <i>{core}</i> : <b><i>{core}</i></b>}{tail}</>
  })
}

/** The chapter's blocks as shown (null = hidden in Skim); consecutive list items become one list. Each carries its index for the bookmark. */
function Blocks({ id, view, onPage }: { id: CourseId; view: (Block | null)[]; onPage: (p: number) => void }) {
  const out: ComponentChildren[] = []
  for (let i = 0; i < view.length; i++) {
    const b = view[i]
    if (!b) continue
    if (b.k === 'li') {
      const items: { b: Block & { k: 'li' }; i: number }[] = []
      while (i < view.length && view[i]?.k === 'li') { items.push({ b: view[i] as Block & { k: 'li' }, i }); i++ }
      i--
      const Tag = items[0].b.num ? 'ol' : 'ul'
      if (items[0].b.cont) out.push(<h2>{items[0].b.cont}</h2>)
      out.push(<Tag class={items[0].b.num ? 'numbered' : undefined}>{items.map((x) => <li data-i={x.i} class={x.b.lvl ? `lvl${x.b.lvl}` : undefined}>{runs(x.b.runs)}</li>)}</Tag>)
      continue
    }
    if (b.k === 'page') {
      out.push(<div class="pg" data-i={i} data-page={b.page}><span>p. {b.page}</span><button class="press" onClick={() => onPage(b.page)}>Original page</button></div>)
    } else if (b.k === 'img') out.push(<Printed id={id} b={b} i={i} onOpen={() => onPage(b.page)} />)
    else if (b.k === 'h') out.push(<h2 data-i={i}>{b.text}</h2>)
    else if (b.k === 'p' && isBookQuiz(b)) out.push(<p class="optional" data-i={i}><span class="chip plain">Optional</span> {runs(b.runs)} Not required: skip it.</p>)
    else if (b.k === 'p') out.push(<>{b.cont && <h2>{b.cont}</h2>}<p data-i={i}>{runs(b.runs)}</p></>)
    else if (b.k === 'def') out.push(<aside class="def" data-i={i}><b>{b.term}</b> {runs(b.runs)}</aside>)
    else if (b.k === 'terms') out.push(<div class="terms" data-i={i}>{b.list.map((t) => <span>{t}</span>)}</div>)
  }
  return <>{out}</>
}

/** A table or form as printed: drawn from the book page, full width, tap to zoom. Its text is there for screen readers. */
function Printed({ id, b, i, onOpen }: { id: CourseId; b: Block & { k: 'img' }; i: number; onOpen: () => void }) {
  const kind = b.alt === 'Picture' ? 'Picture' : b.alt === 'Form' ? 'Form' : 'Table'
  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLButtonElement>(null)
  const [ok, setOk] = useState(true)
  useEffect(() => {
    const w = Math.min(box.current?.clientWidth || 340, 640)
    if (canvas.current) renderRegion(id, b.page, b.box, canvas.current, w).catch(() => setOk(false))
  }, [b])
  return (
    <figure class="printed" data-i={i}>
      <button class="press" ref={box} onClick={onOpen} aria-label={`${kind} from page ${b.page}. Tap to zoom.`}>
        <canvas ref={canvas} role="img" aria-label={b.alt} />
      </button>
      {!ok && <pre class="alt">{b.alt}</pre>}
      <figcaption>{kind} from p. {b.page} · tap to zoom</figcaption>
    </figure>
  )
}

function TocSheet({ id, ch, done, onPick }: { id: CourseId; ch: number; done: number; onPick: (k: number) => void }) {
  const o = OUTLINES[id]!
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.querySelector('.on')?.scrollIntoView({ block: 'center' }) }, [])
  return (
    <Sheet title={o.book}>
      <div class="setgroup chlist" ref={ref}>
        {o.chapters.map(([t, p], k) => (
          <button class={`setrow press${k + 1 <= done ? ' on' : ''}${k + 1 === ch ? ' here' : ''}`} aria-current={k + 1 === ch ? 'true' : undefined} onClick={() => onPick(k + 1)}>
            <span class="mark">{k + 1 <= done && <Icon.check />}</span><span class="grow">Ch. {k + 1}: {t} <span class="muted small">p. {p}</span></span>
          </button>
        ))}
      </div>
      <p class="setnote">{o.edition}.</p>
    </Sheet>
  )
}

/** The page as printed, for figures, forms and tables. Zoom for small print. */
function PageSheet({ id, page }: { id: CourseId; page: number }) {
  const [p, setP] = useState(page)
  const [zoom, setZoom] = useState(1)
  const [busy, setBusy] = useState(true)
  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const w = (box.current?.clientWidth || 340) * zoom
    setBusy(true)
    if (canvas.current) renderPage(id, p, canvas.current, w).catch(() => {}).finally(() => setBusy(false))
  }, [p, zoom])
  return (
    <Sheet title={`Page ${p}`}>
      <div class="pageview" ref={box}>{busy && <Spinner />}<canvas ref={canvas} aria-label={`Printed page ${p}`} /></div>
      <div class="between">
        <button class="btn btn-quiet btn-sm press" onClick={() => setP(p - 1)} disabled={p <= 1}>‹ Page {p - 1}</button>
        <button class="btn btn-quiet btn-sm press" onClick={() => setZoom(zoom === 1 ? 2 : 1)}>{zoom === 1 ? 'Zoom in' : 'Fit width'}</button>
        <button class="btn btn-quiet btn-sm press" onClick={() => setP(p + 1)}>Page {p + 1} ›</button>
      </div>
    </Sheet>
  )
}
