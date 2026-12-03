import { describe, expect, it } from 'vitest'
import { blockText, reflow, type RawItem, type RawPage } from './reflow'

// A made-up two-page spread laid out like the textbooks: a right-hand page (text at x=72, margin
// at x=463) and a left-hand page (margin at x=54, text at x=168). Lines are 13 points apart,
// paragraphs 23.
const it_ = (str: string, x: number, y: number, o: Partial<RawItem> = {}): RawItem => ({ str, x, y, w: Math.min(372, str.length * 5.2), size: 11, font: 'BookSerif', ...o })
const bold = { font: 'BookSerif-Bold' }
const italic = { font: 'BookSerif-Italic' }

const right: RawPage = {
  page: 21,
  items: [
    it_('Chapter 2: Sample chapter', 305, 743, { size: 10, ...italic }), it_('21', 543, 743, { size: 13, ...bold }),
    it_('Sample chapter title', 84, 585, { size: 38, font: 'Sans' }),
    it_('Key Terms', 463, 690, { size: 17, font: 'Sans' }),
    it_('escrow holder', 84, 693, bold), it_('trust funds', 264, 693, bold), it_('Department of Real Estate', 84, 677, bold), it_('(DRE)', 84, 666, bold),
    it_('Licensing', 463, 600, { size: 17, font: 'Sans' }), it_('basics', 463, 580, { size: 17, font: 'Sans' }),
    it_('A broker holds', 72, 596), it_('trust funds', 150, 596, bold), it_('for others and keeps exact', 210, 596),
    it_('records of every deposit.', 72, 583),
    it_('A broker holds', 72, 596), // drawn twice (overprint)
    it_('trust funds', 463, 560, { size: 8, ...bold }), it_('Money a broker holds', 463, 550, { size: 8 }), it_('for someone else.', 463, 540, { size: 8 }),
    it_('Every licensee needs to know:', 72, 560),
    it_('•', 99, 540), it_('the rules on handling deposits;', 113, 540),
    it_('•', 99, 523), it_('the self-', 113, 523), it_('help remedies for a pro-', 160, 523),
    it_('fessional who is not paid; and', 113, 510),
    it_('Funds received for a buyer are deposited within three business days and the buyer’s deposit is', 72, 480),
    it_('1', 300, 484, { size: 6.4 }), it_('1 Made-up footnote for the test.', 72, 60, { size: 6 }),
  ],
}
const left: RawPage = {
  page: 22,
  items: [
    it_('22', 54, 744, { size: 13, ...bold }), it_('Sample Book, First Edition', 95, 744, { size: 10, ...italic }),
    it_('held in trust until escrow closes.', 168, 712),
    it_('Record', 100, 680, { size: 17, font: 'Sans' }), it_('keeping', 104, 660, { size: 17, font: 'Sans' }),
    it_('Records are kept for three years after the transaction closes, and DRE can audit them.', 168, 678),
    it_('A self-help eviction is never lawful.', 168, 655),
  ],
}

describe('textbook reflow', () => {
  const blocks = reflow([right, left])
  const text = blocks.map(blockText)

  it('drops running heads, title art, footnotes and overprinted copies', () => {
    const all = text.join('\n')
    expect(all).not.toMatch(/Chapter 2: Sample chapter|Sample chapter title|Made-up footnote|Sample Book/)
    expect(all.match(/A broker holds/g)).toHaveLength(1)
  })
  it('marks each printed page where it starts', () => {
    expect(text.filter((t) => t.startsWith('[p.'))).toEqual(['[p. 21]', '[p. 22]'])
  })
  it('lists key terms column by column, joining a wrapped term', () => {
    expect(text).toContain('Terms: escrow holder | Department of Real Estate (DRE) | trust funds')
  })
  it('puts a margin heading (both lines) before the text beside it, and keeps bold key terms', () => {
    const i = text.indexOf('# Licensing basics')
    expect(i).toBeGreaterThan(-1)
    expect(text[i + 1]).toBe('A broker holds trust funds for others and keeps exact records of every deposit.')
    const p = blocks[i + 1]
    expect(p.k === 'p' && p.runs.some(([t, s]) => t === 'trust funds' && s === 1)).toBe(true)
  })
  it('places a glossary definition beside its paragraph', () => {
    expect(text).toContain('> trust funds: Money a broker holds for someone else.')
  })
  it('rebuilds bullets, joining split words but keeping real hyphens', () => {
    expect(text).toContain('• the rules on handling deposits;')
    expect(text).toContain('• the self-help remedies for a professional who is not paid; and')
  })
  it('joins a sentence carried over to the next page', () => {
    expect(text).toContain('Funds received for a buyer are deposited within three business days and the buyer’s deposit is held in trust until escrow closes.')
    expect(text.indexOf('# Record keeping')).toBeGreaterThan(text.indexOf('[p. 22]'))
  })
  it('flags a page that is mostly a figure or form', () => {
    const form: RawPage = { page: 23, items: [it_('Some text on the page.', 168, 700), ...Array.from({ length: 40 }, (_, k) => it_('tiny form text line', 200, 600 - k * 4, { size: 3 }))] }
    expect(reflow([form])[0]).toEqual({ k: 'page', page: 23, fig: true })
  })
})
