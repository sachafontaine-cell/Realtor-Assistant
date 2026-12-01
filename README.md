# Exam Coach

California real-estate **salesperson** license, on one plan: the three Easy2Pass courses (Principles, Practice, Finance), the state exam, and the licensing steps through Premier Realty. For the phone (Pixel, Chrome). Installable, opens offline.
Same family as Hablemos, Chef Luc, Travel Sidekick and the Control Center: navy and gold, the fleur-de-lis.

- **Open it:** https://sachafontaine-cell.github.io/Realtor-Assistant/ then Chrome ⋮ → *Install app* (or *Add to Home screen*).
- **Update:** automatic. The app checks when opened and every 30 minutes, and updates when you leave it (never mid-session). Settings → the version at the bottom checks right away.

![Home, a logged session, the plan vs now, Settings with the date preview](docs/screens-1.png)
![Onboarding, licensing steps, a plan revision waiting for approval, dark mode](docs/screens-2.png)

No personal data or keys live in this public repository. Everything stays on your phone (IndexedDB), with a JSON backup you control.

## One-time setup

### 1. Publish the app (on github.com)
1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. Every push to `main` tests, builds and publishes (Actions → *Deploy web app*). Other branches are tested only.

### 2. AI key (optional for now): Gemini, free
1. Open https://aistudio.google.com/apikey → **Create API key** → **Create in new project** → copy it (starts with `AIza`). Never turn on billing in that Google project: it would lose the free tier.
2. In the app: **Settings → AI key → Paste key**. It is checked without spending anything.

Want Claude instead? Paste a Claude key (`sk-ant-…`) in the same place: the app picks the AI from the key. The key stays on this phone only, is sent only to Google (or Anthropic), and is never written into a backup. Quizzes and explanations use it from the next update (Phase 2).

### 3. Install on the Pixel
Open the link above in **Chrome** → ⋮ → **Install app**, then answer the five onboarding questions and tap **Lock my plan**.

## What's in version 1.0 (Phase 1: plan and tracking)
- **Onboarding**: enrollment (or "not yet"), hours already done, weekday / weekend hours, exam-prep hours, Live Scan. A live preview of your dates, then **Lock my plan** saves plan version 1.
- **Home**: today's study blocks (and course finals on the day they're planned), coursework hours (x/135, %), today's hours, plan status (*on track / N study days ahead / behind*), the next licensing step with its exact action, and the **projected exam date** with what sets it. One big *Start today's session* button.
- **The exam date follows you**: it's recomputed from your actual log every time. A missed day pushes it out, a second session the same day pulls it in, more weekly hours in Settings bring it closer. Home says what's setting the date right now:
  - *the course-final waiting rules* (with how many days of slack you have before a missed day moves it),
  - *your coursework pace, then DRE's steps*,
  - *your exam-prep pace*, or *DRE alone* once the courses are done.
- **Session**: what's planned for the rest of today, a timer that keeps running if you close the app, *Finish and log* (minutes editable), and how the exam date moved. *Log time without the timer* for reading away from the phone, a second session, or yesterday.
- **Plan**: the locked version next to *now* for every milestone (3 finals, ready to test, application, exam, license); the three courses (hours, when each final opens, final passed + score, certificate, *Match Easy2Pass* hours); week by week, planned vs done; the study log; every plan version.
- **One locked plan**: your log moves the projection, never the plan. *Update the plan…* shows old and new dates side by side, asks why, and saves a new version only when you tap **Approve**. Earlier versions are kept.
- **Licensing**: the steps as a dependency chain (enroll → Live Scan → finals → certificates → RE 435 application → DRE approval → book → pass → license → Premier Realty), each with its planned date, what it waits on, the exact next action and the official link. Booking asks for your exam date, which then fixes the exam on Home.
- **Rules this plan uses**: every licensing or provider number (hours, minimum days per course, days between finals, exam length and passing score, DRE processing, seat lead time, …) with its source, tier (*Official DRE / Provider / Estimate*) and the day it was last checked. Change one and every date moves; the old value is kept.
- **Settings**: weekday and weekend hours, each day separately, days off, exam-prep hours, with a **live preview** of the exam and ready-to-test dates (and by how many days they move) before you save. AI key, backup (export/import JSON), version and update.

## Where to change what (one place each)
| Thing | Change it in |
|---|---|
| Study hours, days off, exam-prep hours | Settings → Study time (preview before saving) |
| The locked plan | Plan → Update the plan… (approval needed) |
| Hours logged | Session (timer) or Home → Log time; delete in Plan → Study log |
| Hours to match Easy2Pass, final passed, certificate | Plan → tap the course |
| Enrollment date, Live Scan, application, approval, exam date | Licensing → tap the step |
| Licensing and provider rules | Licensing → Rules this plan uses |
| AI key (Gemini or Claude) | Settings → AI key |
| Backup | Settings → Backup |

## Choices made (and how to undo them)
| Choice | Why | To change it |
|---|---|---|
| Finals spaced 18 days apart | Some providers do this; safer until Easy2Pass confirms | Licensing → Rules → *Minimum days between finals* → 0 if Easy2Pass allows back-to-back finals (your dates move in) |
| DRE processing 14 days, seat 21 days, license 14 days | Estimates: DRE posts processing times weekly | Licensing → Rules; check the DRE page before applying |
| Exam 3 hours, 150 questions, 70% | DRE's *Taking the Exam* page (checked Dec 1, 2026) | Licensing → Rules |
| Exam prep 24 hours after the 135 course hours | Practice exams and review; fits in the DRE wait | Settings → Study time → Exam prep |
| Courses studied in order (Principles → Practice → Finance) | One at a time is simplest; the totals are what matter | `project()` in `src/lib/schedule.ts` |
| Behind counts once a day is over; ahead counts at once | A second session shows right away; today isn't "behind" until it ends | `variance()` in `src/lib/plan.ts` |
| A final needs one sitting (2 h estimate) on a day with that much time | You don't split an exam | Licensing → Rules → *Course final* |
| Timer capped at 8 h per entry | A timer left running overnight | `CAP_MIN` in `src/screens/session.tsx` |

## Next
- **Phase 2 (study engine):** quizzes weighted by the DRE exam outline, weak-topic tracking and review, the math warm-up, category mastery and **pass likelihood per test** (each course final and the state exam), weekly review with the smallest catch-up first.
- **Phase 3 (after enrollment):** Easy2Pass course structure and rules, the DRE Reference Book and your two study PDFs as sources, answers with citations, Cram Mode.

## Develop
```
npm install
npm run dev        # http://localhost:5173/Realtor-Assistant/
npm test           # unit tests (schedule, plan, variance, rules, licensing, backup)
npm run e2e        # builds, then Pixel 7 end-to-end tests with screenshots in tests/e2e/shots
npm run icons      # redraws the app icons (scripts/icon-designs.mjs)
```
Code map: `src/lib/schedule.ts` (the projection: capacity, finals, DRE steps, what sets the date), `src/lib/plan.ts` (plan versions, variance, weeks), `src/lib/admin.ts` (licensing steps), `src/lib/facts.ts` (rules with sources), `src/lib/data.ts` + `db.ts` (storage), `src/screens/*` (screens).
