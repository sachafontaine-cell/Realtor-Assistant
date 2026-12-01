// Calendar days as 'YYYY-MM-DD' strings (the phone's local date). Day math is done in UTC on
// these strings, so daylight-saving changes never shift a date.
export type Day = string

const pad = (n: number) => String(n).padStart(2, '0')
const fromUTC = (t: number): Day => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` }
const toUTC = (k: Day) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) }

/** Today (or the day of `t`) on this phone. */
export const dayKey = (t: number | Date = Date.now()): Day => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
export const addDays = (k: Day, n: number): Day => fromUTC(toUTC(k) + n * 86400000)
/** Days from `a` to `b` (positive when b is later). */
export const diffDays = (a: Day, b: Day) => Math.round((toUTC(b) - toUTC(a)) / 86400000)
/** 0 = Sunday … 6 = Saturday. */
export const weekday = (k: Day) => new Date(toUTC(k)).getUTCDay()
export const maxDay = (...ks: (Day | undefined)[]): Day => ks.filter((k): k is Day => !!k).sort().at(-1)!
export const isDay = (k: unknown): k is Day => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k)

export const fmtDay = (k: Day) => new Date(toUTC(k)).toLocaleDateString('en', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
export const fmtShort = (k: Day) => new Date(toUTC(k)).toLocaleDateString('en', { timeZone: 'UTC', month: 'short', day: 'numeric' })

/** 210 → "3 h 30 min", 60 → "1 h", 25 → "25 min". */
export function fmtMin(min: number): string {
  const m = Math.round(Math.abs(min))
  const h = Math.floor(m / 60), r = m % 60
  if (!h) return `${r} min`
  return r ? `${h} h ${r} min` : `${h} h`
}
/** Hours with at most one decimal: 3060 → "51", 3090 → "51.5". */
export const hrs = (min: number) => String(Math.round((min / 60) * 10) / 10)
/** "+3 days", "−1 day", "same day". */
export function fmtShift(days: number): string {
  if (!days) return 'same day'
  const n = Math.abs(days)
  return `${days > 0 ? '+' : '−'}${n} day${n === 1 ? '' : 's'}`
}
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
