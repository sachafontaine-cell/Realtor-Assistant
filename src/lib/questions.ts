// New practice questions from the AI, in two passes: one call writes them from the topic notes,
// a second call checks each one (supported by the notes, exactly one best answer, consistent,
// California-correct). Only questions that pass both are kept, then reused like any other.
import { askJson } from './ai'
import { topic, type CatId } from './content'
import type { Question } from './model'
import { uid } from './store'

const WRITE = `You write practice questions for the California DRE real estate salesperson exam.
Rules:
- Use only the facts in the topic notes you are given. Don't test anything the notes don't support.
- Exactly one option is clearly best; the other three are plausible but wrong (common confusions).
- Prefer short scenarios ("A seller…", "An agent…") over bare definitions. No trivia.
- California law where it differs from other states.
- Four options, each a short phrase. Don't use "all of the above" or "none of the above".
- Write original questions; never reproduce questions from any published exam or course.
- "explain": two or three plain sentences on why the answer is right.
- "why": for each option, one short reason it is wrong (empty string for the right one).
- "tip": one memorable distinction or example, under 12 words.
- "difficulty": 1 easy, 2 medium, 3 hard.`

const CHECK = `You review practice questions for the California DRE salesperson exam against the topic notes given.
For each question, decide:
- Is the marked answer supported by the notes and correct under California law?
- Is there exactly one best answer (no other option also defensible)?
- Is it internally consistent and clearly worded?
Answer for every question by its index. "best" is the index (0-3) of the option you think is best.`

const writeSchema = {
  type: 'object', additionalProperties: false, required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['topic', 'stem', 'options', 'answer', 'explain', 'why', 'tip', 'difficulty'],
        properties: {
          topic: { type: 'string' }, stem: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          answer: { type: 'integer' }, explain: { type: 'string' },
          why: { type: 'array', items: { type: 'string' } },
          tip: { type: 'string' }, difficulty: { type: 'integer' },
        },
      },
    },
  },
}
const checkSchema = {
  type: 'object', additionalProperties: false, required: ['reviews'],
  properties: { reviews: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['i', 'ok', 'best', 'issue'], properties: { i: { type: 'integer' }, ok: { type: 'boolean' }, best: { type: 'integer' }, issue: { type: 'string' } } } } },
}

const str = (x: unknown, min = 1, max = 800): x is string => typeof x === 'string' && x.trim().length >= min && x.length <= max

/** Checks the shape of one AI-written question (the AI's output is never trusted as-is). */
export function parseQuestion(x: unknown, allowed: string[]): Omit<Question, 'id' | 'at' | 'source' | 'model'> | null {
  const q = x as Record<string, unknown>
  if (!q || typeof q !== 'object') return null
  const t = q.topic as string
  if (!allowed.includes(t) || !topic(t)) return null
  const opts = q.options as unknown[]
  if (!str(q.stem, 15) || !Array.isArray(opts) || opts.length !== 4 || !opts.every((o) => str(o, 1, 200))) return null
  if (new Set((opts as string[]).map((o) => o.trim().toLowerCase())).size !== 4) return null
  if (!Number.isInteger(q.answer) || (q.answer as number) < 0 || (q.answer as number) > 3) return null
  if (!str(q.explain, 10)) return null
  if ((opts as string[]).some((o) => /all of the above|none of the above/i.test(o))) return null
  const why = Array.isArray(q.why) && q.why.length === 4 && q.why.every((w) => typeof w === 'string') ? (q.why as string[]) : undefined
  const d = Number(q.difficulty)
  return {
    topic: t, cat: topic(t)!.cat as CatId, stem: (q.stem as string).trim(), options: (opts as string[]).map((o) => o.trim()), answer: q.answer as number,
    explain: (q.explain as string).trim(), why, tip: str(q.tip, 1, 160) ? (q.tip as string).trim() : undefined, difficulty: d === 1 || d === 3 ? d : 2,
  }
}

export interface GenResult { kept: Question[]; rejected: number }

/** Writes about `count` questions spread over the topics, checks them, returns the ones that pass. */
export async function generate(topics: string[], count = 6): Promise<GenResult> {
  const list = [...new Set(topics)].filter((t) => topic(t) && !t.startsWith('math.')).slice(0, 4)
  if (!list.length) return { kept: [], rejected: 0 }
  const notes = list.map((t) => `[${t}] ${topic(t)!.name}: ${topic(t)!.note}`).join('\n')
  const w = await askJson({ system: WRITE, user: `Topic notes:\n${notes}\n\nWrite ${count} questions, spread across these topics (use the topic id in brackets as "topic").`, maxTokens: 700 * count, schema: writeSchema })
  const raw = Array.isArray((w.data as { questions?: unknown[] })?.questions) ? (w.data as { questions: unknown[] }).questions : []
  const parsed = raw.map((x) => parseQuestion(x, list)).filter((x): x is NonNullable<typeof x> => !!x)
  if (!parsed.length) return { kept: [], rejected: raw.length }
  const listing = parsed.map((q, i) => `#${i} [${q.topic}] ${q.stem}\n${q.options.map((o, j) => `  ${j}. ${o}`).join('\n')}\n  Marked answer: ${q.answer}`).join('\n\n')
  const c = await askJson({ system: CHECK, user: `Topic notes:\n${notes}\n\nQuestions:\n${listing}`, maxTokens: 120 * parsed.length, schema: checkSchema })
  const reviews = Array.isArray((c.data as { reviews?: unknown[] })?.reviews) ? (c.data as { reviews: { i: number; ok: boolean; best: number }[] }).reviews : []
  const now = Date.now()
  const kept = parsed.filter((q, i) => reviews.some((r) => r.i === i && r.ok === true && r.best === q.answer))
    .map((q) => ({ ...q, id: `ai-${uid()}`, at: now, source: 'ai' as const, model: w.model }))
  return { kept, rejected: raw.length - kept.length }
}
