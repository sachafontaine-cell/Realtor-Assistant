// Makes tests/e2e/book.pdf: a small stand-in for the Principles textbook, laid out like the real
// books (running heads, a text column, a margin with headings and definitions, a sentence carried
// over a page, a page that is mostly a form). The words are made up for the test; no textbook
// text is in this repository. Printed page 1 is PDF page 11, as in the real book.
// Run: node tests/e2e/make-book.mjs
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const front = Array.from({ length: 10 }, (_, i) => `<section><p class="abs" style="left:72pt;top:80pt">Front matter ${i + 1}</p></section>`).join('')
const lorem = (n) => Array.from({ length: n }, (_, i) => `Practice sentence ${i + 1} explains how a careful agent documents each step of the work for the file.`).join(' ')

const html = `<!doctype html><html><head><style>
@page { size: 612pt 792pt; margin: 0 }
body { margin: 0; font-family: 'DejaVu Serif', serif; }
section { position: relative; width: 612pt; height: 792pt; page-break-after: always; overflow: hidden; }
.abs { position: absolute; margin: 0; }
.head { font-size: 10pt; font-style: italic; }
.num { font-size: 13pt; font-weight: bold; font-style: normal; }
.col { position: absolute; width: 372pt; font-size: 11pt; line-height: 13pt; text-align: justify; }
.col p { margin: 0 0 10pt; }
.li { padding-left: 14pt; text-indent: -14pt; }
.side { position: absolute; width: 90pt; font-family: 'DejaVu Sans', sans-serif; }
.sh { font-size: 17pt; line-height: 20pt; font-weight: bold; }
.def { font-size: 8pt; line-height: 10pt; font-family: 'DejaVu Serif', serif; }
.foot { font-size: 6pt; }
.tiny { font-size: 3pt; line-height: 4pt; }
</style></head><body>${front}
<section>
  <p class="abs head" style="left:300pt;top:36pt">Chapter 1: Real estate licensing and endorsement <span class="num">1</span></p>
  <div class="side" style="left:463pt;top:90pt"><div class="sh">Getting licensed</div></div>
  <div class="side def" style="left:463pt;top:200pt"><b>licensee</b><br>A person who holds a real estate license issued by the state.</div>
  <div class="col" style="left:72pt;top:90pt">
    <p>A <b>licensee</b> is anyone who holds a license to act as a broker or a sales agent. The state issues the license after the applicant completes the required courses and passes the examination.</p>
    <p>Before applying, an applicant gathers:</p>
    <p class="li">•&nbsp;&nbsp;a certificate for each of the three required college-level courses, each completed with a passing final examination;</p>
    <p class="li">•&nbsp;&nbsp;proof of identity; and</p>
    <p class="li">•&nbsp;&nbsp;the application fee.</p>
    <p>${lorem(6)}</p>
    <p>${lorem(5)}</p>
  </div>
  <p class="abs foot" style="left:72pt;top:740pt">1 A made-up footnote that the reader leaves out.</p>
  <div class="col" style="left:72pt;top:690pt"><p>Once the examination is passed, the applicant has one year to</p></div>
</section>
<section>
  <p class="abs head" style="left:54pt;top:36pt"><span class="num">2</span>&nbsp;&nbsp;Real Estate Principles, Second Edition</p>
  <div class="col" style="left:168pt;top:90pt">
    <p>apply for the license itself.</p>
    <p>${lorem(5)}</p>
  </div>
  <div class="side" style="left:54pt;top:300pt;text-align:right"><div class="sh">Keeping the license</div></div>
  <div class="col" style="left:168pt;top:300pt">
    <p>A license is renewed every four years after the licensee completes the continuing education hours.</p>
    <p>${lorem(6)}</p>
  </div>
</section>
<section>
  <p class="abs head" style="left:300pt;top:36pt">Chapter 1: Real estate licensing and endorsement <span class="num">3</span></p>
  <div class="col" style="left:72pt;top:90pt"><p>The sample form below shows the fields of an application.</p></div>
  <div class="abs tiny" style="left:90pt;top:130pt;width:330pt;border:1px solid #000">${Array.from({ length: 90 }, (_, i) => `Form line ${i + 1}: name, address, license number and signature fields`).join('<br>')}</div>
</section>
</body></html>`

const b = await chromium.launch()
const p = await b.newPage()
await p.setContent(html)
await p.pdf({ path: 'tests/e2e/book.pdf', preferCSSPageSize: true, printBackground: true })
await b.close()
console.log('wrote tests/e2e/book.pdf')
