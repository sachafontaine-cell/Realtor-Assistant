// Turns textbook PDF pages into text that reads well on a phone. The books are laid out in two
// columns: the main text, and a margin with section headings and short glossary definitions.
// This rebuilds the reading order from the positions pdf.js reports: paragraphs, bullet lists,
// headings, definitions (placed beside the text they sit next to), key-term lists, and a page
// marker where each printed page starts. Running heads, footnotes and the big chapter-title art
// are left out. Pure functions, so it can be tested without a PDF.

export interface RawItem { str: string; x: number; y: number; w: number; size: number; font: string }
export interface RawPage {
  /** Printed page number. */
  page: number
  items: RawItem[]
  /** Pictures drawn on the page (charts, photos, screenshots): [x0, y0, x1, y1] in PDF points. */
  images?: [number, number, number, number][]
}

type M = [number, number, number, number, number, number]
const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
/** Where a page's pictures land, from pdf.js's drawing instructions (each picture fills the unit square of the current transform). */
export function imageBoxes(fn: number[], args: unknown[][], OPS: Record<string, number>): [number, number, number, number][] {
  const out: [number, number, number, number][] = []
  const stack: M[] = []
  let ctm: M = [1, 0, 0, 1, 0, 0]
  const paint = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject])
  for (let i = 0; i < fn.length; i++) {
    const op = fn[i]
    if (op === OPS.save) stack.push(ctm)
    else if (op === OPS.restore) ctm = stack.pop() ?? ctm
    else if (op === OPS.transform) ctm = mul(ctm, args[i] as unknown as M)
    else if (op === OPS.paintFormXObjectBegin) { stack.push(ctm); const m = args[i]?.[0] as unknown as M | undefined; if (m && m.length === 6) ctm = mul(ctm, m) }
    else if (op === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm
    else if (paint.has(op)) {
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]])
      out.push([Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))])
    }
  }
  return out
}
/** A piece of text and its style: 0 plain, 1 bold, 2 italic, 3 bold italic. */
export type Run = [string, number]
export type Block =
  /** Where a printed page starts. */
  | { k: 'page'; page: number }
  /** `box`: the title of a boxed aside (fee table, statute excerpt) rather than a section heading. */
  | { k: 'h'; text: string; box?: boolean }
  /** `box`: set inside a boxed aside. `cont`: in a skim view, the section heading to repeat before it (after an aside). */
  | { k: 'p'; runs: Run[]; box?: boolean; cont?: string }
  | { k: 'li'; runs: Run[]; num?: boolean; lvl?: number; box?: boolean; cont?: string }
  | { k: 'def'; term: string; runs: Run[] }
  | { k: 'terms'; list: string[] }
  /** A table or form, shown as the printed picture of that part of the page. `box`: [x0, y0, x1, y1] in PDF points (y up). `alt`: its text, row by row. */
  | { k: 'img'; page: number; box: [number, number, number, number]; alt: string }

interface Line { x0: number; x1: number; y: number; size: number; items: RawItem[]; text: string; bold: boolean }
type Open = (Block & { k: 'p' | 'li' }) & { x: number; y: number; size: number; tx?: number }

const style = (font: string) => (/bold|black|heavy|semibold|demi/i.test(font) ? 1 : 0) | (/italic|oblique/i.test(font) ? 2 : 0)
const BULLET = /^[•▪●◦■º°]\s*/
/** "1.", "a.", "(b)" at the start of a line. */
const NUMBERED = /^(\d{1,2}[.)]|[a-z][.)]|\([a-z0-9]{1,3}\))\s/
/** "Calibri-BoldItalic" → "Calibri". Box and table text is set in a different family from the body. */
const family = (font: string) => font.replace(/^[A-Z]{6}\+/, '').replace(/[-,](Bold|Italic|Regular|Light|Medium|Semibold|Black|Oblique|Roman|Book).*$/i, '').replace(/(Bold|Italic)+$/i, '')
const LEADERS = /\s*\.{4,}.*$/

/** The size most of the text is set in. */
export function bodySize(pages: RawPage[]): number {
  const count = new Map<number, number>()
  for (const p of pages) for (const it of p.items) { if (it.size < 7.5 || it.size >= 22) continue; const s = Math.round(it.size * 2) / 2; count.set(s, (count.get(s) ?? 0) + it.str.length) }
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11
}

/** The font family most body text is set in. */
export function bodyFamily(pages: RawPage[], body: number): string {
  const count = new Map<string, number>()
  for (const p of pages) for (const it of p.items) if (Math.abs(it.size - body) < 0.8) count.set(family(it.font), (count.get(family(it.font)) ?? 0) + it.str.length)
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

/** Words written with a hyphen somewhere in the text ("self-help"), so a line break at that hyphen keeps it. */
export function hyphenated(pages: RawPage[]): Set<string> {
  const out = new Set<string>()
  for (const p of pages) for (const it of p.items) for (const m of it.str.matchAll(/[A-Za-z]+-[A-Za-z]+/g)) out.add(m[0].toLowerCase())
  return out
}
const KEEP_PREFIX = new Set(['self', 'ex', 'all', 'well', 'non', 'co', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'first', 'second', 'third', 'semi', 'quasi', 'pre', 'post', 'cross', 'long', 'short', 'high', 'low', 'multi', 'off', 'on'])

/** Every word in the pages (lower case), to tell a split word ("pro-fessional") from a compound ("agency-related"). */
export function vocabulary(pages: RawPage[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const p of pages) for (const it of p.items) for (const m of it.str.toLowerCase().matchAll(/[a-z]+/g)) out.set(m[0], (out.get(m[0]) ?? 0) + 1)
  return out
}
let VOCAB = new Map<string, number>()

/** Appends a line's text to a list of runs, joining words split by a line-end hyphen. */
function append(runs: Run[], add: Run[], hy: Set<string>) {
  if (!add.length) return
  const last = runs[runs.length - 1]
  if (last) {
    const m = last[0].match(/([A-Za-z]+)-$/)
    const n = add[0][0].match(/^([a-z]+)(-?)/)
    if (m && n) {
      const a = m[1].toLowerCase(), z = n[1].toLowerCase()
      // A compound: both halves are words found elsewhere, and the joined form isn't.
      // (Each half must appear at least twice: the split fragments themselves appear once.)
      const compound = a.length >= 3 && z.length >= 4 && (VOCAB.get(a) ?? 0) >= 2 && (VOCAB.get(z) ?? 0) >= 2 && !VOCAB.has(a + z)
      // "year-" + "to-date": the next piece is itself hyphenated, so this hyphen is real too.
      const keep = hy.has(`${a}-${z}`) || KEEP_PREFIX.has(a) || compound || n[2] === '-'
      if (!keep) last[0] = last[0].slice(0, -1)
    } else if (/\d-$/.test(last[0]) && /^\d/.test(add[0][0])) { /* "213-620-" + "2072": one number */ }
    else if (!/\s$/.test(last[0])) last[0] += ' '
  }
  for (const r of add) {
    const prev = runs[runs.length - 1]
    if (prev && prev[1] === r[1]) prev[0] += r[0]; else runs.push([r[0], r[1]])
  }
}

/** A line's items as styled runs, with spaces where the gaps are. */
function lineRuns(l: Line): Run[] {
  const runs: Run[] = []
  let end = -Infinity
  for (const it of l.items) {
    const st = style(it.font)
    let t = it.str
    const prev = runs[runs.length - 1]
    // The space between words goes on the earlier piece, so a highlighted term doesn't start with one.
    if (prev && it.x - end > it.size * 0.18 && !/\s$/.test(prev[0]) && !/^\s/.test(t)) { if (prev[1] === 0 || st !== 0) prev[0] += ' '; else t = ' ' + t }
    if (prev && prev[1] === 0 && st !== 0 && /^\s/.test(t) && t.trim()) { prev[0] += t.match(/^\s+/)![0]; t = t.trimStart() }
    if (prev && (prev[1] === st || !t.trim())) prev[0] += t; else runs.push([t, st])
    end = Math.max(end, it.x + it.w)
  }
  // Tidy the spaces: one between words, none at the ends.
  for (const r of runs) r[0] = r[0].replace(/\s+/g, ' ')
  if (runs.length) { runs[0][0] = runs[0][0].replace(/^\s+/, ''); runs[runs.length - 1][0] = runs[runs.length - 1][0].replace(/\s+$/, '') }
  return runs.filter((r) => r[0])
}

/** Groups items into lines: same baseline, split where a wide gap separates columns. */
function lines(items: RawItem[]): Line[] {
  const rows: RawItem[][] = []
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(row[0].y - it.y) <= 1.5) row.push(it); else rows.push([it])
  }
  const out: Line[] = []
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x)
    let cur: RawItem[] = []
    const flush = () => {
      const real = cur.filter((i) => i.str.trim())
      if (real.length) {
        const text = cur.map((i) => i.str).join('')
        out.push({ x0: real[0].x, x1: Math.max(...real.map((i) => i.x + i.w)), y: real[0].y, size: Math.max(...real.map((i) => i.size)), items: cur, text, bold: real.every((i) => style(i.font) & 1) })
      }
      cur = []
    }
    for (const it of row) {
      const prev = cur.filter((i) => i.str.trim()).pop()
      const gap = prev ? it.x - (prev.x + prev.w) : 0
      // A wide gap, or a jump in type size (a margin heading beside the text), starts a new line.
      if (prev && it.str.trim() && !BULLET.test(prev.str.trim()) && (gap > Math.max(prev.size, it.size) * 1.5 || (Math.abs(prev.size - it.size) > 1.5 && gap > 2))) flush()
      cur.push(it)
    }
    flush()
  }
  return out
}

/** The main text column: from the leftmost to the rightmost body-size line (margin text is set smaller or larger). */
function column(ls: Line[], body: number): { left: number; right: number } | undefined {
  const bodyish = ls.filter((l) => l.size > body - 1.6 && l.size < body + 0.8)
  if (!bodyish.length) return undefined
  // A start shared by two or more lines, so one stray line can't stretch the column.
  const starts = new Map<number, number>()
  for (const l of bodyish) { const x = Math.round(l.x0); starts.set(x, (starts.get(x) ?? 0) + 1) }
  const common = [...starts.entries()].filter(([, n]) => n >= 2).map(([x]) => x)
  const left = common.length ? Math.min(...common) : Math.min(...bodyish.map((l) => l.x0))
  const right = Math.max(...bodyish.filter((l) => l.x0 >= left - 3).map((l) => l.x1))
  return { left, right }
}

/** One page, before joining with its neighbours: the main-column blocks and the margin blocks. */
function pageBlocks(p: RawPage, body: number, fam: string, hy: Set<string>, carry: { rel: number | null }, opening: boolean): { main: (Block & { top: number })[]; side: (Block & { top: number })[] } {
  // Some pages draw their text twice (overprint): keep one copy.
  const seen = new Set<string>()
  let items = p.items.filter((i) => {
    const key = `${i.str}|${Math.round(i.x * 2)}|${Math.round(i.y * 2)}`
    if (seen.has(key)) return false
    seen.add(key)
    return i.size >= 7.5 && i.size < 22 && !/^\s*click to watch\s*$/i.test(i.str)
  })
  // Stray bullet marks (left over under boxes, with no item text beside them) are dropped.
  items = items.filter((b) => !/^\s*[•▪●◦■º°]\s*$/.test(b.str) || items.some((t) => t !== b && t.str.trim() && !/^\s*[•▪●◦■º°]\s*$/.test(t.str) && Math.abs(t.y - b.y) <= 1.5 && t.x > b.x && t.x - (b.x + b.w) < 40))
  // Running head (page number and book or chapter name) and a bare page number at the foot.
  const top = Math.max(...items.filter((i) => i.str.trim()).map((i) => i.y))
  const head = items.filter((i) => i.str.trim() && i.y >= top - 3)
  if (head.length && head.every((i) => i.size < 15)) items = items.filter((i) => i.y < top - 3)
  const bottom = Math.min(...items.filter((i) => i.str.trim()).map((i) => i.y))
  const foot = items.filter((i) => i.str.trim() && i.y <= bottom + 3)
  if (foot.length && foot.every((i) => /^\s*\d+\s*$/.test(i.str))) items = items.filter((i) => i.y > bottom + 3)

  let ls = lines(items)
  const col = column(ls, body)
  // A printed form shrunk onto the page (text under 5.5 points): shown as its picture.
  const formItems = p.items.filter((i) => i.size < 5.5 && i.str.trim())
  const form: (Block & { top: number })[] = formItems.reduce((a, i) => a + i.str.length, 0) > 300 ? [{
    k: 'img', page: p.page, alt: 'Form',
    box: [Math.min(...formItems.map((i) => i.x)) - 8, Math.min(...formItems.map((i) => i.y)) - 8, Math.max(...formItems.map((i) => i.x + i.w)) + 8, Math.max(...formItems.map((i) => i.y + i.size)) + 8],
    top: Math.max(...formItems.map((i) => i.y + i.size)) + 8,
  }] : []
  if (!col) return { main: form, side: [] }
  // Charts, photos and screenshots in the text column (small icons and video thumbnails left out).
  const pics: (Block & { top: number })[] = (opening ? [] : p.images ?? [])
    .filter(([x0, y0, x1, y1]) => x1 - x0 >= 140 && y1 - y0 >= 70 && x1 > col.left + 40 && x0 < col.right - 40)
    .filter((b) => !form.some((f) => f.k === 'img' && b[0] >= f.box[0] - 20 && b[2] <= f.box[2] + 20 && b[1] >= f.box[1] - 20 && b[3] <= f.box[3] + 20))
    .map(([x0, y0, x1, y1]) => ({ k: 'img' as const, page: p.page, alt: 'Picture', box: [x0 - 2, y0 - 2, x1 + 2, y1 + 2] as [number, number, number, number], top: y1 + 2 }))
  // Main-column lines reach into the column; margin lines sit wholly outside it.
  const inMain = (l: Line) => l.x0 >= col.left - 45 && l.x0 < col.right - 40 && l.x1 <= col.right + 10 && l.x1 > col.left + 15
  const main: (Block & { top: number })[] = [...form, ...pics]
  const side: (Block & { top: number })[] = []

  // Tables: a box (lines set in a non-body font) with rows of several cells holding amounts.
  // They're shown as their printed picture, which keeps every row and column exactly right.
  const boxy = (l: Line) => {
    const real = l.items.filter((i) => i.str.trim())
    const other = real.filter((i) => family(i.font) !== fam).reduce((a, i) => a + i.str.length, 0)
    return other > real.reduce((a, i) => a + i.str.length, 0) / 2
  }
  const mainLines = ls.filter(inMain).sort((a, b) => b.y - a.y || a.x0 - b.x0)
  const groups: Line[][] = []
  for (const l of mainLines) {
    const g = groups[groups.length - 1]
    if (boxy(l) && g && boxy(g[g.length - 1]) && g[g.length - 1].y - l.y <= 30) g.push(l)
    else if (boxy(l)) groups.push([l])
  }
  const tableLines = new Set<Line>()
  for (const g of groups) {
    const rows = new Map<number, Line[]>()
    for (const l of g) { const k = [...rows.keys()].find((y) => Math.abs(y - l.y) <= 1.5) ?? l.y; rows.set(k, [...(rows.get(k) ?? []), l]) }
    const multi = [...rows.values()].filter((r) => r.length >= 2)
    const amounts = multi.filter((r) => r.some((l) => /\$\s?\d|\d\s?%|^\s*\d[\d,.]*\s*$/.test(l.text)))
    if (multi.length < 3 || amounts.length < 2) continue
    g.forEach((l) => tableLines.add(l))
    const alt = [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, r]) => r.sort((a, b) => a.x0 - b.x0).map((l) => l.text.trim()).join(' · ')).join('\n')
    const y1 = Math.max(...g.map((l) => l.y + l.size))
    main.push({ k: 'img', page: p.page, alt, box: [Math.min(...g.map((l) => l.x0)) - 10, Math.min(...g.map((l) => l.y)) - 8, Math.max(...g.map((l) => l.x1)) + 10, y1 + 8], top: y1 + 8 })
  }
  ls = ls.filter((l) => !tableLines.has(l))

  // Key-term lists sit beside a "Key Terms" heading in the margin.
  const ktHead = ls.find((l) => !inMain(l) && l.size >= body + 2.5 && /key\s*terms/i.test(l.text))
  // Dot leaders ("agent ...... pg. 21") mark a key-term line anywhere below the heading; plain bold terms must sit beside it.
  const ktLine = (l: Line) => !!ktHead && l.bold && Math.abs(l.size - body) < 0.8 && l.y <= ktHead.y + ktHead.size * 2.6 &&
    (LEADERS.test(l.text) || (l.y >= ktHead.y - 160 && l.x1 - l.x0 < (col.right - col.left) * 0.6))

  let open: Open | undefined
  let listBase = 0
  let terms: { x: number; y: number; t: string; led?: boolean }[] | undefined
  const close = () => {
    if (terms?.length) {
      const cols = [...terms].sort((a, b) => (Math.abs(a.x - b.x) > 8 ? a.x - b.x : b.y - a.y))
      const list: string[] = []
      // A term wrapped onto a second line (closer than the gap between terms) joins its first line.
      let prev: { x: number; y: number; led?: boolean } | undefined
      for (const t of cols) {
        // (A term ending in "…… pg. N" is complete.)
        const wrapped = prev && !prev.led && Math.abs(prev.x - t.x) < 8 && prev.y - t.y < body * 1.1
        if ((/^\(/.test(t.t) || wrapped) && list.length) list[list.length - 1] += ' ' + t.t; else list.push(t.t)
        prev = t
      }
      main.push({ k: 'terms', list, top: Math.max(...terms.map((t) => t.y)) + body })
    }
    terms = undefined
    open = undefined
  }
  for (const l of ls.filter(inMain)) {
    if (ktLine(l)) {
      if (!terms) { close(); terms = [] }
      // Two columns of terms can arrive as one line: split at each "pg. N".
      const led = LEADERS.test(l.text)
      l.text.split(/\.{4,}\s*pg\.?\s*\d+/i).map((t) => t.replace(LEADERS, '').trim()).filter(Boolean).forEach((t, k) => terms!.push({ x: l.x0 + k * 200, y: l.y, t, led }))
      continue
    }
    if (terms) close()
    if (l.size >= body + 2.5) { close(); main.push({ k: 'h', text: l.text.trim(), top: l.y + l.size }); continue }
    const runs = lineRuns(l)
    if (!runs.length) continue
    const bullet = BULLET.test(runs[0][0])
    const numbered = !bullet && NUMBERED.test(runs[0][0])
    if (bullet || numbered) {
      if (bullet) { runs[0][0] = runs[0][0].replace(BULLET, ''); if (!runs[0][0]) runs.shift() }
      const marks = l.items.filter((i) => i.str.trim())
      const tx = (bullet ? marks.find((i) => !/^[•▪●◦■]$/.test(i.str.trim())) : marks.find((i) => !NUMBERED.test(i.str.trim() + ' ') || marks.indexOf(i) > 0))?.x ?? l.x0
      // Nesting follows the indent (the book's sub-bullet symbols aren't consistent).
      // A list carried over from the previous page keeps its indent (measured from the text column: left and right pages differ).
      const prevLi = main[main.length - 1]
      const base = prevLi?.k === 'li' ? listBase : !main.some((m) => m.k !== 'img') && carry.rel != null ? col.left + carry.rel : l.x0
      listBase = base
      const lvl = l.x0 > base + 30 ? 2 : l.x0 > base + 8 ? 1 : 0
      close()
      open = { k: 'li', runs: [], x: l.x0, y: l.y, size: l.size, tx, ...(numbered ? { num: true } : {}), ...(lvl ? { lvl } : {}), ...(boxy(l) ? { box: true } : {}) }
      append(open.runs, runs, hy)
      main.push(Object.assign(open, { top: l.y + l.size }))
      continue
    }
    // Lines of one paragraph are closer than the gap between paragraphs (box text is set smaller and tighter).
    const near = open && open.y - l.y <= Math.max(open.size, l.size) * 1.45
    // A bullet's wrapped lines sit indented under its text (or, if the bullet and text came as one piece, just indented).
    const fits = open && (open.k === 'li' ? l.x0 > open.x + 1 && l.x0 < Math.max(open.tx ?? 0, open.x + 24) + 6 : Math.abs(l.x0 - open.x) < 4)
    if (open && near && fits) { append(open.runs, runs, hy); open.y = l.y; continue }
    close()
    open = { k: 'p', runs: [], x: l.x0, y: l.y, size: l.size, ...(boxy(l) ? { box: true } : {}) }
    append(open.runs, runs, hy)
    main.push(Object.assign(open, { top: l.y + l.size }))
  }
  close()
  const lastMain = main[main.length - 1]
  carry.rel = lastMain?.k === 'li' ? listBase - col.left : null

  // The margin: headings (large) and glossary definitions (small, the term in bold first).
  let sh: { block: Block & { top: number }; y: number; size: number; term: boolean } | undefined
  for (const l of ls.filter((x) => !inMain(x))) {
    const near = sh && sh.y - l.y <= l.size * 1.6 && Math.abs(sh.size - l.size) < 1
    if (l.size > body + 0.5) {
      // Stacked heading lines (and figure captions like "Figure 1 / Form 150 / Purchase Agreement") read as one.
      if (sh && sh.block.k === 'h' && Math.abs(sh.size - l.size) < 1 && sh.y - l.y <= l.size * 2.4) { sh.block.text += ' ' + l.text.trim(); sh.y = l.y; continue }
      const b = { k: 'h' as const, text: l.text.trim(), top: l.y + l.size }
      side.push(b); sh = { block: b, y: l.y, size: l.size, term: false }; continue
    }
    const runs = lineRuns(l)
    if (!runs.length) continue
    if (near && sh!.block.k === 'def') {
      const d = sh!.block
      if (l.bold && sh!.term) d.term += ' ' + l.text.trim()
      else if (l.bold && d.runs.length) { sh = undefined }
      else { append(d.runs, runs, hy); sh!.term = false }
      if (sh) { sh.y = l.y; continue }
    }
    const b = { k: 'def' as const, term: l.bold ? l.text.trim() : '', runs: l.bold ? [] : runs, top: l.y + l.size }
    side.push(b); sh = { block: b, y: l.y, size: l.size, term: l.bold }
  }
  main.sort((a, b) => b.top - a.top)
  // A margin note with no bold term reads as a plain paragraph.
  return { main, side: side.map((b) => (b.k === 'def' && !b.term ? { k: 'p', runs: b.runs, top: b.top } : b.k === 'def' && !b.runs.length ? { k: 'h', text: b.term, top: b.top } : b)) }
}

const words = (s: string) => (s.match(/[A-Za-z]{3,}/g) ?? []).length
const ends = (runs: Run[]) => /[.:;?!"”)\]]\s*$/.test(runs[runs.length - 1]?.[0] ?? '.')

/** A run of pages (a chapter) as one flow of blocks. */
export function reflow(pages: RawPage[]): Block[] {
  const body = bodySize(pages)
  const fam = bodyFamily(pages, body)
  const hy = hyphenated(pages)
  VOCAB = vocabulary(pages)
  const out: Block[] = []
  let last: (Block & { k: 'p' | 'li' }) | undefined
  let lastKind: Block['k'] | undefined
  const carry = { rel: null as number | null }
  for (const p of pages) {
    const { main, side } = pageBlocks(p, body, fam, hy, carry, p === pages[0])
    // A sentence carried over from the previous page joins its paragraph or bullet.
    const fi = main.findIndex((m) => m.k !== 'img')
    const first = main[fi]
    if (last && first?.k === 'p' && !ends(last.runs) && /^[a-z(“"'’,;]/.test(first.runs[0]?.[0] ?? '')) {
      append(last.runs, first.runs, hy)
      main.splice(fi, 1)
    }
    // Margin blocks go just before the main-column block they sit beside.
    const flow: Block[] = []
    let si = 0
    const sides = side.sort((a, b) => b.top - a.top)
    for (const m of main) {
      // Never split a list: a margin box beside a list item waits until the list ends.
      const midList = m.k === 'li' && (flow.length ? flow[flow.length - 1].k : lastKind) === 'li'
      // A margin heading sits level with its paragraph, give or take a few points.
      // A table's title sits in the margin anywhere along the table's height.
      const reach = m.k === 'img' ? m.box[1] : m.top - 8
      // (Only definitions wait for a list to end; a margin title beside a list belongs where it is.)
      while (si < sides.length && sides[si].top >= reach && !(midList && sides[si].k === 'def')) {
        const sb = strip(sides[si++])
        // A margin title beside a box or table is that aside's title.
        flow.push(sb.k === 'h' && (m.k === 'img' || ('box' in m && m.box)) ? { ...sb, box: true } : sb)
      }
      flow.push(strip(m))
    }
    while (si < sides.length) flow.push(strip(sides[si++]))
    out.push({ k: 'page', page: p.page }, ...flow)
    const tail = [...flow].reverse().find((b) => b.k === 'p' || b.k === 'li' || b.k === 'h')
    last = tail && (tail.k === 'p' || tail.k === 'li') && main.length ? tail : undefined
    lastKind = flow[flow.length - 1]?.k ?? lastKind
  }
  return out
}

function strip<B extends Block>(b: B & { top?: number; x?: number; y?: number; size?: number; tx?: number }): Block {
  const { top: _t, x: _x, y: _y, size: _s, tx: _tx, ...rest } = b
  return rest as unknown as Block
}

/** Plain text of a block, for search and tests. */
export const blockText = (b: Block): string =>
  (('cont' in b && b.cont) ? `# ${b.cont}\n` : '') + (b.k === 'page' ? `[p. ${b.page}]` : b.k === 'img' ? `[table: ${b.alt.replace(/\n/g, ' / ')}]` : b.k === 'h' ? `# ${b.text}` : b.k === 'terms' ? `Terms: ${b.list.join(' | ')}` : b.k === 'def' ? `> ${b.term}: ${b.runs.map((r) => r[0]).join('')}` : `${b.k === 'li' ? '  '.repeat(b.lvl ?? 0) + (b.num ? '' : '• ') : ''}${b.runs.map((r) => r[0]).join('')}`)

/** The book's own chapter quizzes ("Quiz 1 Covering Chapters 1-3 is located on page 606."): optional, not required. */
export const isBookQuiz = (b: Block) => b.k === 'p' && /^\s*Quiz \d+ Covering Chapters/i.test(b.runs.map((r) => r[0]).join(''))

/** Bold that isn't a key term: the publisher's form references ("RPI Form 404"). */
const notKey = (t: string) => /^\s*(RPI|RPI Form|Form)\b/.test(t) || t.trim().length <= 2
/**
 * Sentences worth keeping when skimming, beyond the bold key terms: the exam's kind of facts.
 * Numbers (amounts, deadlines, percentages, sizes), rules ("required", "may not", "exempt",
 * "unless"…), and terms defined in passing ("known as", "called").
 */
export function important(sentence: string): boolean {
  // Addresses, phone numbers and web addresses aren't exam material.
  if (/\b(Blvd|Street|Suite|Room|Avenue|Ave\.)\b|\b[A-Z]{2} \d{5}\b|\(\d{3}\)|\d{3}-\d{3}-\d{4}|www\.|https?:/.test(sentence)) return false
  const t = sentence.replace(/\[[^\]]*\]/g, ' ').replace(/\b(Chapter|Form|Section|§|Title|Code)\s*§?\s*[\d.()a-z-]+/gi, ' ')
  if (/\d/.test(t)) return true
  if (/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|eighteen|twenty|thirty|forty|fifty|sixty|ninety|one-half|half|a third|a quarter)[- ](\w+[- ])?(years?|months?|days?|hours?|weeks?|percent|feet|foot|units?|times|courses?|semesters?|consecutive)\b/i.test(t)) return true
  if (/\b(required?|requires|requirements?|must|needs? to|may not|cannot|can ?not|shall|prohibit\w*|illegal|unlawful|void(able)?|exempt\w*|unless|except|only if|at least|no more than|at most|within|liable|liability|guilty|penalt\w+|punishable|fine[ds]?|revok\w+|revocation|suspen\w+|disciplin\w+)\b/i.test(t)) return true
  return /\b(is|are) (called|known as|referred to as|defined as)\b|\balso (called|known as)\b/i.test(t)
}

const sentences = (text: string) => {
  const cuts = [0]
  for (const m of text.matchAll(/[.!?:][”"’)]?\s+(?=[A-Z“"(])/g)) cuts.push(m.index! + m[0].length)
  cuts.push(text.length)
  return cuts.slice(0, -1).map((a, i) => [a, cuts[i + 1]] as [number, number])
}

/** The runs between two character offsets. */
function slice(runs: Run[], ranges: [number, number][]): Run[] {
  const out: Run[] = []
  for (const [a, b] of ranges) {
    let pos = 0
    for (const [t, st] of runs) {
      const s0 = pos
      pos += t.length
      const x = Math.max(a, s0), y = Math.min(b, pos)
      if (x >= y) continue
      const piece = t.slice(x - s0, y - s0)
      const last = out[out.length - 1]
      if (last && last[1] === st) last[0] += piece; else out.push([piece, st])
    }
  }
  if (out.length) out[out.length - 1][0] = out[out.length - 1][0].trimEnd()
  return out
}

/** Skim view of a paragraph: the sentences with a key term or an exam-type fact (plus its last sentence when it introduces a list). */
export function skimRuns(runs: Run[], withLast = false): Run[] {
  const text = runs.map((r) => r[0]).join('')
  const bold: [number, number][] = []
  let at = 0
  for (const [t, st] of runs) { if ((st & 1) === 1 && !notKey(t)) bold.push([at, at + t.length]); at += t.length }
  const ss = sentences(text)
  const keep = ss.filter(([a, b], i) => bold.some(([x, y]) => x < b && y > a) || important(text.slice(a, b)) || (withLast && i === ss.length - 1))
  return keep.length === ss.length ? runs : slice(runs, keep)
}

const runsOf = (b: Block) => (b.k === 'p' || b.k === 'li' || b.k === 'def' ? b.runs : [])
const hasKey = (b: Block) => runsOf(b).some(([t, st]) => (st & 1) === 1 && !notKey(t))
const textOf = (b: Block) => runsOf(b).map((r) => r[0]).join('')

/**
 * Skim view, enough to pass the open-book final and to know the facts the state exam asks:
 * headings, definitions, key-term lists, tables (as printed), the chapter summary in full, and
 * from the rest the sentences with a bold key term or an exam-type fact. A list is kept whole
 * when its lead-in or any item matters (with the lead-in), so a list never loses its context.
 * Everything kept is the book's own wording. Returns each block as shown, or null when hidden.
 */
/** A sentence's fingerprint: a short hash of its letters and digits (the app stores these, never the book's text). */
export function fingerprint(text: string): string {
  const t = text.toLowerCase().replace(/[^a-z0-9]+/g, '')
  let h = 0x811c9dc5
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(36)
}

/** The units a chapter's skim is picked from: each sentence of a paragraph, each list item, each table and definition. */
export function units(blocks: Block[]): { i: number; range?: [number, number]; text: string; id: string }[] {
  const out: { i: number; range?: [number, number]; text: string; id: string }[] = []
  blocks.forEach((b, i) => {
    if (b.k === 'p') for (const [a, z] of sentences(textOf(b))) { const t = textOf(b).slice(a, z).trim(); if (t) out.push({ i, range: [a, z], text: t, id: fingerprint(t) }) }
    else if (b.k === 'li' || b.k === 'def') { const t = b.k === 'def' ? `${b.term}: ${textOf(b)}` : textOf(b); out.push({ i, text: t, id: fingerprint(t) }) }
    else if (b.k === 'img') out.push({ i, text: `[${b.alt.split('\n')[0]}]`, id: fingerprint(b.alt) })
    else if (b.k === 'terms') out.push({ i, text: `Terms: ${b.list.join(', ')}`, id: fingerprint(b.list.join(' ')) })
  })
  // A repeated sentence (summaries restate, lists repeat items) gets its occurrence number: "abc", then "abc.2".
  const seen = new Map<string, number>()
  for (const u of out) { const n = (seen.get(u.id) ?? 0) + 1; seen.set(u.id, n); if (n > 1) u.id = `${u.id}.${n}` }
  return out
}

/**
 * Hand-picked skim: only the sentences, list items, definitions and tables whose fingerprints
 * were chosen for the state exam (against DRE's exam outline). Headings show when something
 * under them does.
 */
export function pickedView(blocks: Block[], picks: Set<string>): (Block | null)[] {
  const out: (Block | null)[] = blocks.map((b) => (b.k === 'page' ? b : null))
  const keep = new Map<number, [number, number][]>()
  for (const u of units(blocks)) {
    if (!picks.has(u.id)) continue
    if (u.range) keep.set(u.i, [...(keep.get(u.i) ?? []), u.range]); else out[u.i] = blocks[u.i]
  }
  for (const [i, ranges] of keep) { const b = blocks[i] as Block & { k: 'p' }; out[i] = { ...b, runs: slice(b.runs, ranges) } }
  for (let i = 0; i < out.length; i++) {
    const b = out[i]
    if (b && (b.k === 'p' || b.k === 'li')) out[i] = { ...b, runs: b.runs.map(([t, st]) => [t.replace(/\s*\[See [^\]]*\]/g, ''), st] as Run).filter(([t]) => t) }
  }
  return tidyHeadings(out, blocks)
}

/**
 * Headings in a skim view: a section heading shows when something under it does; an aside's
 * title (a fee table, a statute box) only with the aside; form captions never. Text that follows
 * an aside gets its section's heading again, so it isn't read as part of the aside.
 */
function tidyHeadings(out: (Block | null)[], blocks: Block[]): (Block | null)[] {
  let section: string | undefined
  let inAside = false
  for (let i = 0; i < blocks.length; i++) {
    const h = blocks[i]
    if (h.k === 'h') {
      out[i] = null
      if (/^(Form|Figure)\s+\d/i.test(h.text) || /^chapter \d+ key terms$/i.test(h.text)) continue
      let shown = false
      for (let j = i + 1; j < blocks.length && blocks[j].k !== 'h'; j++) {
        const b = blocks[j]
        if (!out[j] || b.k === 'page') continue
        if (!h.box || b.k === 'img' || ('box' in b && b.box)) shown = true
        break
      }
      if (shown) out[i] = h
      if (h.box) inAside = true; else { section = h.text; inAside = false }
      continue
    }
    const b = out[i]
    if (inAside && b && (b.k === 'p' || b.k === 'li') && !b.box) {
      inAside = false
      if (section) out[i] = { ...b, cont: section }
    }
  }
  return out
}

/** Do the picks fit this book (at least half of them found)? A different edition falls back to the rules. */
export const picksMatch = (blocks: Block[], picks: Set<string>) => picks.size > 0 && units(blocks).filter((u) => picks.has(u.id)).length >= picks.size / 2

export function skimView(blocks: Block[], picks?: Set<string>): (Block | null)[] {
  // Hand-picked when the picks match this book; otherwise the rules below.
  if (picks && picksMatch(blocks, picks)) return pickedView(blocks, picks)
  const out: (Block | null)[] = blocks.map(() => null)
  let summary = false, preview = false
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]
    // "Learning Objectives" previews the chapter; the facts come later.
    if (b.k === 'h') { summary = /summary/i.test(b.text); preview = /learning objectives/i.test(b.text); out[i] = b; continue }
    if (preview && b.k !== 'page') continue
    // Tables and forms carry facts; pictures (screenshots, photos) are left to Full text.
    if (b.k === 'img' && b.alt === 'Picture') continue
    if (b.k === 'page' || b.k === 'def' || b.k === 'terms' || b.k === 'img' || summary || isBookQuiz(b)) { out[i] = b; continue }
    if (b.k === 'li') {
      // The whole run of list items, and the paragraph that introduces it.
      let j = i
      while (j < blocks.length && (blocks[j].k === 'li' || (blocks[j].k === 'page' && blocks[j + 1]?.k === 'li'))) j++
      const items = blocks.slice(i, j)
      const lead = i > 0 && blocks[i - 1].k === 'p' ? i - 1 : -1
      const leadText = lead >= 0 ? textOf(blocks[lead]) : ''
      const leadKeeps = lead >= 0 && /:\s*$/.test(leadText) && (hasKey(blocks[lead]) || important(leadText.split(/(?<=[.!?])\s+/).pop() ?? ''))
      if (leadKeeps || items.some((x) => hasKey(x) || important(textOf(x)))) {
        for (let k = i; k < j; k++) out[k] = blocks[k]
        if (lead >= 0) { const lb = blocks[lead] as Block & { k: 'p' }; out[lead] = { ...lb, runs: skimRuns(lb.runs, true) } }
      }
      i = j - 1
      continue
    }
    if (b.k === 'p') {
      const r = skimRuns(b.runs)
      if (r.length && r.some(([t]) => t.trim())) out[i] = { ...b, runs: r }
      // A paragraph left with nothing still shows when it introduces a list that's kept (handled above).
      if (r.length === b.runs.length && !hasKey(b) && !sentences(textOf(b)).some(([x, y]) => important(textOf(b).slice(x, y)))) out[i] = null
    }
  }
  // Cross-references to forms and chapters ("[See RPI Form 404]") are left out of the skim.
  for (let i = 0; i < out.length; i++) {
    const b = out[i]
    if (b && (b.k === 'p' || b.k === 'li')) {
      const runs = b.runs.map(([t, st]) => [t.replace(/\s*\[See [^\]]*\]/g, ''), st] as Run).filter(([t]) => t)
      out[i] = runs.some(([t]) => t.trim()) ? { ...b, runs } : null
    }
  }
  return tidyHeadings(out, blocks)
}
