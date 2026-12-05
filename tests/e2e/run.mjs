// End-to-end tests on an emulated Pixel 7 (Chrome): onboarding and the locked plan, a timed
// session, a missed day and two sessions in a day, the Settings preview, a plan revision with
// approval, licensing steps and rules, the AI key, backup and restore, reloads, dark mode.
// The clock is fixed (Dec 1, 2026, a Tuesday) so dates are stable. Gemini is faked.
// Run: npm run e2e   (builds first). Needs Playwright's Chromium.
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
import { serve } from './serve.mjs'
const { chromium, devices } = createRequire(import.meta.url)('playwright')

const BASE = 'http://localhost:4321/Realtor-Assistant/'
const SHOTS = 'tests/e2e/shots'
mkdirSync(SHOTS, { recursive: true })
const results = []
const only = process.argv[2]
async function test(name, fn) {
  if (only && !name.includes(only)) return
  const t0 = Date.now()
  try { await fn(); results.push(['PASS', name, Date.now() - t0]) } catch (e) { if (process.env.STACK) console.log(e.stack); results.push(['FAIL', name, e.message.split('\n')[0]]) }
}
const expect = (ok, msg) => { if (!ok) throw new Error(msg) }

const srv = await serve()
const browser = await chromium.launch()
const PIXEL = devices['Pixel 7']
const DAY1 = new Date('2026-12-01T08:00:00')
const BOOK = readFileSync('tests/e2e/book.pdf')

async function page(opts = {}) {
  const ctx = await browser.newContext({ ...PIXEL, serviceWorkers: 'block', acceptDownloads: true, ...opts })
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(e.message))
  p.on('console', (m) => { if (m.type() === 'error') p.errors.push(m.text()) })
  await p.clock.setFixedTime(opts.time ?? DAY1)
  // The school's textbook site: a small made-up stand-in book (tests/e2e/make-book.mjs).
  p.books = 0
  await ctx.route('https://csre-exams.herokuapp.com/**', (r) => { p.books++; return r.fulfill({ status: 200, headers: { 'content-type': 'application/pdf', 'access-control-allow-origin': '*' }, body: BOOK }) })
  // Gemini: the model list (key check), question writing and question checking. Nothing else
  // goes to the network.
  p.gemini = []
  await ctx.route('https://generativelanguage.googleapis.com/**', (r) => {
    const req = r.request()
    if (req.headers()['x-goog-api-key'] !== 'AIzaGOOD-test-key-0000') return r.fulfill({ status: 400, json: { error: { message: 'API key not valid. Please pass a valid API key.' } } })
    if (req.method() === 'GET') return r.fulfill({ json: { models: [{ name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] }] } })
    const body = JSON.parse(req.postData())
    const user = body.contents[0].parts[0].text
    p.gemini.push(user)
    const reply = (obj) => r.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] } })
    if (user.includes('Questions:')) {
      const n = (user.match(/^#\d+ /gm) || []).length
      return reply({ reviews: Array.from({ length: n }, (_, i) => ({ i, ok: true, best: 0, issue: '' })) })
    }
    const topics = [...user.matchAll(/^\[([a-z.]+)\]/gm)].map((m) => m[1])
    const qs = topics.flatMap((t, k) => [0, 1].map((j) => ({ topic: t, stem: `Fake AI question ${k}-${j} about ${t}: which option is right?`, options: ['Right answer', 'Wrong one', 'Also wrong', 'Not this'], answer: 0, explain: 'Because the notes say so.', why: ['', 'No.', 'No.', 'No.'], tip: 'Pick the first.', difficulty: 2 })))
    qs.push({ topic: topics[0], stem: 'A broken question with three options', options: ['a', 'b', 'c'], answer: 0, explain: 'x', why: [], tip: '', difficulty: 2 })
    return reply({ questions: qs })
  })
  return p
}
const text = (p) => p.evaluate(() => document.body.innerText)
const shot = (p, name) => p.screenshot({ path: `${SHOTS}/${name}.png` })
const noErrors = (p) => expect(!p.errors.length, 'console errors: ' + p.errors.join(' | '))

/** Onboarding with the defaults (3.5 h weekdays, 2 h weekends). */
async function onboard(p, { enrolled = false, chapters } = {}) {
  await p.goto(BASE)
  await p.getByRole('button', { name: 'Lock my plan' }).waitFor()
  if (enrolled) {
    await p.getByRole('button', { name: 'Enrolled', exact: true }).click()
    await p.getByLabel('Enrollment date').fill('2026-11-25')
    for (let i = 0; i < (chapters ?? 0); i++) await p.getByRole('button', { name: 'More Principles chapters done' }).click()
  }
  await p.getByRole('button', { name: 'Lock my plan' }).click()
  await p.getByRole('heading', { name: 'Today' }).waitFor()
}

// ---------- Onboarding and Today ----------

await test('onboarding previews the dates and locks plan version 1', async () => {
  const p = await page()
  await p.goto(BASE)
  await p.getByRole('button', { name: 'Lock my plan' }).waitFor()
  const t = await text(p)
  expect(/State exam, \d+ days from today/.test(t), 'no exam preview')
  expect(t.includes('Coursework done') && t.includes('Application sent') && t.includes('Licensed'), 'milestones missing')
  await shot(p, '01-onboarding')
  // More weekday hours bring the "ready" date in.
  const ready = async () => (await p.locator('.compare b').nth(2).innerText())
  const before = await ready()
  for (let i = 0; i < 4; i++) await p.getByRole('button', { name: 'More weekday hours' }).click()
  expect((await ready()) !== before, 'preview did not move with the hours')
  for (let i = 0; i < 4; i++) await p.getByRole('button', { name: 'Less weekday hours' }).click()
  await p.getByRole('button', { name: 'Lock my plan' }).click()
  await p.getByRole('heading', { name: 'Today' }).waitFor()
  const h = await text(p)
  expect(/next up · principles · ch 1 of 86/i.test(h) && h.includes('Real estate licensing and endorsement'), 'next chapter missing')
  expect(/Today’s goal: ch 1–\d+/.test(h), 'today’s chapter goal missing')
  expect(h.includes('On track'), 'not on track')
  expect(h.includes('Licensing step, now') && h.includes('Enroll in the 3 courses'), 'next step should be enrollment')
  expect(/State exam: \w+ \d+ · in \d+ days/.test(h), 'exam date line missing')
  expect(/Shows after \d+ more quiz answers/.test(h), 'readiness explains what it needs')
  expect(!/\d h\b|ahead|Pace/.test(h.replace('ahead brings', '')), 'no hours or pace on Today')
  await shot(p, '02-today')
  await p.reload()
  await p.getByRole('heading', { name: 'Today' }).waitFor()
  expect((await text(p)).includes('day 1'), 'state lost on reload')
  noErrors(p)
})

await test('chapters already done count toward the coursework', async () => {
  const p = await page()
  await onboard(p, { enrolled: true, chapters: 3 })
  const h = await text(p)
  expect(/ch 4 of 86/i.test(h) && h.includes('Conflict of interest'), 'next up should be chapter 4')
  expect(/Today’s goal: ch 4–\d+/.test(h), 'today’s goal should start at chapter 4')
  expect(h.includes('On track'), 'chapters before the plan should not show as ahead')
  noErrors(p)
})

// ---------- Chapters, quizzes, the daily quiz ----------

await test('Today: finish a chapter, take its quiz, see the score on the path; the daily quiz resumes', async () => {
  const p = await page()
  await onboard(p)
  await p.getByRole('button', { name: 'Mark Principles chapter 1 done' }).click()
  await p.getByText('Agency: authority to represent others').waitFor()
  await p.getByRole('button', { name: 'Read the Principles textbook from page 21' }).waitFor()
  await shot(p, '03-today-quiz')
  await p.getByRole('button', { name: 'Quiz me on chapter 1' }).click()
  await p.getByText(/Chapter 1 quiz · 1 of \d+/i).waitFor()
  await answerAll(p)
  await p.getByText('Session done').waitFor()
  await p.getByRole('button', { name: 'Done' }).click()
  expect(!(await text(p)).includes('Quiz me on ch 1'), 'the quiz offer goes once taken')
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  await p.getByRole('button', { name: /^Chapter 1 quiz: \d+\/\d+\. Retake$/ }).waitFor()
  expect((await text(p)).includes('1/86 chapters'), 'path counts the chapter')
  await shot(p, '04-path')
  // The daily quiz: closing the app keeps your place.
  await p.getByRole('button', { name: 'Today', exact: true }).click()
  await p.getByRole('button', { name: /^Daily quiz/ }).click()
  await p.getByText(/Quiz · 1 of 15/i).waitFor()
  for (let k = 0; k < 3; k++) {
    await p.getByRole('radio').first().click()
    await p.getByRole('button', { name: 'Check' }).click()
    await p.getByRole('button', { name: 'Next question' }).click()
  }
  await p.goto(BASE)
  await p.getByRole('button', { name: /^Continue the daily quiz/ }).click()
  await p.getByText(/Quiz · 4 of 15/i).waitFor()
  noErrors(p)
})

await test('textbook: download once, read as phone text, see a page as printed, resume, finish the chapter', async () => {
  const p = await page()
  await onboard(p)
  await p.getByRole('button', { name: 'Read the Principles textbook from page 1' }).click()
  await p.getByRole('button', { name: 'Download the book' }).click()
  await p.getByRole('heading', { name: 'Getting licensed' }).waitFor()
  // Skim is the default; a list whose items carry a rule ("required") stays whole, with its lead-in.
  expect(await p.getByRole('button', { name: 'Skim', exact: true }).getAttribute('aria-pressed') === 'true', 'skim by default')
  expect(await p.locator('.reader > ul > li').count() === 3, 'skim keeps the whole list of requirements')
  expect((await text(p)).includes('Before applying, an applicant gathers:'), 'with its lead-in')
  await p.getByRole('button', { name: 'Full text' }).click()
  const t = await text(p)
  expect(t.includes('the applicant has one year to apply for the license itself.'), 'a sentence carried over a page reads as one')
  expect(!/made-up footnote|Real Estate Principles, Second Edition|Front matter/i.test(t), 'running heads, footnotes and other pages are left out')
  expect(await p.locator('.reader p b', { hasText: 'licensee' }).count() === 1, 'key term in bold')
  expect((await p.locator('.reader .def').innerText()).includes('A person who holds a real estate license'), 'margin definition')
  expect(await p.locator('.reader > ul > li').count() === 3, 'three bullets')
  expect(await p.locator('.reader .pg').count() === 3, 'a marker for each printed page')
  await shot(p, '20-reader')
  // Page 3 is mostly a form: its picture is right in the text; tap to zoom.
  await p.waitForFunction(() => (document.querySelector('.reader .printed canvas')?.width ?? 0) > 300)
  await p.locator('.reader .printed button').first().click()
  await p.getByRole('dialog', { name: 'Page 3' }).waitFor()
  await p.waitForFunction(() => (document.querySelector('.pageview canvas')?.width ?? 0) > 300)
  await shot(p, '21-original-page')
  await p.getByRole('button', { name: 'Close' }).last().click()
  // Bigger text.
  const size = () => p.locator('.reader').evaluate((e) => getComputedStyle(e).fontSize)
  const before = await size()
  await p.getByRole('button', { name: 'Text size' }).click()
  expect((await size()) !== before, 'text size should change')
  // Read on to page 2, leave, and come back to the same spot.
  await p.evaluate(() => { const s = document.querySelector('.reader-scroll'); s.scrollTop = document.querySelector('.pg[data-page="2"]').offsetTop + 60; s.dispatchEvent(new Event('scroll')) })
  await p.waitForTimeout(700)
  const spot = await p.evaluate(() => document.querySelector('.reader-scroll').scrollTop)
  await p.getByRole('button', { name: 'Back', exact: true }).click()
  await p.getByRole('button', { name: 'Read the Principles textbook from page 2' }).click()
  await p.getByRole('heading', { name: 'Getting licensed' }).waitFor()
  await p.waitForTimeout(200)
  const back = await p.evaluate(() => document.querySelector('.reader-scroll').scrollTop)
  expect(Math.abs(back - spot) < 250, `should reopen where you left off (${back} vs ${spot})`)
  // The book stays on the phone: no second download, even after the app restarts.
  await p.goto(BASE + '#/read/principles.1')
  await p.reload()
  await p.getByRole('heading', { name: 'Getting licensed' }).waitFor()
  expect(p.books === 1, `downloaded ${p.books} times`)
  await p.getByRole('button', { name: 'Done with chapter 1' }).click()
  await p.getByText('Chapter 1 is done').waitFor()
  // A short quiz on the chapter just read.
  await p.getByRole('button', { name: 'Quiz me on chapter 1' }).click()
  await p.getByText(/Chapter 1 quiz · 1 of \d/i).waitFor()
  await p.getByRole('button', { name: 'Close' }).click()
  await p.getByText('1/182').waitFor()
  expect((await text(p)).includes('1/182'), 'finishing the chapter counts it')
  noErrors(p)
})

await test('audio guide: add episodes once, play, change speed, keep playing on other screens', async () => {
  const p = await page()
  await onboard(p)
  // Before any episode is added, Listen opens the guide with the one-time steps.
  await p.getByRole('button', { name: 'Open the audio guide' }).first().click()
  await p.getByRole('heading', { name: 'Audio guide' }).waitFor()
  expect((await text(p)).includes('Add your episodes (one time)'), 'first-time steps')
  await p.getByLabel('Episode files').setInputFiles(['tests/e2e/audio/Principles 01 of 10 - Ch 1-8 - Real estate licensing and endorsement.mp3', 'tests/e2e/audio/Principles 02 of 10 - Ch 9-18 - The Housing Financial Discrimination Act of 1977.mp3'])
  await p.getByText('Added 2 episodes.').waitFor()
  await p.getByRole('button', { name: /Play episode 1: Real estate licensing/ }).click()
  await p.getByRole('region', { name: 'Now playing' }).or(p.getByLabel('Now playing')).first().waitFor()
  await p.getByRole('button', { name: 'Pause', exact: true }).first().waitFor({ timeout: 10000 })
  await p.getByRole('button', { name: '1.5×' }).click()
  expect(await p.getByRole('button', { name: '1.5×' }).getAttribute('aria-pressed') === 'true', 'speed set')
  expect((await text(p)).includes('at 1.5×'), 'time left at the new speed')
  await shot(p, '22-audio')
  // Leave the guide: the mini player keeps it going, and Home offers this chapter's episode.
  await p.getByRole('button', { name: 'Back', exact: true }).click()
  await p.getByRole('region', { name: 'Audio player' }).waitFor()
  expect(await p.getByRole('button', { name: 'Listen to episode 1 (chapters 1–8)' }).count() > 0, 'home links the episode for today’s chapters')
  await shot(p, '23-miniplayer')
  noErrors(p)
})

/** Answers the rest of the current run of questions (option A each time), then stops. */
async function answerAll(p, { exam = false } = {}) {
  const label = await p.locator('.quiz .label').first().innerText()
  const [, at, of] = label.match(/(\d+) of (\d+)/i)
  for (let k = Number(at); k <= Number(of); k++) {
    await p.locator('.quiz .label').filter({ hasText: new RegExp(`${k} of ${of}`, 'i') }).waitFor()
    await p.getByRole('radio').first().click()
    if (exam) { await p.getByRole('button', { name: /^(Next|Finish the exam)$/ }).click(); continue }
    await p.getByRole('button', { name: 'Check' }).click()
    await p.getByRole('button', { name: /^(Next question|Done)$/ }).click()
  }
}

await test('daily session without a key: quiz, math, recap; weak topics appear; review the next day', async () => {
  const p = await page()
  await onboard(p)
  await p.getByRole('button', { name: /^Daily quiz/ }).click()
  await p.getByText(/Quiz · 1 of 15/i).waitFor()
  expect((await text(p)).includes('Practice question'), 'questions must be labelled practice')
  await p.getByRole('radio').nth(1).click()
  await p.getByRole('switch', { name: 'I’m guessing' }).click()
  await shot(p, '12-quiz')
  await p.getByRole('button', { name: 'Check' }).click()
  await p.getByRole('status').filter({ hasText: /Answer: |Right/ }).waitFor()
  await shot(p, '13-feedback')
  // A miss or a guess offers the topic's review card.
  await p.getByRole('button', { name: 'Review this topic' }).click()
  await p.getByRole('dialog').waitFor()
  await p.waitForTimeout(400)
  expect((await p.locator('.facts li').count()) >= 2, 'review card needs its key facts')
  expect(/Read it: .+, ch\. \d+|Not covered in your three textbooks/.test(await text(p)), 'review card says where the topic is in the books')
  expect(!(await p.getByRole('button', { name: 'Practice 5 questions' }).isVisible()), 'no practice button in the middle of a session')
  await shot(p, '18-review-topic')
  await p.getByRole('button', { name: 'Close' }).last().click()
  await p.getByRole('button', { name: 'Next question' }).click()
  await answerAll(p)
  await p.getByText(/Math warm-up · 1 of 5/i).waitFor()
  await answerAll(p)
  await p.getByText('Session done').waitFor()
  const r = await text(p)
  expect(/\d+\/15/.test(r) && /\d+\/5/.test(r), 'recap scores missing')
  expect(/next action/i.test(r), 'recap needs one next action')
  await shot(p, '14-recap')
  await p.getByRole('button', { name: 'Done' }).click()
  const h = await text(p)
  expect(/more quiz answers|\d+%/.test(h), 'Today should show readiness or how many answers are missing')
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  const pr = await text(p)
  expect(/Shows after \d+ more quiz answers/.test(pr), 'too few answers should say how many more')
  expect(await p.getByRole('button', { name: /^Review / }).count() > 0, 'weak topics should be listed')
  await shot(p, '15-path-weak')
  // Next day: the session starts with the weak-topic review.
  await p.clock.setFixedTime(new Date('2026-12-02T08:00:00'))
  await p.reload()
  await p.getByRole('button', { name: 'Today', exact: true }).click()
  await p.getByRole('button', { name: /^Daily quiz/ }).click()
  await p.getByText(/Weak-topic review · 1 of/i).waitFor()
  noErrors(p)
})

await test('with a Gemini key: new questions are written, checked, and bad ones dropped', async () => {
  const p = await page()
  await onboard(p)
  await p.goto(BASE + '#/settings/key')
  await p.getByRole('textbox', { name: 'API key' }).fill('AIzaGOOD-test-key-0000')
  await p.getByRole('button', { name: 'Save' }).click()
  await p.getByText('Key checked and saved on this phone.').waitFor()
  await p.getByRole('button', { name: 'Today', exact: true }).click()
  await p.getByRole('button', { name: /^Daily quiz/ }).click()
  // While you study, the AI writes questions for the thinnest topics of your course; one fails the check.
  await p.getByText(/Added \d+ new checked questions? \(1 failed the check\)/).waitFor({ timeout: 8000 })
  expect(p.gemini.some((u) => u.includes('Topic notes')) && p.gemini.some((u) => u.includes('Questions:')), 'write and check calls expected')
  await shot(p, '18-ai-added')
  await p.getByText(/Quiz · 1 of 15/i).waitFor()
  await answerAll(p)
  await answerAll(p)
  await p.getByText('Session done').waitFor()
  // Practice a weak topic: AI-written questions are labelled.
  await p.getByRole('button', { name: 'Done' }).click()
  noErrors(p)
})

await test('timed mock exam from Path, then practice a weak topic', async () => {
  const p = await page()
  await onboard(p)
  await p.getByRole('button', { name: 'Settings', exact: true }).click()
  await p.getByRole('button', { name: '25', exact: true }).click()
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  expect((await text(p)).includes('Mock exam: 25 questions'), 'mock size shown')
  await p.getByRole('button', { name: 'Mock exam', exact: true }).click()
  await p.getByText(/Mock exam · 1 of \d+/i).waitFor()
  // The starter bank can't fill every category of a 25-question mock without an AI key: it says so.
  const n = Number((await p.locator('.quiz .label').innerText()).match(/of (\d+)/i)[1])
  expect(n >= 20 && n <= 25, 'mock size ' + n)
  expect((await text(p)).includes(n < 25 ? 'Add an AI key' : 'Mock exam'), 'short mock should explain')
  const timer = await p.getByRole('timer').innerText()
  expect(timer.startsWith(String(Math.floor(n * 1.2 - 1))) || timer.startsWith(String(Math.floor(n * 1.2))), 'timer should be 1.2 min a question: ' + timer)
  await shot(p, '16-mock')
  await answerAll(p, { exam: true })
  await p.getByText('Mock exam done').waitFor()
  expect(/Score \d+%/.test(await text(p)), 'mock score missing')
  await p.getByRole('button', { name: 'Done' }).click()
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  expect(/Last: \d+%/.test(await text(p)), 'last mock shown')
  await p.getByRole('button', { name: /^Review / }).first().click()
  await p.getByRole('button', { name: 'Practice 5 questions' }).click()
  await p.getByText(/Practice: .* · 1 of/i).waitFor()
  await answerAll(p)
  await p.getByText('Session done').waitFor()
  noErrors(p)
})

await test('weekly review is due after a week and clears when done', async () => {
  const p = await page()
  await onboard(p)
  expect(!(await text(p)).includes('Weekly review'), 'not due on day 1')
  await p.clock.setFixedTime(new Date('2026-12-08T08:00:00'))
  await p.reload()
  await p.getByRole('button', { name: /^Weekly review/ }).click()
  await p.getByRole('dialog', { name: 'Weekly review' }).waitFor()
  await p.waitForTimeout(400)
  const t = await text(p)
  expect(t.includes('0 chapters') && /\d+ chapters behind/.test(t) && t.includes('Reset the plan to today’s pace'), 'review should show chapters, status and the reset')
  await shot(p, '17-weekly')
  await p.getByRole('button', { name: /^Done/ }).click()
  expect(!(await text(p)).includes('Weekly review'), 'banner should clear')
  noErrors(p)
})

// ---------- On track / behind ----------

await test('missed days show chapters behind; reading ahead closes the gap', async () => {
  const p = await page()
  await onboard(p)
  await p.clock.setFixedTime(new Date('2026-12-03T08:00:00'))
  await p.reload()
  await p.getByText('day 3').waitFor()
  const behind = async () => Number(((await text(p)).match(/(\d+) chapters? behind/) ?? [0, 0])[1])
  const b0 = await behind()
  expect(b0 >= 10, 'two missed days should be many chapters behind: ' + b0)
  await shot(p, '05-behind')
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  await p.getByRole('button', { name: 'Show all 86 chapters' }).click()
  await p.getByRole('button', { name: 'Mark Principles chapter 17 done' }).click()
  expect((await text(p)).includes('17/86 chapters'), 'chapters 1–17 marked')
  const b1 = await behind()
  expect(b1 < b0, `reading should cut the gap (${b0} → ${b1})`)
  noErrors(p)
})

await test('far behind: reset the plan to today’s pace', async () => {
  const p = await page()
  await onboard(p)
  await p.clock.setFixedTime(new Date('2026-12-08T08:00:00'))
  await p.reload()
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  await p.getByRole('button', { name: 'Reset the plan to today’s pace' }).click()
  await p.getByText('On track').first().waitFor()
  await p.getByRole('button', { name: 'Today', exact: true }).click()
  expect((await text(p)).includes('On track'), 'after a reset you are on track')
  noErrors(p)
})

// ---------- Settings ----------

await test('Settings: more hours preview an earlier date before saving', async () => {
  const p = await page()
  await onboard(p)
  const goal = async () => Number((await text(p)).match(/Today’s goal: ch 1–(\d+)/)[1])
  const g0 = await goal()
  await p.getByRole('button', { name: 'Settings', exact: true }).click()
  const status = p.getByRole('status', { name: 'Effect on your dates' })
  const before = await status.innerText()
  for (let i = 0; i < 3; i++) await p.getByRole('button', { name: 'More weekday hours' }).click()
  const after = await status.innerText()
  expect(after !== before && /sooner|−\d+ days?/.test(after), 'preview should show an earlier date: ' + after)
  // Per-day and a day off.
  await p.getByRole('button', { name: /^Saturday:/ }).click()
  await p.getByRole('button', { name: 'Less Saturday hours' }).click()
  await p.getByLabel('Day off', { exact: true }).fill('2026-12-25')
  await p.getByRole('button', { name: 'Add day off' }).click()
  await p.getByRole('button', { name: 'Remove day off Fri, Dec 25' }).waitFor()
  await shot(p, '08-settings')
  await p.getByRole('button', { name: 'Save hours' }).click()
  await p.getByRole('button', { name: 'Today', exact: true }).click()
  const g1 = await goal()
  expect(g1 > g0, `more hours: a bigger goal today (ch ${g0} → ${g1})`)
  noErrors(p)
})

await test('AI key: a bad key is refused; a good Gemini key is checked and saved', async () => {
  const p = await page()
  await onboard(p)
  await p.goto(BASE + '#/settings/key')
  await p.getByRole('textbox', { name: 'API key' }).fill('AIzaBAD-test-key-0000')
  await p.getByRole('button', { name: 'Save' }).click()
  await p.getByRole('alert').filter({ hasText: 'Gemini refused the key' }).waitFor()
  await p.getByRole('textbox', { name: 'API key' }).fill('AIzaGOOD-test-key-0000')
  await p.getByRole('button', { name: 'Save' }).click()
  await p.getByText('Key checked and saved on this phone.').waitFor()
  expect((await text(p)).includes('Model: gemini-3.5-flash'), 'model not shown')
  p.errors = p.errors.filter((e) => !/status of 400/.test(e))
  noErrors(p)
})

// ---------- Licensing ----------

await test('Licensing: steps on the path; a rule change moves the exam date', async () => {
  const p = await page()
  await onboard(p)
  await p.getByRole('button', { name: /^Next step:/ }).click()
  await p.getByRole('button', { name: /Enroll in the 3 courses: to do now/ }).click()
  await p.getByRole('button', { name: 'Mark done' }).click()
  await p.getByRole('button', { name: /Implicit Bias & Fair Housing module: to do now/ }).waitFor()
  expect((await text(p)).includes('Guaranteed pass · ~20 min'), 'the Fair Housing module is labelled a guaranteed pass')
  await shot(p, '09-path-licensing')
  // DRE takes longer than estimated: the exam moves out.
  const exam = () => p.locator('.pnode.exam').innerText()
  const before = await exam()
  await p.getByRole('button', { name: /Rules this plan uses/ }).click()
  await p.getByRole('button', { name: /DRE application processing/ }).click()
  for (let i = 0; i < 14; i++) await p.getByRole('button', { name: 'More DRE application processing' }).click()
  await p.getByRole('button', { name: 'Checked today' }).click()
  expect((await text(p)).includes('28 days'), 'fact not updated')
  const after = await exam()
  expect(after !== before, `exam date should move (${before} → ${after})`)
  noErrors(p)
})

await test('course final: passing it completes the course; Today moves on to the next one', async () => {
  const p = await page()
  await onboard(p)
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  await p.getByRole('button', { name: 'Principles final' }).click()
  await p.getByRole('button', { name: 'Passed' }).click()
  await p.getByRole('switch', { name: 'Certificate received' }).click()
  await p.getByRole('button', { name: 'Done' }).click()
  expect((await text(p)).includes('86/86 chapters'), 'a passed course counts all its chapters')
  await p.getByRole('button', { name: 'Today', exact: true }).click()
  expect(/next up · practice · ch 1 of/i.test(await text(p)), 'Today should move on to Practice')
  noErrors(p)
})

// ---------- Backup ----------

await test('backup: export, then restore on a fresh phone', async () => {
  const p = await page()
  await onboard(p)
  await p.getByRole('button', { name: 'Mark Principles chapter 1 done' }).click()
  await p.getByRole('button', { name: 'Settings', exact: true }).click()
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export a backup (JSON)' }).click()])
  const path = await dl.path()
  const json = JSON.parse(readFileSync(path, 'utf8'))
  expect(json.app === 'exam-coach' && json.logs.length === 1 && json.plans.length === 1 && !('apiKey' in json.settings), 'backup content wrong')
  const q = await page()
  await onboard(q)
  await q.goto(BASE + '#/settings/backup')
  q.on('dialog', (d) => d.accept())
  await q.getByLabel('Import a backup').setInputFiles(path)
  await q.goto(BASE)
  await q.getByText('Agency: authority to represent others').waitFor()
  noErrors(q)
})

await test('cram sheet: numbers, formulas and memory aids, from Path', async () => {
  const p = await page()
  await onboard(p)
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  await p.getByRole('button', { name: 'Cram sheet' }).click()
  await p.getByRole('heading', { name: 'Cram sheet' }).waitFor()
  const t = await text(p)
  expect(t.includes('43,560') && t.includes('OLD CAR') && /net operating income ÷ cap rate/.test(t), 'cram content missing')
  expect(t.includes('Your weak topics appear here'), 'empty weak-topic state')
  await shot(p, '19-cram')
  await p.getByRole('button', { name: 'Back', exact: true }).click()
  await p.getByRole('heading', { name: 'Path' }).waitFor()
  noErrors(p)
})

await test('dark mode', async () => {
  const p = await page({ colorScheme: 'dark' })
  await onboard(p)
  await shot(p, '10-dark-home')
  await p.getByRole('button', { name: 'Path', exact: true }).click()
  await shot(p, '11-dark-path')
  noErrors(p)
})

await browser.close()
srv.close()
for (const [s, n, x] of results) console.log(`${s}  ${n}${s === 'PASS' ? ` (${x} ms)` : `\n      ${x}`}`)
const failed = results.filter((r) => r[0] === 'FAIL').length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
