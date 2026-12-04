// The textbooks, read in the app. Each book is the free PDF the school publishes: it's downloaded
// once from the school's site onto this phone (Cache Storage), never bundled with the app, and
// turned into phone-sized text chapter by chapter (reflow.ts). The original page can always be
// shown as it was printed, for figures and forms.
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { CourseId } from './model'
import { OUTLINES } from './outlines'
import { imageBoxes, reflow, type Block, type RawPage } from './reflow'

const CACHE = 'ai-realtor-books'
const hasCaches = () => typeof caches !== 'undefined'

/** Is this course's textbook on the phone? */
export async function hasBook(id: CourseId): Promise<boolean> {
  const o = OUTLINES[id]
  if (!o) return false
  if (memory.has(id)) return true
  if (!hasCaches()) return false
  try { return !!(await (await caches.open(CACHE)).match(o.url)) } catch { return false }
}

/** Book bytes kept in memory when the phone has no Cache Storage (private windows). */
const memory = new Map<CourseId, ArrayBuffer>()

/** Downloads the textbook once, reporting progress (0–1). */
export async function downloadBook(id: CourseId, progress: (f: number) => void): Promise<void> {
  const o = OUTLINES[id]
  if (!o) throw new Error('No textbook for this course')
  const res = await fetch(o.url, { mode: 'cors', credentials: 'omit' })
  if (!res.ok || !res.body) throw new Error(`The school’s site answered ${res.status}. Try again later.`)
  const total = Number(res.headers.get('content-length')) || 0
  const reader = res.body.getReader()
  const parts: Uint8Array[] = []
  let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    got += value.length
    progress(total ? Math.min(1, got / total) : 0)
  }
  const blob = new Blob(parts as BlobPart[], { type: 'application/pdf' })
  if (blob.size < 1000) throw new Error('The download was incomplete. Try again.')
  try {
    if (!hasCaches()) throw new Error('no cache')
    await (await caches.open(CACHE)).put(o.url, new Response(blob, { headers: { 'content-type': 'application/pdf', 'content-length': String(blob.size) } }))
    // Ask the phone to keep it (not clear it when space runs low).
    navigator.storage?.persist?.().catch(() => {})
  } catch {
    memory.set(id, await blob.arrayBuffer())
  }
  progress(1)
}

/** Deletes the downloaded textbook. */
export async function removeBook(id: CourseId) {
  const o = OUTLINES[id]
  memory.delete(id)
  docs.delete(id)
  chapters.forEach((_, k) => { if (k.startsWith(id + '.')) chapters.delete(k) })
  if (o && hasCaches()) await (await caches.open(CACHE)).delete(o.url).catch(() => false)
}

async function bytes(id: CourseId): Promise<ArrayBuffer> {
  const m = memory.get(id)
  if (m) return m.slice(0)
  const o = OUTLINES[id]!
  const r = hasCaches() ? await (await caches.open(CACHE)).match(o.url) : undefined
  if (!r) throw new Error('The textbook isn’t downloaded yet.')
  return r.arrayBuffer()
}

// pdf.js loads only when a book is opened, so the rest of the app stays small.
let lib: Promise<typeof import('pdfjs-dist')> | undefined
function pdfjs() {
  lib ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([m, w]) => {
    m.GlobalWorkerOptions.workerSrc = w.default
    return m
  })
  return lib
}

const docs = new Map<CourseId, Promise<PDFDocumentProxy>>()
function doc(id: CourseId): Promise<PDFDocumentProxy> {
  let d = docs.get(id)
  if (!d) {
    // fontExtraProperties keeps the font names, which say what's bold and italic.
    d = Promise.all([pdfjs(), bytes(id)]).then(([m, data]) => m.getDocument({ data: new Uint8Array(data), fontExtraProperties: true }).promise)
    d.catch(() => docs.delete(id))
    docs.set(id, d)
  }
  return d
}

/** A page's text with positions, sizes and fonts. */
async function rawPage(d: PDFDocumentProxy, index: number, printed: number): Promise<RawPage> {
  const pg = await d.getPage(index)
  const ops = await pg.getOperatorList() // also loads the fonts, so their names are known
  const images = imageBoxes(ops.fnArray, ops.argsArray, (await pdfjs()).OPS as unknown as Record<string, number>)
  const tc = await pg.getTextContent()
  const items = []
  for (const it of tc.items) {
    if (!('str' in it)) continue
    let font = ''
    try { font = (pg.commonObjs.get(it.fontName) as { name?: string } | undefined)?.name ?? '' } catch { /* not loaded */ }
    const [, , c, dd, x, y] = it.transform as number[]
    items.push({ str: it.str, x, y, w: it.width, size: Math.hypot(c, dd), font })
  }
  pg.cleanup()
  return { page: printed, items, images }
}

/** Printed page range of chapter `ch` (1-based). */
export function chapterPages(id: CourseId, ch: number): [number, number] {
  const o = OUTLINES[id]!
  return [o.chapters[ch - 1][1], (o.chapters[ch]?.[1] ?? o.end) - 1]
}

const chapters = new Map<string, Promise<Block[]>>()
/** One chapter as phone-sized text. */
export function chapter(id: CourseId, ch: number): Promise<Block[]> {
  const key = `${id}.${ch}`
  let c = chapters.get(key)
  if (!c) {
    c = (async () => {
      const d = await doc(id)
      const o = OUTLINES[id]!
      const [from, to] = chapterPages(id, ch)
      const pages: RawPage[] = []
      for (let p = from; p <= to; p++) if (p + o.offset <= d.numPages) pages.push(await rawPage(d, p + o.offset, p))
      return reflow(pages)
    })()
    c.catch(() => chapters.delete(key))
    chapters.set(key, c)
  }
  return c
}

/** Draws a printed page into a canvas, `width` CSS pixels wide (sharp on the phone's screen). */
export async function renderPage(id: CourseId, printed: number, canvas: HTMLCanvasElement, width: number): Promise<void> {
  const d = await doc(id)
  const pg = await d.getPage(printed + OUTLINES[id]!.offset)
  const base = pg.getViewport({ scale: 1 })
  const dpr = Math.min(3, globalThis.devicePixelRatio || 1)
  const viewport = pg.getViewport({ scale: (width / base.width) * dpr })
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  canvas.style.width = `${width}px`
  canvas.style.height = `${Math.floor(viewport.height / dpr)}px`
  await pg.render({ canvas, viewport }).promise
  pg.cleanup()
}

/** Draws one part of a printed page (a table or form): `box` is [x0, y0, x1, y1] in PDF points, shown `width` CSS pixels wide. */
export async function renderRegion(id: CourseId, printed: number, box: [number, number, number, number], canvas: HTMLCanvasElement, width: number): Promise<void> {
  const d = await doc(id)
  const pg = await d.getPage(printed + OUTLINES[id]!.offset)
  const [x0, y0, x1, y1] = box
  const dpr = Math.min(3, globalThis.devicePixelRatio || 1)
  const scale = (width / (x1 - x0)) * dpr
  const viewport = pg.getViewport({ scale })
  const [vx, vy] = viewport.convertToViewportPoint(x0, y1)
  canvas.width = Math.ceil((x1 - x0) * scale)
  canvas.height = Math.ceil((y1 - y0) * scale)
  canvas.style.width = `${width}px`
  canvas.style.height = `${Math.round(canvas.height / dpr)}px`
  await pg.render({ canvas, viewport, transform: [1, 0, 0, 1, -vx, -vy] }).promise
  pg.cleanup()
}

/** Megabytes, for the download button. */
export const BOOK_MB: Partial<Record<CourseId, number>> = { principles: 12, practice: 19, legal: 4 }
