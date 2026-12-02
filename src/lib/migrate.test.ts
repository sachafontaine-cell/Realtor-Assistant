import { describe, expect, it } from 'vitest'
import { put } from './db'
import { courses, load, logs, plans } from './data'

describe('Finance → Legal Aspects', () => {
  it('moves saved course, study log and plan milestones to the new third course', async () => {
    put('kv', 'courses', { finance: { id: 'finance', final: 'passed', finalOn: '2027-01-20', cert: true } })
    put('logs', 'l1', { id: 'l1', day: '2026-12-01', at: 1, minutes: 90, track: 'finance', how: 'manual' })
    put('plans', 'p1', { id: 'p1', n: 1, at: 0, reason: 'First plan', status: 'active', startDay: '2026-12-01', baseDone: 0, inputs: { week: [], daysOff: [], prepHours: 24 }, daily: {}, milestones: { 'final:finance': '2027-01-24', exam: '2027-03-03' } })
    await load()
    expect(courses.get().legal.final).toBe('passed')
    expect((courses.get() as Record<string, unknown>).finance).toBeUndefined()
    expect(logs.get()[0].track).toBe('legal')
    expect(plans.get()[0].milestones['final:legal']).toBe('2027-01-24')
    expect(plans.get()[0].milestones.exam).toBe('2027-03-03')
  })
})
