// Small pieces shared by Today and the daily quiz: which course you're likely on, and the
// audio-guide button for a chapter.
import { COURSES, type Track } from '../lib/model'
import type { Block } from '../lib/schedule'
import { Icon } from '../ui'
import { openListen } from './listen'
import { episodeFor, episodes } from '../lib/audio'

/** What you'd most likely be studying now: today's first planned course. */
export const suggestTrack = (blocks: Block[]): Track => (blocks.find((b) => b.track !== 'final')?.track as Track | undefined) ?? COURSES[0].id

/** Listen to the audio-guide episode for a chapter (or open the guide to add episodes). */
export function ListenButton({ ch, big }: { ch: number; big?: boolean }) {
  episodes.use()
  const ep = episodeFor(ch)
  return <button class={`btn ${big ? 'btn-secondary' : 'btn-quiet btn-sm'} press`} aria-label={ep ? `Listen to episode ${ep.n} (chapters ${ep.from}–${ep.to})` : 'Open the audio guide'} onClick={() => openListen(ep?.key)}><Icon.headphones />{ep ? (ep.from === ep.to ? `Listen · ch ${ep.from}` : `Listen · ep ${ep.n}`) : 'Listen'}</button>
}
