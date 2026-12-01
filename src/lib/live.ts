// What every screen shows, computed fresh from the data on each change (well under a
// millisecond): the projection, the locked plan, ahead/behind, and from your answers the weak
// topics, category mastery and the likelihood of passing each test.
import { attempts, plans, questions, sessions, useAll } from './data'
import { activePlan, projectState, variance } from './plan'
import { capacity } from './schedule'
import { categoryMastery, examWeights, passLikelihood, weakTopics, type CatMastery, type Likelihood } from './mastery'
import { COURSE_WEIGHTS } from './content'
import { COURSES, type CourseId, type Fact, type FactKey, type CourseRec, type Attempt } from './model'

export function useLive() {
  const { state, today } = useAll()
  const proj = projectState(state, today)
  const plan = activePlan(plans.get())
  const v = plan ? variance(plan, state.logs, today) : undefined
  const todayCap = capacity(today, { week: state.settings.week, daysOff: state.settings.daysOff })
  const blocks = proj.ok && proj.days[0]?.day === today ? proj.days[0].blocks : []
  return { state, today, proj, plan, v, todayCap, blocks }
}

export type TestId = 'exam' | CourseId
export interface TestOdds { id: TestId; name: string; l: Likelihood; passed?: boolean; questions: number; passPct: number }

/** The four tests: the state exam and the three course finals (a passed final shows as passed). */
export function testOdds(cats: CatMastery[], facts: Record<FactKey, Fact>, courses: Record<CourseId, CourseRec>): TestOdds[] {
  const out: TestOdds[] = [{ id: 'exam', name: 'State exam', questions: facts['exam.questions'].value, passPct: facts['exam.passPct'].value, l: passLikelihood(cats, examWeights(), facts['exam.questions'].value, facts['exam.passPct'].value) }]
  for (const c of COURSES) out.push({ id: c.id, name: `${c.short} final`, questions: facts['final.questions'].value, passPct: facts['final.passPct'].value, passed: courses[c.id].final === 'passed', l: passLikelihood(cats, COURSE_WEIGHTS[c.id], facts['final.questions'].value, facts['final.passPct'].value) })
  return out
}

export function useStudy() {
  const live = useLive()
  const list = attempts.use()
  questions.use(); sessions.use()
  return { ...live, ...study(list, live.today, live.state.facts, live.state.courses) }
}

export function study(list: Attempt[], today: string, facts: Record<FactKey, Fact>, courses: Record<CourseId, CourseRec>) {
  const weak = weakTopics(list, today)
  const cats = categoryMastery(list)
  const odds = testOdds(cats, facts, courses)
  const mocks = Object.values(sessions.get()).filter((s) => s.kind === 'mock' && s.quiz?.n).map((s) => ({ score: s.quiz!.correct / s.quiz!.n, at: s.at, n: s.quiz!.n }))
  return { attempts: list, weak, cats, odds, mocks }
}

export const pct = (x: number) => `${Math.round(x * 100)}%`
