// The AI key, straight from the phone (no server in between). Which AI is decided by the key
// pasted in Settings: Gemini ("AIza…", free tier) or Claude ("sk-ant-…"). The key stays on the
// phone, is only ever sent to that AI's own address, and is never logged or backed up.
// Phase 1 only checks and stores the key; quizzes and explanations use it from Phase 2.
import { settings } from './data'

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta'
const CLAUDE = 'https://api.anthropic.com/v1'

/** Pasted keys often carry spaces, line breaks, quotes or invisible characters: keep only key characters. */
export const cleanKey = (k: string) => k.replace(/[^\w.\-]/g, '')
export const isClaudeKey = (k: string | undefined) => !!k && /^sk-ant-/.test(cleanKey(k))
export const provider = (key = settings.get().apiKey): 'gemini' | 'claude' => (isClaudeKey(key) ? 'claude' : 'gemini')

export class AiError extends Error {
  constructor(public code: 'key' | 'offline' | 'busy' | 'other', msg: string) { super(msg) }
}

async function get(url: string, headers: Record<string, string>): Promise<Response> {
  try { return await fetch(url, { headers }) } catch { throw new AiError('offline', 'No internet connection.') }
}
async function why(r: Response) {
  try { const m = String((await r.json())?.error?.message ?? ''); return m ? ` (“${m.slice(0, 140)}”)` : '' } catch { return '' }
}

/** Gemini Flash models this key can use, best first. Also how a key is checked (nothing spent). */
export async function flashModels(key: string): Promise<string[]> {
  const r = await get(`${GEMINI}/models?pageSize=200`, { 'x-goog-api-key': key })
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new AiError('key', `Gemini refused the key${await why(r)}.`)
  if (r.status === 429 || r.status >= 500) throw new AiError('busy', 'Gemini is busy right now.')
  if (!r.ok) throw new AiError('other', `Gemini error ${r.status}${await why(r)}.`)
  const j = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] }
  const names = (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace(/^models\//, ''))
  const v = (n: string) => parseFloat(n.slice(7)) || 0
  const pick = (re: RegExp) => names.filter((n) => re.test(n)).sort((a, b) => v(b) - v(a))
  return [...new Set([
    ...pick(/^gemini-[\d.]+-flash$/).slice(0, 3),
    ...names.filter((n) => n === 'gemini-flash-latest'),
    ...pick(/^gemini-[\d.]+-flash-lite$/).slice(0, 2),
    ...names.filter((n) => n === 'gemini-flash-lite-latest'),
  ])]
}

/** Checks a key without spending anything. Returns the Gemini model to use, if Gemini. */
export async function checkKey(key: string): Promise<string | undefined> {
  if (!isClaudeKey(key)) {
    const list = await flashModels(key)
    if (!list.length) throw new AiError('key', 'No Gemini Flash model is available for this key.')
    return list[0]
  }
  const r = await get(`${CLAUDE}/models?limit=1`, { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' })
  if (r.status === 401 || r.status === 403) throw new AiError('key', 'Claude refused the API key.')
  if (r.status === 429 || r.status >= 500) throw new AiError('busy', 'Claude is busy right now.')
  if (!r.ok) throw new AiError('other', `Claude error ${r.status}${await why(r)}.`)
  return undefined
}
