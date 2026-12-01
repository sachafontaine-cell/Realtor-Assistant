import { describe, expect, it } from 'vitest'
import { makeBackup, readBackup, restoreBackup } from './backup'
import { addLog, logs, plans, savePlan, setSettings, settings } from './data'

describe('backup', () => {
  it('round-trips everything except the API key', async () => {
    setSettings({ apiKey: 'AIza-secret-key', week: [60, 60, 60, 60, 60, 60, 60] })
    addLog('2026-12-01', 90, 'principles', 'manual')
    savePlan({ id: 'p1', n: 1, at: 0, reason: 'First plan', status: 'active', startDay: '2026-12-01', baseDone: 0, inputs: { week: [], daysOff: [], prepHours: 24 }, daily: {}, milestones: {} })
    const b = makeBackup()
    expect(JSON.stringify(b)).not.toContain('AIza-secret-key')
    const r = readBackup(JSON.parse(JSON.stringify(b)))
    expect(r.ok).toBe(true)
    logs.set([]); plans.set([])
    if (r.ok) await restoreBackup(r.data)
    expect(logs.get()).toHaveLength(1)
    expect(plans.get()[0].reason).toBe('First plan')
    expect(settings.get().apiKey).toBe('AIza-secret-key') // the phone's key is kept
    expect(settings.get().week[0]).toBe(60)
  })
  it('refuses other files', () => {
    expect(readBackup({ app: 'hablemos' }).ok).toBe(false)
    expect(readBackup(null).ok).toBe(false)
    expect(readBackup({ app: 'exam-coach', format: 2 }).ok).toBe(false)
  })
})
