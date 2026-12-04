import { describe, expect, it } from 'vitest'
import { blockText, fingerprint, important, isBookQuiz, reflow, skimRuns, skimView, units, type Block, type RawItem, type RawPage } from './reflow'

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
    const b = reflow([form])
    expect(b.find((x) => x.k === 'img')).toMatchObject({ k: 'img', page: 23, alt: 'Form' })
  })
})

describe('boxes, tables and lists', () => {
  // A box set in another font: a fee table, then a lettered list, on a right-hand page.
  const box = { font: 'BoxSans-Italic', size: 10 }
  const pg: RawPage = { page: 11, items: [
    it_('Body text before the table runs across the column as usual.', 72, 720),
    it_('Fees', 84, 700, { ...box, font: 'BoxSans-BoldItalic' }),
    it_('Examination fee', 88, 684, box), it_('$95', 219, 684, box), it_('Examination fee', 265, 684, box), it_('$60', 391, 684, box),
    it_('First reschedule', 88, 669, box), it_('$20', 219, 669, box), it_('First reschedule', 265, 669, box), it_('$15', 391, 669, box),
    it_('Later reschedule', 88, 653, box), it_('$30', 219, 653, box), it_('Later reschedule', 265, 653, box), it_('$30', 391, 653, box),
    it_('Grounds for discipline include the following:', 72, 600),
    it_('a.', 99, 580), it_('Making any substantial misrepresentation.', 113, 580),
    it_('b.', 99, 564), it_('Making any false promises of a character likely to influence, persuade', 113, 564), it_('or induce.', 113, 552),
    it_('The renewal needs 45 hours, made up of:', 72, 520),
    it_('•', 87, 500), it_('15 hours in five courses:', 101, 500),
    it_('º', 109, 483), it_('Agency;', 123, 483),
    it_('•', 87, 466), it_('the rest in electives.', 101, 466),
  ] }
  const b = reflow([pg])
  const t = b.map(blockText)
  it('shows a table as its printed picture, keeping its text for screen readers', () => {
    const img = b.find((x) => x.k === 'img')
    expect(img).toMatchObject({ k: 'img', page: 11 })
    expect((img as { alt: string }).alt).toContain('Examination fee · $95 · Examination fee · $60')
    expect(t.join('\n')).not.toMatch(/^Examination fee/m)
  })
  it('keeps lettered items apart, each with its wrapped lines', () => {
    expect(t).toContain('a. Making any substantial misrepresentation.')
    expect(t).toContain('b. Making any false promises of a character likely to influence, persuade or induce.')
  })
  it('nests sub-items by their indent', () => {
    expect(b.find((x) => x.k === 'li' && blockText(x).includes('Agency'))).toMatchObject({ lvl: 1 })
    expect(b.find((x) => x.k === 'li' && blockText(x).includes('electives'))).not.toHaveProperty('lvl')
  })
})

describe('skim view', () => {
  const B: Block[] = [
    { k: 'page', page: 1 },
    { k: 'h', text: 'Learning Objectives' }, { k: 'li', runs: [['understand agency;', 0]] },
    { k: 'h', text: 'Introduction to agency' },
    { k: 'p', runs: [['An ', 0], ['agent', 1], [' acts for another. Agents work hard every day.', 0]] },
    { k: 'p', runs: [['Background with no key term.', 0]] },
    { k: 'p', runs: [['Some people are exempt from licensing:', 0]] },
    { k: 'li', runs: [['an attorney rendering legal services;', 0]] }, { k: 'li', runs: [['a resident manager.', 0]] },
    { k: 'p', runs: [['Acting without a license is punishable by a fine of $20,000. Many people find this surprising.', 0]] },
    { k: 'p', runs: [['Write to 1651 Exposition Blvd., Sacramento, CA 95815.', 0]] },
    { k: 'def', term: 'agent', runs: [['One who acts for another.', 0]] },
    { k: 'h', text: 'Chapter 2 Summary' }, { k: 'p', runs: [['Plain summary sentence.', 0]] },
    { k: 'p', runs: [['Quiz 1 Covering Chapters 1-3 is located on page 606.', 1]] },
  ]
  const v = skimView(B)
  const shown = v.filter(Boolean).map((b) => blockText(b!))
  it('keeps key terms, exam-type facts, whole lists with their lead-in, and the summary', () => {
    expect(shown).toEqual(['[p. 1]', '# Introduction to agency', 'An agent acts for another.', 'Some people are exempt from licensing:', '• an attorney rendering legal services;', '• a resident manager.', 'Acting without a license is punishable by a fine of $20,000.', '> agent: One who acts for another.', '# Chapter 2 Summary', 'Plain summary sentence.', 'Quiz 1 Covering Chapters 1-3 is located on page 606.'])
  })
  it('knows the exam’s kind of fact', () => {
    expect(important('The applicant has two years from filing to take the exam.')).toBe(true)
    expect(important('Fingerprints are not required if the applicant is licensed.')).toBe(true)
    expect(important('A mobilehome is at least eight feet in width.')).toBe(true)
    expect(important('This is also known as the Consumer Recovery Account.')).toBe(true)
    expect(important('Brokers tend to like open houses.')).toBe(false)
    expect(important('See Chapter 31 for more.')).toBe(false)
    expect(important('Call (877) 373-4542.')).toBe(false)
  })
  it('keeps only the sentences that matter', () => {
    const r = skimRuns([['Agency and representation are synonymous. A broker uses ', 0], ['due diligence', 1], [' for the client. An open listing imposes best efforts.', 0]])
    expect(r.map((x) => x[0]).join('')).toBe('A broker uses due diligence for the client.')
  })
  it('spots the book’s optional chapter quizzes', () => {
    expect(isBookQuiz(B[14])).toBe(true)
    expect(isBookQuiz(B[4])).toBe(false)
  })
})

describe('hand-picked skim', () => {
  const B: Block[] = [
    { k: 'page', page: 1 },
    { k: 'h', text: 'Licensing' },
    { k: 'p', runs: [['A license lasts four years. Brokers enjoy their work. Renewal needs 45 hours.', 0]] },
    { k: 'h', text: 'Fees', box: true }, { k: 'img', page: 1, box: [0, 0, 1, 1], alt: 'Fee · $95' },
    { k: 'p', runs: [['A licensee over 70 with 30 years is exempt.', 0]] },
    { k: 'h', text: 'Unrelated' }, { k: 'p', runs: [['Nothing here matters.', 0]] },
  ]
  it('shows only the picked sentences, by fingerprint, and the headings above them', () => {
    const picks = new Set([fingerprint('A license lasts four years.'), fingerprint('Renewal needs 45 hours.'), fingerprint('A licensee over 70 with 30 years is exempt.')])
    const shown = skimView(B, picks).filter(Boolean).map((b) => blockText(b!))
    // The aside's title hides with its table; the text after it gets its section heading back.
    expect(shown).toEqual(['[p. 1]', '# Licensing', 'A license lasts four years. Renewal needs 45 hours.', '# Licensing\nA licensee over 70 with 30 years is exempt.'])
  })
  it('falls back to the rules when the picks don’t match the book', () => {
    expect(skimView(B, new Set(['zzz', 'yyy'])).filter(Boolean).length).toBeGreaterThan(1)
  })
  it('numbers repeated sentences so each copy has its own fingerprint', () => {
    const ids = units([{ k: 'li', runs: [['Agency;', 0]] }, { k: 'li', runs: [['Agency;', 0]] }]).map((u) => u.id)
    expect(ids[1]).toBe(ids[0] + '.2')
  })
})
