# AI-Realtor

California real-estate **salesperson** license, on one plan: the three Easy2Pass courses (Principles, Practice, Legal Aspects), daily study sessions with quizzes, the state exam, and the licensing steps through Premier Realty. For the phone (Pixel, Chrome). Installable, opens offline.
Same family as Hablemos, Chef Luc, Travel Sidekick and the Control Center: navy and gold, the fleur-de-lis.

- **Open it:** https://sachafontaine-cell.github.io/Realtor-Assistant/ then Chrome ⋮ → *Install app* (or *Add to Home screen*). Home-screen name: *AI-Realtor*.
- **Update:** automatic. The app checks when opened and every 30 minutes, and updates when you leave it (never mid-session). Settings → the version at the bottom checks right away.

![Home, a quiz answer with its explanation, the session recap, Progress](docs/screens-1.png)
![The plan vs now, Settings with the date preview, licensing steps, the weekly review](docs/screens-2.png)
![Onboarding, a timed mock exam, a plan revision waiting for approval, dark mode](docs/screens-3.png)

No personal data or keys live in this public repository. Everything stays on your phone (IndexedDB), with a JSON backup you control.

## One-time setup

### 1. Publish the app (on github.com)
1. **Settings → Pages → Build and deployment → Source: GitHub Actions.** (Done.)
2. Every push to `main` tests, builds and publishes (Actions → *Deploy web app*). Other branches are tested only.

### 2. AI key: Gemini, free
1. Open https://aistudio.google.com/apikey → **Create API key** → **Create in new project** → copy it (starts with `AIza`). Never turn on billing in that Google project: it would lose the free tier.
2. In the app: **Settings → AI key → Paste key**. It is checked without spending anything.

Without a key, quizzes use the built-in bank (35 original questions) and the math warm-up. With one, each session asks the AI for about 6 new questions on the thinnest topics of the course you're on (2 calls to write and check them: well inside Gemini's free limits).

Want Claude instead? Paste a Claude key (`sk-ant-…`) in the same place: the app picks the AI from the key (Claude Opus 5.5, low effort; a few cents a day). The key stays on this phone only, is sent only to Google (or Anthropic), and is never written into a backup.

### 3. Install on the Pixel
Open the link above in **Chrome** → ⋮ → **Install app**, then answer the onboarding questions and tap **Lock my plan**.

## What's in it

### Plan and tracking (Phase 1)
- **Home**: today's reading target for each course (e.g. *Finish chapter 4, then start chapter 5*), four tiles (chapters done, pace, exam odds, weak topics; each opens its details), the **projected exam date** with what sets it, the next licensing step, and a *Start today's session* button pinned in thumb reach.
- **Goal: pass comfortably with the least effort.** Course finals are open book (60% to pass), so reading is kept lean; the effort goes to the closed-book state exam, booked once practice scores sit around 78% (8 points over the 70% pass mark). Each day's reading says *Skim*; the reader opens in **Skim** mode, all in the book's own words. Chapters checked by hand (Principles 1–3 so far, in `picks.ts`) show only what the DRE salesperson exam asks, chosen sentence by sentence against DRE's exam outline and stored as sentence fingerprints, never text (about 37% of the chapter), followed by the app's exam notes for that chapter with newer-law flags. Other chapters use rules: headings, definitions, the chapter summary, tables and forms, and from the rest every sentence with a bold key term or an exam-type fact (a number, deadline, amount or percentage; a rule such as required, may not, exempt, unless; a term defined in passing), with whole lists kept alongside their lead-in (about 60% of Principles) with *Full text* one tap away. Reading time defaults to 20 h per course. Licensing steps carry effort labels: the Implicit Bias & Fair Housing module is a guaranteed pass (wrong answers just retry) with a click-through guide; the finals are open book, 60%, 2 tries; the book's own chapter quizzes and the weekly review are marked optional.
- **The exam date follows you**: recomputed from the chapters you tick. A missed day pushes it out, extra chapters pull it in, more weekly hours bring it closer. No timer: tick a chapter when you finish it (each counts as its share of the course’s reading time: 30 hours by default, enough to pass the open-book final comfortably; DRE's nominal 45 hours aren't tracked, only the final counts. Change it in Plan → Rules). Home says what sets the date right now: the course-final waiting rules (with your days of slack), your coursework pace then DRE's steps, your exam-prep pace, or DRE alone.
- **Plan** (four tabs in all: Home, Progress, Plan, Settings), in three sections:
  - **Dates**: every milestone on a timeline, with how far it moved from the locked plan; this week and the next ones (all weeks on tap); plan versions. A new version only when you tap **Approve**.
  - **Courses**: chapters (tick them, enter the chapter titles), final date, final + score, certificate; the activity log.
  - **Licensing**: the steps as a dependency chain (enroll → finals → certificates → Live Scan the week you apply → RE 435 → DRE approval → book → pass → license → Premier Realty), each with its planned date and exact next action; the **rules** the plan uses (folded, unchecked ones first), each with source, tier and last-checked date.
- **Settings**: study hours per weekday/weekend/day, days off, exam-prep hours, with a **live preview** of how your dates move before you save.

### Study engine (Phase 2)
- **Today's session**, built from the plan (never changing it):
  1. **Review**: one question per weak topic that's due.
  2. **Read**: where to get to today in each course, and a tick for each chapter you finish in Easy2Pass.
  3. **Quiz** (15): weighted by the DRE exam outline, nudged toward the course you're on and the categories where you're weaker, without letting weak topics crowd out the rest. Questions seen in the last 3 days are avoided.
  4. **Math warm-up** (5): made on the phone, fresh numbers every time (commissions, LTV, points, cap rate, GRM, interest, prorations, area, net to seller, profit). Wrong options are the classic mistakes.
  5. **Recap**: time, scores, topics covered, new and cleared weak topics, coursework, state exam odds, plan pace, exam date, next milestone and **one next action**.
- **Answers**: tap an option, switch on *I’m guessing* if you are, *Check*. A miss shows the right answer, why your choice is wrong, the concept, and one memorable distinction. A confident right answer stays brief. Every question is labelled *Practice question*.
- **Weak topics**: a miss or an unsure answer makes a topic weak; it's cleared after 4 of the last 5 right across 2 sessions, and comes back after repeated misses. Reviews return after 1, 3, 7, 14, 30 days. Ranked by exam weight × errors × due × unsureness; Progress shows the top 5 (all on tap). Tap one to practice 5 questions on it.
- **Pass likelihood for each test**: the state exam and the three course finals, from your recent answers weighted like each test (with uncertainty for few answers). Shows *Not enough data* until there are 30 answers covering the main categories; then e.g. *78% · expected 81% · confidence medium*.
- **Ready to book**: the legal pass (70%) and your booking threshold (80% by default) are separate. The checklist: expected score, no category under 70%, high-priority weak topics under control, last 2 timed mocks above the threshold, 10+ answers in every category.
- **Mock exam**: official category weights, timed at the state exam's pace (1.2 minutes a question), no feedback until the end.
- **Weekly review** (Home reminds you after 7 days): hours this week vs plan, pace, the **smallest catch-up** ("add 30 min on each of your next 5 study days"), odds now vs a week ago, weak topics new/cleared, exam date vs plan, next licensing step. When the gap is large it offers a new plan version (approval needed).
- **Textbooks in the app**: the Read step, Home and each course open the textbook in the app, at the chapter you're up to and the spot you reached (saved as you scroll). The first time, the school's free PDF is downloaded once onto the phone (4–19 MB, kept in Cache Storage, works offline); nothing from the books is in this repository or the website. pdf.js reads each page's text with its position, size and font, and `reflow.ts` rebuilds it for a phone: paragraphs and bullets (including sentences carried over a page and words split at line ends), margin headings and glossary definitions placed beside their text, key terms in bold, key-term lists as chips. Running heads, footnote markers and the chapter-title art are left out. Every printed page is marked, and *Original page* shows it as printed (zoomable). Tables (boxes set in the book's second font with rows of amounts), forms and pictures appear right in the text as a sharp crop of the printed page, tap to zoom. Lettered and nested lists keep their structure, across page breaks too. Text size is adjustable, and *Done with chapter N* ticks it off. Checked on all 182 chapters: 98% of the words come through, the rest being running heads, dot leaders and figures. The PDF is still a tap away.
- **Listen, no files needed**: *Listen* next to *Read* (and the headphones in the reader) reads the chapter aloud with the phone's own voice: the skim (hand-picked where available), then the app's exam notes. Play/pause, previous/next sentence, speed 0.8×–2×; it follows along in the text and remembers where you stopped. Keep the app open (phones stop speech when locked).
- **Audio guide files (optional, Principles)**: ten ~20-minute episodes (each chapter's big picture, key terms with definitions, and what the state exam asks, with newer-law notes), kept in your private Google Drive, never on this site. *Add episodes* once from the phone's file picker (Google Drive); they're stored on the phone and play offline. The player: play/pause, −15 s / +30 s, previous/next episode, seek, speed 0.8×–2×, resume where you stopped, auto-advance, lock-screen controls (Media Session), and a mini player above the tabs while you use the rest of the app. *Listen* buttons sit next to *Read* for the chapter you're up to.
- **Resume**: the session in progress is saved on the phone, so if the app closes (say, while you read the PDF), *Continue today's session* picks up at the same step and question.
- **Review this topic**: after a miss or a guess (and from any weak topic), one screen with the facts that matter for that topic, the chapter and page in your Principles textbook, a flag when the law changed after the book’s 2019 cutoff, and *Practice 5 questions*.
- **Cram sheet** (Progress, and on Home in the last 10 days): your weakest topics first, then the must-know numbers, formulas, memory aids and exam-day rules. Print or save as PDF.
- **Exam-style questions**: every question follows DRE's own style from its official samples (form RE 425): an incomplete-sentence stem ending in a colon (or a direct question), four options (a)–(d) of similar form that complete it, formal legal wording, plausible wrong answers, NOT/EXCEPT in capitals. From DRE's Reference Book samples too: about one question in ten ends with “all/none/any of the above” (always option d, only when literally true or false), best-answer qualifiers (“most nearly”, “best defines”, “usually”), negative stems, and the odd surname or “You are a California real estate broker…”. The 35 starter questions and the math warm-up are written this way, AI questions are instructed and checked for it, and AI questions from before this style are retired.
- **AI questions** (with a key): written from the topic notes, then **checked by a second AI call** (supported by the notes, exactly one best answer, consistent, California-correct). Only questions that pass both are kept and reused.

## Where to change what (one place each)
| Thing | Change it in |
|---|---|
| Study hours, days off, exam-prep hours | Settings → Study time (preview before saving) |
| Quiz size, mock size, booking threshold | Settings → Quizzes and readiness |
| The locked plan | Plan → Update the plan… (approval needed), or from the weekly review |
| Chapters done, chapter titles | Session → Read, Home → Mark chapters done, or Plan → Courses → tap the course |
| Final passed, certificate | Plan → Courses → tap the course |
| Enrollment date, Live Scan, application, approval, exam date | Plan → Licensing → tap the step |
| Licensing and provider rules (incl. course-final size and pass mark) | Plan → Licensing → Rules this plan uses |
| AI key (Gemini or Claude) | Settings → AI key |
| Backup | Settings → Backup |

## Choices made (and how to undo them)
| Choice | Why | To change it |
|---|---|---|
| Finals spaced 18 days apart, 100 questions, 60% to pass, certificate right away | Easy2Pass’s own pages (checked Dec 1, 2026) | Licensing → Rules |
| DRE processing 14 days, seat 21, license 14 | Estimates: DRE posts processing times weekly | Licensing → Rules |
| Exam 3 hours, 150 questions, 70% | DRE's *Taking the Exam* page (checked Dec 1, 2026) | Licensing → Rules |
| Category weights 25/17/15/14/12/9/8 | DRE salesperson examination content outline | `CATEGORIES` in `src/lib/content.ts` |
| Course-final category split | Estimates until the Easy2Pass outlines are loaded | `COURSE_WEIGHTS` in `src/lib/content.ts` |
| Weak topic cleared after 4 of 5 right across 2 sessions | Recent, repeated evidence, not one lucky session | `WEAK` in `src/lib/mastery.ts` |
| "Not enough data" below 30 answers | Avoid false precision | `EVIDENCE` in `src/lib/mastery.ts` |
| Book at 80% expected score | A margin above the 70% pass | Settings → Quizzes and readiness |
| Claude model: Opus 5.5, low effort, refusal fallback on | Best questions at a low cost; if Claude declines, the API retries on a fallback model | `CLAUDE_MODEL` and `claudeJson` in `src/lib/ai.ts` |
| Data kept under the old name `exam-coach` | So nothing on the phone is lost by the rename | `NAME` in `src/lib/db.ts` |

## Next
**Phase 3:** your Easy2Pass chapter lists and textbook (questions and review cards that follow your chapters), DRE's Reference Book (2010) and Real Estate Law book as secondary sources.

## Develop
```
npm install
npm run dev        # http://localhost:5173/Realtor-Assistant/
npm test           # unit tests (schedule, plan, variance, rules, licensing, backup, math, weak topics, odds, selection, AI checks)
npm run e2e        # builds, then Pixel 7 end-to-end tests with screenshots in tests/e2e/shots (AI faked)
npm run icons      # redraws the app icons (scripts/icon-designs.mjs)
```
Code map: `src/lib/schedule.ts` (projection), `plan.ts` (versions, variance), `admin.ts` (licensing), `facts.ts` (rules), `content.ts` (exam outline and topic notes), `seed.ts` (starter questions), `math.ts` (math warm-up), `mastery.ts` (weak topics, mastery, pass likelihood, readiness), `select.ts` (which questions), `questions.ts` + `ai.ts` (AI writing and checking), `session.ts` (today's session), `src/screens/*`.
