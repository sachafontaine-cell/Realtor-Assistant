// Listening without any files: the phone reads a chapter aloud with its own voice (Web Speech).
// It reads the skim (hand-picked for the exam where available) and then the app's exam notes,
// sentence group by sentence group, remembering where you stopped. Nothing leaves the phone.
import type { Block } from './reflow'
import type { Topic } from './content'
import { createStore } from './store'

export interface Part { text: string; i?: number }

const KEEP = new Set(['REIT', 'RESPA', 'ALTA', 'HUD', 'FICO', 'NAR', 'PITI', 'OSHA', 'NIMBY', 'CERCLA', 'TILA', 'CLUE', 'OK', 'MERS', 'SAFE',
  'OLD', 'CAR', 'NOT', 'ALL', 'AND', 'OR', 'ONE', 'TWO', 'ACT', 'NO', 'YES', 'ANY', 'THE', 'EXCEPT', 'AIDS'])

/** Text as it should be spoken: no cross-references, acronyms letter by letter, amounts in words. */
export function speakable(t: string): string {
  return t
    .replace(/\[[^\]]*\]/g, '').replace(/\(\s*\)/g, '').replace(/\bpg\.\s*\d+/g, '')
    .replace(/\be\.g\.,?/g, 'for example,').replace(/\bi\.e\.,?/g, 'that is,').replace(/\betc\./g, 'et cetera.').replace(/\bvs\./g, 'versus')
    .replace(/\bd\.b\.a\./g, 'D B A').replace(/\bCalif\./g, 'California').replace(/§§?\s*/g, 'section ')
    .replace(/\b1[-–]4\b/g, 'one-to-four').replace(/CC&Rs/g, 'C C and Rs').replace(/&/g, ' and ')
    .replace(/\$([\d,]+(?:\.\d+)?)(\s*(?:million|billion|thousand))?/g, (_, n: string, u?: string) => `${n}${u ?? ''} dollars`)
    .replace(/\b([A-Z]{2,5})(s?)\b/g, (m, w: string, s: string) => (KEEP.has(w) ? m : w.split('').join(' ') + s))
    .replace(/\s+([,.;:])/g, '$1').replace(/\s{2,}/g, ' ').trim()
}

const textOf = (b: Block) => ('runs' in b ? b.runs.map((r) => r[0]).join('') : '')

/** What to read for a chapter: its title, the shown blocks (skim), then the exam notes. */
export function speechParts(view: (Block | null)[], notes: Topic[], ch: number, title: string): Part[] {
  const out: Part[] = [{ text: `Chapter ${ch}. ${title}.` }]
  view.forEach((b, i) => {
    if (!b) return
    if ((b.k === 'p' || b.k === 'li') && b.cont) out.push({ text: `${b.cont}.`, i })
    if (b.k === 'h') out.push({ text: `${b.text}.`, i })
    else if (b.k === 'p' || b.k === 'li') out.push({ text: textOf(b), i })
    else if (b.k === 'def') out.push({ text: `${b.term[0].toUpperCase()}${b.term.slice(1)}: ${textOf(b)}`, i })
  })
  if (notes.length) {
    out.push({ text: 'On the state exam: the app’s notes for this chapter.' })
    for (const n of notes) {
      out.push({ text: `${n.name}. ${n.note}` })
      if (n.since) out.push({ text: `Heads up: newer than your textbook. ${n.since}` })
    }
  }
  out.push({ text: `End of chapter ${ch}.` })
  return out.map((p) => ({ ...p, text: speakable(p.text) })).filter((p) => p.text)
}

const POS_KEY = 'ai-realtor.speakpos'
const RATE_KEY = 'ai-realtor.speakrate'
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d } catch { return d } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* fine */ } }
export const SPEAK_RATES = [0.8, 1, 1.25, 1.5, 1.75, 2]

export interface Reading { key?: string; title?: string; i: number; n: number; playing: boolean; rate: number; block?: number }
export const reading = createStore<Reading>({ i: 0, n: 0, playing: false, rate: read(RATE_KEY, 1) })
const positions: Record<string, number> = read(POS_KEY, {})
let parts: Part[] = []
let token = 0

export const canSpeak = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'

/** The best English voice on this phone (the natural-sounding ones first). */
function voice(): SpeechSynthesisVoice | undefined {
  const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]US/i.test(v.lang))
  const all = vs.length ? vs : speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang))
  return all.find((v) => /premium|enhanced|natural|neural/i.test(v.name)) ?? all.find((v) => /google us english|samantha|ava|allison/i.test(v.name)) ?? all.find((v) => v.localService) ?? all[0]
}

function sayFrom(i: number) {
  const s = reading.get()
  if (!s.key || i >= parts.length) { stopReading(true); return }
  const my = ++token
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(parts[i].text)
  const v = voice()
  if (v) { u.voice = v; u.lang = v.lang } else u.lang = 'en-US'
  u.rate = s.rate
  u.onend = () => { if (my === token) sayFrom(i + 1) }
  u.onerror = (e) => { if (my === token && e.error !== 'interrupted' && e.error !== 'canceled') reading.set((r) => ({ ...r, playing: false })) }
  reading.set((r) => ({ ...r, i, playing: true, block: parts[i].i ?? r.block }))
  positions[s.key] = i
  write(POS_KEY, positions)
  speechSynthesis.speak(u)
}

/** Starts (or resumes where you stopped) reading a chapter aloud. */
export function startReading(key: string, title: string, list: Part[]) {
  parts = list
  const from = positions[key] && positions[key] < list.length - 1 ? positions[key] : 0
  reading.set((r) => ({ ...r, key, title, n: list.length, i: from }))
  sayFrom(from)
}
export function pauseReading() { token++; speechSynthesis.cancel(); reading.set((r) => ({ ...r, playing: false })) }
export function resumeReading() { sayFrom(reading.get().i) }
export function toggleReading() { if (reading.get().playing) pauseReading(); else resumeReading() }
export function stepReading(by: number) { sayFrom(Math.max(0, Math.min(parts.length - 1, reading.get().i + by))) }
export function setReadingRate(rate: number) {
  write(RATE_KEY, rate)
  reading.set((r) => ({ ...r, rate }))
  if (reading.get().playing) sayFrom(reading.get().i)
}
/** Stops reading; at the end of a chapter the next time starts from the top. */
export function stopReading(finished = false) {
  token++
  if (canSpeak()) speechSynthesis.cancel()
  const k = reading.get().key
  if (finished && k) { delete positions[k]; write(POS_KEY, positions) }
  reading.set((r) => ({ ...r, key: undefined, playing: false, i: 0, n: 0, block: undefined }))
}
