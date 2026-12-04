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
}
/** A piece of text and its style: 0 plain, 1 bold, 2 italic, 3 bold italic. */
export type Run = [string, number]
export type Block =
  /** Where a printed page starts. `fig`: the page has a figure, form or table that reads better as the original page. */
  | { k: 'page'; page: number; fig?: boolean }
  | { k: 'h'; text: string }
  | { k: 'p'; runs: Run[] }
  | { k: 'li'; runs: Run[]; num?: boolean }
  | { k: 'def'; term: string; runs: Run[] }
  | { k: 'terms'; list: string[] }

interface Line { x0: number; x1: number; y: number; size: number; items: RawItem[]; text: string; bold: boolean }
type Open = (Block & { k: 'p' | 'li' }) & { x: number; y: number; size: number; tx?: number }

const style = (font: string) => (/bold|black|heavy|semibold|demi/i.test(font) ? 1 : 0) | (/italic|oblique/i.test(font) ? 2 : 0)
const BULLET = /^[•▪●◦■]\s*/
const NUMBERED = /^(\d{1,2}[.)]|\([a-z0-9]{1,3}\))\s/
const LEADERS = /\s*\.{4,}.*$/

/** The size most of the text is set in. */
export function bodySize(pages: RawPage[]): number {
  const count = new Map<number, number>()
  for (const p of pages) for (const it of p.items) { if (it.size < 7.5 || it.size >= 22) continue; const s = Math.round(it.size * 2) / 2; count.set(s, (count.get(s) ?? 0) + it.str.length) }
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11
}

/** Words written with a hyphen somewhere in the text ("self-help"), so a line break at that hyphen keeps it. */
export function hyphenated(pages: RawPage[]): Set<string> {
  const out = new Set<string>()
  for (const p of pages) for (const it of p.items) for (const m of it.str.matchAll(/[A-Za-z]+-[A-Za-z]+/g)) out.add(m[0].toLowerCase())
  return out
}
const KEEP_PREFIX = new Set(['self', 'ex', 'all', 'well', 'non', 'co', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'first', 'second', 'third', 'semi', 'quasi', 'pre', 'post', 'cross', 'long', 'short', 'high', 'low', 'multi', 'off', 'on'])

/** Appends a line's text to a list of runs, joining words split by a line-end hyphen. */
function append(runs: Run[], add: Run[], hy: Set<string>) {
  if (!add.length) return
  const last = runs[runs.length - 1]
  if (last) {
    const m = last[0].match(/([A-Za-z]+)-$/)
    const n = add[0][0].match(/^([a-z]+)/)
    if (m && n) {
      const keep = hy.has(`${m[1]}-${n[1]}`.toLowerCase()) || KEEP_PREFIX.has(m[1].toLowerCase())
      if (!keep) last[0] = last[0].slice(0, -1)
    } else if (!/\s$/.test(last[0])) last[0] += ' '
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
function pageBlocks(p: RawPage, body: number, hy: Set<string>): { main: (Block & { top: number })[]; side: (Block & { top: number })[]; fig: boolean } {
  // Some pages draw their text twice (overprint): keep one copy.
  const seen = new Set<string>()
  let items = p.items.filter((i) => {
    const key = `${i.str}|${Math.round(i.x * 2)}|${Math.round(i.y * 2)}`
    if (seen.has(key)) return false
    seen.add(key)
    return i.size >= 7.5 && i.size < 22 && !/^\s*click to watch\s*$/i.test(i.str)
  })
  // Running head (page number and book or chapter name) and a bare page number at the foot.
  const top = Math.max(...items.filter((i) => i.str.trim()).map((i) => i.y))
  const head = items.filter((i) => i.str.trim() && i.y >= top - 3)
  if (head.length && head.every((i) => i.size < 15)) items = items.filter((i) => i.y < top - 3)
  const bottom = Math.min(...items.filter((i) => i.str.trim()).map((i) => i.y))
  const foot = items.filter((i) => i.str.trim() && i.y <= bottom + 3)
  if (foot.length && foot.every((i) => /^\s*\d+\s*$/.test(i.str))) items = items.filter((i) => i.y > bottom + 3)

  const ls = lines(items)
  const col = column(ls, body)
  const tiny = p.items.reduce((a, i) => a + (i.size < 7 ? i.str.length : 0), 0)
  if (!col) return { main: [], side: [], fig: true }
  // Main-column lines reach into the column; margin lines sit wholly outside it.
  const inMain = (l: Line) => l.x0 >= col.left - 45 && l.x0 < col.right - 40 && l.x1 <= col.right + 10 && l.x1 > col.left + 15
  const main: (Block & { top: number })[] = []
  const side: (Block & { top: number })[] = []

  // Key-term lists sit beside a "Key Terms" heading in the margin.
  const ktHead = ls.find((l) => !inMain(l) && l.size >= body + 2.5 && /key\s*terms/i.test(l.text))
  // Dot leaders ("agent ...... pg. 21") mark a key-term line anywhere below the heading; plain bold terms must sit beside it.
  const ktLine = (l: Line) => !!ktHead && l.bold && Math.abs(l.size - body) < 0.8 && l.y <= ktHead.y + ktHead.size * 2.6 &&
    (LEADERS.test(l.text) || (l.y >= ktHead.y - 160 && l.x1 - l.x0 < (col.right - col.left) * 0.6))

  let open: Open | undefined
  let terms: { x: number; y: number; t: string }[] | undefined
  const close = () => {
    if (terms?.length) {
      const cols = [...terms].sort((a, b) => (Math.abs(a.x - b.x) > 8 ? a.x - b.x : b.y - a.y))
      const list: string[] = []
      for (const t of cols) if (/^\(/.test(t.t) && list.length) list[list.length - 1] += ' ' + t.t; else list.push(t.t)
      main.push({ k: 'terms', list, top: Math.max(...terms.map((t) => t.y)) + body })
    }
    terms = undefined
    open = undefined
  }
  for (const l of ls.filter(inMain)) {
    if (ktLine(l)) {
      if (!terms) { close(); terms = [] }
      // Two columns of terms can arrive as one line: split at each "pg. N".
      l.text.split(/\.{4,}\s*pg\.?\s*\d+/i).map((t) => t.replace(LEADERS, '').trim()).filter(Boolean).forEach((t, k) => terms!.push({ x: l.x0 + k * 200, y: l.y, t }))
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
      close()
      open = { k: 'li', runs: [], x: l.x0, y: l.y, size: l.size, tx, ...(numbered ? { num: true } : {}) }
      append(open.runs, runs, hy)
      main.push(Object.assign(open, { top: l.y + l.size }))
      continue
    }
    const near = open && open.y - l.y <= body * 1.5
    // A bullet's wrapped lines sit indented under its text (or, if the bullet and text came as one piece, just indented).
    const fits = open && (open.k === 'li' ? l.x0 > open.x + 1 && l.x0 < Math.max(open.tx ?? 0, open.x + 24) + 6 : Math.abs(l.x0 - open.x) < 4)
    if (open && near && fits) { append(open.runs, runs, hy); open.y = l.y; continue }
    close()
    open = { k: 'p', runs: [], x: l.x0, y: l.y, size: l.size }
    append(open.runs, runs, hy)
    main.push(Object.assign(open, { top: l.y + l.size }))
  }
  close()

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
  // How much of the page's text made it into blocks: a figure or table leaves words behind.
  const kept = words([...main, ...side].map((b) => blockText(b)).join(' '))
  const all = words(ls.filter((l) => l.size > body - 1.6 || inMain(l)).map((l) => l.text.replace(LEADERS, '')).join(' '))
  const fig = tiny > 300 || kept < all * 0.9 || kept < 60
  // A margin note with no bold term reads as a plain paragraph.
  return { fig, main, side: side.map((b) => (b.k === 'def' && !b.term ? { k: 'p', runs: b.runs, top: b.top } : b.k === 'def' && !b.runs.length ? { k: 'h', text: b.term, top: b.top } : b)) }
}

const words = (s: string) => (s.match(/[A-Za-z]{3,}/g) ?? []).length
const ends = (runs: Run[]) => /[.:;?!"”)\]]\s*$/.test(runs[runs.length - 1]?.[0] ?? '.')

/** A run of pages (a chapter) as one flow of blocks. */
export function reflow(pages: RawPage[]): Block[] {
  const body = bodySize(pages)
  const hy = hyphenated(pages)
  const out: Block[] = []
  let last: (Block & { k: 'p' | 'li' }) | undefined
  for (const p of pages) {
    const { main, side, fig } = pageBlocks(p, body, hy)
    // A sentence carried over from the previous page joins its paragraph or bullet.
    const first = main[0]
    if (last && first?.k === 'p' && !ends(last.runs) && /^[a-z(“"'’,;]/.test(first.runs[0]?.[0] ?? '')) {
      append(last.runs, first.runs, hy)
      main.shift()
    }
    // Margin blocks go just before the main-column block they sit beside.
    const flow: Block[] = []
    let si = 0
    const sides = side.sort((a, b) => b.top - a.top)
    for (const m of main) {
      // Never split a list: a margin box beside a list item waits until the list ends.
      const midList = m.k === 'li' && flow[flow.length - 1]?.k === 'li'
      while (!midList && si < sides.length && sides[si].top + 2 >= m.top) flow.push(strip(sides[si++]))
      flow.push(strip(m))
    }
    while (si < sides.length) flow.push(strip(sides[si++]))
    out.push({ k: 'page', page: p.page, ...(fig ? { fig: true } : {}) }, ...flow)
    const tail = [...flow].reverse().find((b) => b.k === 'p' || b.k === 'li' || b.k === 'h')
    last = tail && (tail.k === 'p' || tail.k === 'li') && main.length ? tail : undefined
  }
  return out
}

function strip<B extends Block>(b: B & { top?: number; x?: number; y?: number; size?: number; tx?: number }): Block {
  const { top: _t, x: _x, y: _y, size: _s, tx: _tx, ...rest } = b
  return rest as unknown as Block
}

/** Plain text of a block, for search and tests. */
export const blockText = (b: Block): string =>
  b.k === 'page' ? `[p. ${b.page}]` : b.k === 'h' ? `# ${b.text}` : b.k === 'terms' ? `Terms: ${b.list.join(' | ')}` : b.k === 'def' ? `> ${b.term}: ${b.runs.map((r) => r[0]).join('')}` : `${b.k === 'li' && !b.num ? '• ' : ''}${b.runs.map((r) => r[0]).join('')}`

/** The book's own chapter quizzes ("Quiz 1 Covering Chapters 1-3 is located on page 606."): optional, not required. */
export const isBookQuiz = (b: Block) => b.k === 'p' && /^\s*Quiz \d+ Covering Chapters/i.test(b.runs.map((r) => r[0]).join(''))

/**
 * Skim view, enough for an open-book final: headings, margin definitions, key-term lists, the
 * paragraphs that introduce a bold key term, and the chapter summary in full. A heading with
 * nothing kept under it is dropped too. Returns which blocks to show.
 */
export function skimKeep(blocks: Block[]): boolean[] {
  let summary = false
  const keep = blocks.map((b) => {
    if (b.k === 'h') { summary = /summary/i.test(b.text); return true }
    if (b.k === 'page' || b.k === 'def' || b.k === 'terms' || summary || isBookQuiz(b)) return true
    return b.runs.some(([t, st]) => (st & 1) === 1 && t.trim().length > 2)
  })
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].k !== 'h') continue
    let j = i + 1, any = false
    for (; j < blocks.length && blocks[j].k !== 'h'; j++) if (keep[j] && blocks[j].k !== 'page') { any = true; break }
    if (!any) keep[i] = false
  }
  return keep
}

/** Skim view of a paragraph: only the sentences that carry a bold key term (all of it if none is bold). */
export function skimRuns(runs: Run[]): Run[] {
  const text = runs.map((r) => r[0]).join('')
  const bold: [number, number][] = []
  let at = 0
  for (const [t, st] of runs) { if ((st & 1) === 1 && t.trim().length > 2) bold.push([at, at + t.length]); at += t.length }
  if (!bold.length) return runs
  const cuts = [0]
  for (const m of text.matchAll(/[.!?][”"’)]?\s+(?=[A-Z“"(])/g)) cuts.push(m.index! + m[0].length)
  cuts.push(text.length)
  const out: Run[] = []
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1]
    if (!bold.some(([x, y]) => x < b && y > a)) continue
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
