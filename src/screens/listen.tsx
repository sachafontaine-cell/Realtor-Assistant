// The audio guide: add the episodes once (from Google Drive), then listen with speed, skip and
// resume. A mini player stays on the tab screens while an episode is loaded.
import { useRef, useState } from 'preact/hooks'
import { addFiles, clock, episodes, finished, pause, play, player, prev, next, RATES, removeEpisode, savedPos, seekTo, setRate, skip, toggle, type Episode } from '../lib/audio'
import { go, route, type Route } from '../lib/nav'
import { Icon, Spinner } from '../ui'

let from: Route | undefined
/** Opens the audio guide (optionally starting an episode); Back returns where you were. */
export function openListen(key?: string) {
  from = route.get()
  if (key) void play(key)
  go('listen')
}
const back = () => { const f = from; from = undefined; go(f?.name ?? 'home', f?.section, true) }

const label = (e: Episode) => (e.from && e.from === e.to ? `Chapter ${e.from} · exam focus` : `${e.n ? String(e.n).padStart(2, '0') : ''}${e.from ? ` · Ch ${e.from}–${e.to}` : ''}`)

export function Listen() {
  const list = episodes.use()
  const p = player.use()
  const done = finished.use()
  const file = useRef<HTMLInputElement>(null)
  const [adding, setAdding] = useState(false)
  const [note, setNote] = useState('')
  const [manage, setManage] = useState(false)
  const cur = list.find((e) => e.key === p.key)
  const add = async (fs: File[]) => {
    if (!fs.length) return
    setAdding(true); setNote('')
    try { const n = await addFiles(fs); setNote(n ? `Added ${n} episode${n === 1 ? '' : 's'}.` : 'Those weren’t audio files: pick the MP3s.') } catch { setNote('Couldn’t save them on this phone (storage blocked?).') }
    setAdding(false)
  }
  return (
    <main class="main listen">
      <div class="between">
        <button class="iconbtn ring press" aria-label="Back" onClick={back}><Icon.back /></button>
        <h1 class="h2 grow" style={{ marginLeft: '8px' }}>Audio guide</h1>
      </div>
      <p class="muted small">Real Estate Principles: each chapter’s big picture, key terms and what the state exam asks. About 20 minutes an episode.</p>

      {cur && (
        <section class="card card-pad stack nowplaying" aria-label="Now playing">
          <span class="label">Now playing · {label(cur)}</span>
          <b class="np-title">{cur.title}</b>
          <input type="range" class="seek" min={0} max={Math.max(1, Math.floor(p.d))} step={1} value={Math.floor(p.t)} aria-label="Position" onInput={(e) => seekTo(Number((e.target as HTMLInputElement).value))} />
          <div class="between muted small num"><span>{clock(p.t)}</span><span>−{clock(Math.max(0, p.d - p.t) / p.rate)}{p.rate !== 1 ? ` at ${p.rate}×` : ''}</span></div>
          <div class="controls">
            <button class="iconbtn press" aria-label="Previous episode" onClick={prev}><span class="ctl">⏮</span></button>
            <button class="iconbtn press" aria-label="Back 15 seconds" onClick={() => skip(-15)}><span class="ctl">−15</span></button>
            <button class="playbtn press" aria-label={p.playing ? 'Pause' : 'Play'} onClick={toggle}>{p.busy ? <Spinner /> : p.playing ? <Icon.pause /> : <Icon.play />}</button>
            <button class="iconbtn press" aria-label="Forward 30 seconds" onClick={() => skip(30)}><span class="ctl">+30</span></button>
            <button class="iconbtn press" aria-label="Next episode" onClick={next}><span class="ctl">⏭</span></button>
          </div>
          <div class="speeds" role="group" aria-label="Speed">
            {RATES.map((r) => <button class={`press${p.rate === r ? ' on' : ''}`} aria-pressed={p.rate === r} onClick={() => setRate(r)}>{r}×</button>)}
          </div>
          {p.error && <p class="err" role="alert">{p.error}</p>}
        </section>
      )}

      {list.length ? (
        <section class="section" aria-label="Episodes">
          <div class="between"><span class="label">Episodes</span><span class="muted small">{done.filter((k) => list.some((e) => e.key === k)).length} of {list.length} heard</span></div>
          <div class="setgroup">
            {list.map((e) => {
              const heard = done.includes(e.key)
              const pos = savedPos(e.key)
              const on = e.key === p.key
              return (
                <div class={`eprow${on ? ' on' : ''}`}>
                  <button class="grow press eprow-main" onClick={() => (on ? toggle() : play(e.key))} aria-label={`${on && p.playing ? 'Pause' : 'Play'} episode ${e.n}: ${e.title}`}>
                    <span class="epicon">{on && p.playing ? <Icon.pause /> : heard ? <Icon.check /> : <Icon.play />}</span>
                    <span class="grow"><b>{label(e)}</b><br /><span class="small">{e.title}</span>{!heard && pos > 5 && !on && <span class="muted small"> · resume at {clock(pos)}</span>}</span>
                  </button>
                  {manage && <button class="link small press" aria-label={`Remove episode ${e.n}`} onClick={() => removeEpisode(e.key)}>Remove</button>}
                </div>
              )
            })}
          </div>
          <div class="between">
            <button class="link small press" onClick={() => file.current?.click()}>Add or update episodes</button>
            <button class="link small press" onClick={() => setManage(!manage)}>{manage ? 'Done' : 'Manage'}</button>
          </div>
        </section>
      ) : (
        <section class="card card-pad stack" aria-label="Add episodes">
          <b>Add your episodes (one time)</b>
          <ol class="small steps-ol">
            <li>Tap <b>Add episodes</b> below.</li>
            <li>In the file picker, open <b>Google Drive</b> (on iPhone: Browse → Google Drive), then <b>Immobiliers › Realtor License › Audio guide - Real Estate Principles</b>.</li>
            <li>Select all the episodes (long-press one, then tap the others).</li>
          </ol>
          <span class="muted small">They’re saved on this phone, so they play offline and with the screen locked. They stay private: nothing is uploaded.</span>
        </section>
      )}
      {!list.length && <button class="btn btn-primary btn-big press" onClick={() => file.current?.click()} disabled={adding}>{adding ? <><Spinner /> Saving…</> : 'Add episodes'}</button>}
      {note && <p class="muted small" role="status">{note}</p>}
      <input ref={file} type="file" accept="audio/*,.mp3" multiple hidden onChange={(e) => { const input = e.target as HTMLInputElement; const fs = Array.from(input.files ?? []); input.value = ''; void add(fs) }} aria-label="Episode files" />
    </main>
  )
}

/** Small player above the tab bar while an episode is loaded. */
export function MiniPlayer() {
  const p = player.use()
  const list = episodes.use()
  const cur = list.find((e) => e.key === p.key)
  if (!cur) return null
  return (
    <div class="miniplayer" role="region" aria-label="Audio player">
      <button class="grow press mini-title" onClick={() => openListen()}><span class="muted small">{label(cur)}</span><b>{cur.title}</b></button>
      <button class="iconbtn press" aria-label="Back 15 seconds" onClick={() => skip(-15)}><span class="ctl">−15</span></button>
      <button class="iconbtn press" aria-label={p.playing ? 'Pause' : 'Play'} onClick={() => (p.playing ? pause() : toggle())}>{p.playing ? <Icon.pause /> : <Icon.play />}</button>
      <div class="mini-bar" style={{ width: `${p.d ? (p.t / p.d) * 100 : 0}%` }} />
    </div>
  )
}
