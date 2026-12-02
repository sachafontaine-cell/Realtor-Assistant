// New practice questions from the AI, in two passes: one call writes them from the topic notes,
// a second call checks each one (supported by the notes, exactly one best answer, consistent,
// California-correct). Only questions that pass both are kept, then reused like any other.
import { askJson } from './ai'
import { topic, type CatId } from './content'
import type { Question } from './model'
import { uid } from './store'

/** Bump when the writing style changes: older AI questions stop being asked. */
export const STYLE = 2

const WRITE = `You write practice questions for the California DRE real estate salesperson examination. They must read exactly like the real exam.

DRE house style (from DRE's official samples: form RE 425 and the DRE Reference Book's exam chapter):
- Most stems are an incomplete sentence that ends with a colon, completed by each option: "In a deed of trust, the borrower is referred to as the:" with options "beneficiary." "trustee." "trustor." "mortgagee."
- Other stems are direct questions: "Which of the following is NOT required for a deed to be valid?"
- When the stem ends with a colon, each option starts in lower case and ends with a period, and reads as a grammatical completion of the stem.
- Formal, precise legal and industry vocabulary (trustor, beneficiary, grantee, fiduciary, constructive notice, chattel real, freehold), the way statutes and DRE write. No chatty words. People are mostly roles ("a broker", "the seller", "a licensee") or letters (A and B); now and then, as DRE does, a single surname ("Brown purchased a note...") or the second person ("You are a California real estate broker..."). Never first names.
- Four options of similar length and grammatical form. Wrong options are plausible: real terms, real numbers, common confusions. Never "both a and b" or joke answers.
- About one question in ten uses "all of the above", "none of the above" or "any of the above", as DRE's samples do. It is always option (d), and it is correct only if it is literally true (every other option correct, or none correct). Use it as a wrong answer as often as a right one.
- DRE asks for the best answer with qualifiers: "best defines", "most accurately", "most likely", "most nearly" (math with rounded options), "least important", "usually", "generally", "as a matter of practice". Use them when several options hold some truth, and make the best one clearly best.
- Watch for absolutes the way DRE tests them ("Under no circumstances may a broker:"): the right answer is something truly prohibited or required, never a merely unwise act.
- Mix: about half straight knowledge (rules, numbers, definitions), half short applied situations ("A broker who receives...", "When a buyer..."). About a third should be hard: the fine distinctions DRE likes to test (void vs voidable, CLTA vs ALTA, insured vs guaranteed, appurtenant vs in gross).
- About one question in eight is negative, as DRE warns examinees: "All of the following are required ..., EXCEPT:" or "Which of the following is NOT ...?" (NOT and EXCEPT in capitals). Three options are true; the answer is the one that is not.

Content rules:
- Use only the facts in the topic notes you are given; California law where it differs from other states. Don't test anything the notes don't support.
- Exactly one option is clearly correct.
- Write original questions; never reproduce questions from any published exam, textbook or course.
- "explain": two or three plain sentences on why the answer is right.
- "why": for each option, one short reason it is wrong (empty string for the right one), like the worked analyses in DRE's Reference Book.
- "tip": one memorable distinction or example, under 12 words.
- "difficulty": 1 easy, 2 medium, 3 hard.`

const CHECK = `You review practice questions for the California DRE salesperson exam against the topic notes given.
For each question, decide:
- Is the marked answer supported by the notes and correct under California law?
- Is there exactly one best answer (no other option also defensible)?
- Is it internally consistent and clearly worded?
- Does it read like a DRE exam question (formal wording; a colon stem completed by every option, or a direct question; four plausible options of similar form; "all/none/any of the above" only as the last option and only if literally true or false as marked)? If not, set ok to false.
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
  if ((opts as string[]).some((o) => /both \(?a\)?\.? and/i.test(o))) return null
  // "All/none/any of the above" only works as the last option.
  if ((opts as string[]).some((o, k) => k !== 3 && /\b(all|none|any) of the above\b/i.test(o))) return null
  const why = Array.isArray(q.why) && q.why.length === 4 && q.why.every((w) => typeof w === 'string') ? (q.why as string[]) : undefined
  const d = Number(q.difficulty)
  return {
    topic: t, cat: topic(t)!.cat as CatId, stem: (q.stem as string).trim(), options: (opts as string[]).map((o) => { const x = o.trim(); return /[.?!]$/.test(x) ? x : x + '.' }), answer: q.answer as number,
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
    .map((q) => ({ ...q, id: `ai-${uid()}`, at: now, source: 'ai' as const, model: w.model, style: STYLE }))
  return { kept, rejected: raw.length - kept.length }
}
