// What every screen shows, computed fresh from the data on each change (it takes well under a
// millisecond): the projection, the locked plan, and how far ahead or behind you are.
import { plans, useAll } from './data'
import { activePlan, projectState, variance } from './plan'
import { capacity } from './schedule'

export function useLive() {
  const { state, today } = useAll()
  const proj = projectState(state, today)
  const plan = activePlan(plans.get())
  const v = plan ? variance(plan, state.logs, today) : undefined
  const todayCap = capacity(today, { week: state.settings.week, daysOff: state.settings.daysOff })
  const blocks = proj.ok && proj.days[0]?.day === today ? proj.days[0].blocks : []
  return { state, today, proj, plan, v, todayCap, blocks }
}
