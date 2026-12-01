// The only place the app talks to an AI, straight from the phone (no server in between). Which
// AI is decided by the key pasted in Settings: Gemini ("AIza…", free tier) or Claude ("sk-ant-…").
// The key stays on the phone, is only ever sent to that AI's own address, and is never logged
// or backed up.
import type Anthropic from '@anthropic-ai/sdk'
import { setSettings, settings } from './data'

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta'
/** Claude model for writing and checking questions. */
export const CLAUDE_MODEL = 'claude-opus-5-5'

/** Pasted keys often carry spaces, line breaks, quotes or invisible characters: keep only key characters. */
export const cleanKey = (k: string) => k.replace(/[^\w.\-]/g, '')
export const isClaudeKey = (k: string | undefined) => !!k && /^sk-ant-/.test(cleanKey(k))
export const provider = (key = settings.get().apiKey): 'gemini' | 'claude' => (isClaudeKey(key) ? 'claude' : 'gemini')

export class AiError extends Error {
  constructor(public code: 'nokey' | 'key' | 'offline' | 'busy' | 'refused' | 'bad' | 'other', msg: string) { super(msg) }
}

// ---------- Gemini ----------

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

// A busy model is skipped for 15 minutes (kept in memory for this visit).
const busyUntil = new Map<string, number>()
let modelsCache: { key: string; list: string[]; at: number } | undefined

const thinking = (m: string) => (/^gemini-2\.5/.test(m) ? { thinkingBudget: 512 } : /^gemini-[3-9]|latest/.test(m) ? { thinkingLevel: 'low' } : undefined)

async function geminiJson(key: string, system: string, user: string, maxTokens: number): Promise<{ text: string; model: string }> {
  if (!modelsCache || modelsCache.key !== key || Date.now() - modelsCache.at > 6 * 3600000) {
    try { modelsCache = { key, list: await flashModels(key), at: Date.now() } } catch (e) { if (!settings.get().geminiModel) throw e }
  }
  const good = settings.get().geminiModel
  const pool = [...new Set([good, ...(modelsCache?.list ?? [])].filter((m): m is string => !!m))]
  const order = [...pool.filter((m) => (busyUntil.get(m) ?? 0) < Date.now()), ...pool.filter((m) => (busyUntil.get(m) ?? 0) >= Date.now())].slice(0, 4)
  if (!order.length) throw new AiError('key', 'No Gemini Flash model is available for this key.')
  let last: unknown
  for (const model of order) {
    const t = thinking(model)
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: maxTokens + 2048, responseMimeType: 'application/json', ...(t ? { thinkingConfig: t } : {}) },
    })
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 120000)
    try {
      let r: Response
      try { r = await fetch(`${GEMINI}/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body, signal: ctrl.signal }) } catch { throw new AiError('offline', 'Lost the connection to Gemini.') }
      if (r.status === 429 || r.status >= 500 || r.status === 404) { busyUntil.set(model, Date.now() + 15 * 60000); last = new AiError('busy', r.status === 429 ? 'Gemini’s free limit is reached for the moment. Try again in a minute.' : 'Gemini is busy right now.'); continue }
      if (r.status === 400 || r.status === 403) throw new AiError('key', `Gemini refused the request${await why(r)}.`)
      if (!r.ok) throw new AiError('other', `Gemini error ${r.status}${await why(r)}.`)
      const j = await r.json()
      const text = (j?.candidates?.[0]?.content?.parts ?? []).filter((p: { text?: string; thought?: boolean }) => typeof p.text === 'string' && !p.thought).map((p: { text: string }) => p.text).join('')
      if (!text) { last = new AiError('bad', 'Gemini sent an empty answer.'); continue }
      if (settings.get().geminiModel !== model) setSettings({ geminiModel: model })
      return { text, model }
    } finally { clearTimeout(timer) }
  }
  throw last instanceof AiError ? last : new AiError('busy', 'Gemini is busy right now.')
}

// ---------- Claude ----------

// The SDK loads only when Claude is first needed, so the app opens instantly.
let sdk: Promise<typeof import('@anthropic-ai/sdk')> | null = null
const loadSdk = () => (sdk ??= import('@anthropic-ai/sdk'))

async function claudeClient(key: string): Promise<Anthropic> {
  const { default: A } = await loadSdk()
  return new A({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 120_000 })
}

async function claudeError(e: unknown): Promise<AiError> {
  if (e instanceof AiError) return e
  const { default: A } = await loadSdk()
  if (e instanceof A.AuthenticationError || e instanceof A.PermissionDeniedError) return new AiError('key', 'Claude refused the API key. Check it in Settings.')
  if (e instanceof A.RateLimitError) return new AiError('busy', 'Claude is busy (rate limit). Try again in a minute.')
  if (e instanceof A.InternalServerError) return new AiError('busy', 'Claude is overloaded right now. Try again in a minute.')
  if (e instanceof A.APIConnectionError) return new AiError('offline', 'No connection to Claude. Check the internet.')
  if (e instanceof A.BadRequestError) return new AiError('other', `Claude rejected the request: ${e.message.slice(0, 160)}`)
  if (e instanceof A.APIError) return new AiError('other', `Claude error ${e.status ?? ''}`.trim())
  return new AiError('other', e instanceof Error ? e.message : 'Something went wrong.')
}

async function claudeJson(key: string, system: string, user: string, maxTokens: number, schema: Record<string, unknown>): Promise<{ text: string; model: string }> {
  try {
    const c = await claudeClient(key)
    const msg = await c.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: maxTokens + 4000,
      system,
      messages: [{ role: 'user', content: user }],
      // Low effort: these are short, well-specified writing tasks. The answer must match the schema.
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      // If Claude declines (a false positive on a legal topic), the API retries on a fallback model by itself.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    })
    if (msg.stop_reason === 'refusal') throw new AiError('refused', 'Claude declined to write these questions.')
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    if (!text) throw new AiError('bad', 'Claude sent an empty answer.')
    return { text, model: msg.model }
  } catch (e) { throw await claudeError(e) }
}

// ---------- Shared ----------

/**
 * One JSON answer from whichever AI the key belongs to. `schema` is a JSON Schema: Claude is
 * held to it; Gemini is asked for JSON. Either way the caller checks the result itself.
 */
export async function askJson(o: { system: string; user: string; maxTokens: number; schema: Record<string, unknown> }): Promise<{ data: unknown; model: string }> {
  const key = settings.get().apiKey
  if (!key) throw new AiError('nokey', 'Add an AI key in Settings to get new questions.')
  const r = provider(key) === 'claude' ? await claudeJson(key, o.system, o.user, o.maxTokens, o.schema) : await geminiJson(key, o.system, o.user + `\n\nAnswer with JSON matching this JSON Schema:\n${JSON.stringify(o.schema)}`, o.maxTokens)
  const raw = r.text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
  try { return { data: JSON.parse(raw), model: r.model } } catch { throw new AiError('bad', 'The AI’s answer wasn’t valid JSON.') }
}

/** Checks a key without spending anything. Returns the Gemini model to use, if Gemini. */
export async function checkKey(key: string): Promise<string | undefined> {
  if (!isClaudeKey(key)) {
    const list = await flashModels(key)
    if (!list.length) throw new AiError('key', 'No Gemini Flash model is available for this key.')
    return list[0]
  }
  try { await (await claudeClient(key)).models.retrieve(CLAUDE_MODEL) } catch (e) { throw await claudeError(e) }
  return undefined
}
