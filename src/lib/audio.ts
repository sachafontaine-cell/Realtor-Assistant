// The audio guide: MP3 episodes you add from your phone (they live in your Google Drive, never on
// this website), kept on the phone (Cache Storage) and played by one app-wide player. Playback
// continues across screens and with the screen locked; the lock screen shows play/pause/skip.
// Each episode remembers where you stopped; speed is remembered too.
import { createStore } from './store'

export interface Episode {
  key: string
  /** Original file name. */
  name: string
  /** Episode number and total ("Principles 03 of 10 …"). */
  n: number
  of?: number
  /** Chapters it covers. */
  from?: number
  to?: number
  title: string
  size: number
}

const CACHE = 'ai-realtor-audio'
const BASE = 'https://audio.ai-realtor.local/'
const LIST_KEY = 'ai-realtor.episodes'
const POS_KEY = 'ai-realtor.audiopos'
const RATE_KEY = 'ai-realtor.audiorate'
const DONE_KEY = 'ai-realtor.audiodone'
export const RATES = [0.8, 1, 1.25, 1.5, 1.75, 2]

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d } catch { return d } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked */ } }

/** "Principles 03 of 10 - Ch 19-26 - Prior occupant's use.mp3" → number, total, chapters, title. */
export function parseName(name: string): Omit<Episode, 'key' | 'size' | 'name'> {
  const base = name.replace(/\.[a-z0-9]+$/i, '')
  const m = base.match(/(\d+)\s*of\s*(\d+)/i)
  const ch = base.match(/Ch\.?\s*(\d+)\s*[-–]\s*(\d+)/i)
  const title = base.split(/\s+-\s+/).slice(ch ? 2 : 1).join(' - ') || base
  const n = m ? Number(m[1]) : Number(base.match(/\d+/)?.[0] ?? 0)
  return { n, of: m ? Number(m[2]) : undefined, from: ch ? Number(ch[1]) : undefined, to: ch ? Number(ch[2]) : undefined, title }
}

export const episodes = createStore<Episode[]>(read<Episode[]>(LIST_KEY, []))
export interface PlayerState { key?: string; playing: boolean; t: number; d: number; rate: number; busy?: boolean; error?: string }
export const player = createStore<PlayerState>({ playing: false, t: 0, d: 0, rate: read(RATE_KEY, 1) })
export const finished = createStore<string[]>(read<string[]>(DONE_KEY, []))
const positions: Record<string, number> = read(POS_KEY, {})
export const savedPos = (key: string) => positions[key] ?? 0

const sorted = (list: Episode[]) => [...list].sort((a, b) => a.n - b.n || a.name.localeCompare(b.name))

/** Saves the chosen MP3 files on the phone; a file with the same name replaces the old one. */
export async function addFiles(files: FileList | File[]): Promise<number> {
  const c = await caches.open(CACHE)
  const list = [...episodes.get()]
  let added = 0
  for (const f of Array.from(files)) {
    if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|wav)$/i.test(f.name)) continue
    const key = BASE + encodeURIComponent(f.name)
    await c.put(key, new Response(f, { headers: { 'content-type': f.type || 'audio/mpeg' } }))
    const i = list.findIndex((e) => e.key === key)
    const ep: Episode = { key, name: f.name, size: f.size, ...parseName(f.name) }
    if (i >= 0) list[i] = ep; else list.push(ep)
    added++
  }
  const next = sorted(list)
  episodes.set(next)
  write(LIST_KEY, next)
  navigator.storage?.persist?.().catch(() => {})
  return added
}

export async function removeEpisode(key: string) {
  if (player.get().key === key) stop()
  await (await caches.open(CACHE)).delete(key).catch(() => false)
  const next = episodes.get().filter((e) => e.key !== key)
  episodes.set(next)
  write(LIST_KEY, next)
}

/** The episode that covers a chapter of the course (Principles): a single-chapter episode first. */
export const episodeFor = (ch: number) => episodes.get().filter((e) => e.from != null && e.to != null && ch >= e.from && ch <= e.to).sort((a, b) => (a.to! - a.from!) - (b.to! - b.from!))[0]

let el: HTMLAudioElement | undefined
let url: string | undefined
let lastSave = 0

function audio(): HTMLAudioElement {
  if (el) return el
  el = new Audio()
  el.preload = 'auto'
  const sync = () => player.set((p) => ({ ...p, t: el!.currentTime, d: Number.isFinite(el!.duration) ? el!.duration : p.d, playing: !el!.paused }))
  el.addEventListener('timeupdate', () => {
    sync()
    const k = player.get().key
    if (k && Date.now() - lastSave > 3000) { lastSave = Date.now(); positions[k] = el!.currentTime; write(POS_KEY, positions) }
    positionState()
  })
  el.addEventListener('play', sync)
  el.addEventListener('pause', () => { sync(); const k = player.get().key; if (k) { positions[k] = el!.currentTime; write(POS_KEY, positions) } })
  el.addEventListener('loadedmetadata', sync)
  el.addEventListener('ended', () => {
    const k = player.get().key
    if (k) { positions[k] = 0; write(POS_KEY, positions); if (!finished.get().includes(k)) { finished.set([...finished.get(), k]); write(DONE_KEY, finished.get()) } }
    next()
  })
  return el
}

function positionState() {
  const ms = navigator.mediaSession
  if (!ms?.setPositionState || !el || !Number.isFinite(el.duration)) return
  try { ms.setPositionState({ duration: el.duration, position: Math.min(el.currentTime, el.duration), playbackRate: el.playbackRate }) } catch { /* not supported */ }
}

function mediaSession(ep: Episode) {
  const ms = navigator.mediaSession
  if (!ms) return
  try {
    ms.metadata = new MediaMetadata({ title: `${ep.n ? `${String(ep.n).padStart(2, '0')} · ` : ''}${ep.from ? `Ch ${ep.from}–${ep.to}: ` : ''}${ep.title}`, artist: 'AI-Realtor audio guide', album: 'Real Estate Principles' })
    ms.setActionHandler('play', () => resume())
    ms.setActionHandler('pause', () => pause())
    ms.setActionHandler('seekbackward', () => skip(-15))
    ms.setActionHandler('seekforward', () => skip(30))
    ms.setActionHandler('previoustrack', () => prev())
    ms.setActionHandler('nexttrack', () => next())
    ms.setActionHandler('seekto', (d) => { if (d.seekTime != null) seekTo(d.seekTime) })
  } catch { /* partial support */ }
}

/** Plays an episode from where you left off (or the start). */
export async function play(key: string, from?: number) {
  const ep = episodes.get().find((e) => e.key === key)
  if (!ep) return
  player.set((p) => ({ ...p, key, busy: true, error: undefined }))
  try {
    const r = await (await caches.open(CACHE)).match(key)
    if (!r) throw new Error('This episode isn’t on the phone any more: add it again.')
    const a = audio()
    if (url) URL.revokeObjectURL(url)
    url = URL.createObjectURL(await r.blob())
    a.src = url
    a.currentTime = from ?? savedPos(key)
    a.playbackRate = player.get().rate
    mediaSession(ep)
    await a.play()
    a.playbackRate = player.get().rate // some browsers reset it when the source changes
    player.set((p) => ({ ...p, busy: false }))
  } catch (e) {
    player.set((p) => ({ ...p, busy: false, playing: false, error: e instanceof Error ? e.message : String(e) }))
  }
}

export function pause() { el?.pause() }
export function resume() { const k = player.get().key; if (!k) return; if (el?.src) void el.play(); else void play(k) }
export function toggle() { if (el && !el.paused) pause(); else resume() }
export function skip(sec: number) { if (!el) return; el.currentTime = Math.max(0, Math.min((el.duration || 0) - 0.5, el.currentTime + sec)) }
export function seekTo(sec: number) { if (el) el.currentTime = sec }
export function setRate(r: number) { player.set((p) => ({ ...p, rate: r })); write(RATE_KEY, r); if (el) el.playbackRate = r; positionState() }
export function stop() { el?.pause(); if (el) el.removeAttribute('src'); player.set((p) => ({ ...p, key: undefined, playing: false, t: 0, d: 0 })) }
function step(by: number) {
  const list = episodes.get()
  const i = list.findIndex((e) => e.key === player.get().key)
  const n = list[i + by]
  if (n) void play(n.key, 0); else if (by > 0) { pause(); player.set((p) => ({ ...p, playing: false })) }
}
export const next = () => step(1)
export const prev = () => { if (el && el.currentTime > 5) { el.currentTime = 0; return } step(-1) }

export const clock = (s: number) => { const t = Math.max(0, Math.floor(s)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), ss = t % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(ss).padStart(2, '0')}` }
