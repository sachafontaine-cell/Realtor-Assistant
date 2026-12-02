// The math warm-up, made on the phone (instant, free, endless): the exam's calculation types
// with fresh numbers each time. Wrong options are the classic mistakes (monthly vs yearly rent,
// multiplying instead of dividing, forgetting the split), so a miss teaches something.
import type { Question } from './model'
import { topic } from './content'

/** Small deterministic random numbers (the same seed gives the same question). */
export function rng(seed: number) {
  let s = seed >>> 0 || 1
  const next = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1_000_000) / 1_000_000 }
  return { next, int: (a: number, b: number) => a + Math.floor(next() * (b - a + 1)), pick: <T,>(xs: T[]) => xs[Math.floor(next() * xs.length)] }
}

const usd = (n: number) => '$' + Math.round(n).toLocaleString('en-US')

type Gen = (r: ReturnType<typeof rng>) => { topic: string; stem: string; right: string; wrong: string[]; explain: string; tip: string }

const GENS: Record<string, Gen> = {
  commission: (r) => {
    const price = r.int(60, 180) * 10000, rate = r.pick([5, 5.5, 6]), side = 50, split = r.pick([60, 70, 80])
    const total = price * rate / 100, mine = total * side / 100 * split / 100
    return { topic: 'math.commission', stem: `A home sells for ${usd(price)} with a commission of ${rate}%, divided equally between the listing and selling brokers. The selling salesperson receives ${split}% of the selling broker’s share. The salesperson’s compensation is:`,
      right: usd(mine), wrong: [usd(total * split / 100), usd(total / 2), usd(total * (100 - split) / 100 / 2)],
      explain: `${usd(price)} × ${rate}% = ${usd(total)}; half = ${usd(total / 2)}; × ${split}% = ${usd(mine)}.`, tip: 'Total → side → split, in that order.' }
  },
  ltv: (r) => {
    const price = r.int(50, 150) * 10000, appraisal = price - r.pick([0, 10000, 20000, 25000]), ltv = r.pick([80, 90, 95])
    const loan = Math.min(price, appraisal) * ltv / 100
    return { topic: 'math.ltv', stem: `A buyer agrees to pay ${usd(price)} for a home that appraises at ${usd(appraisal)}. The lender will make a loan of ${ltv}% of value. The buyer’s down payment will be:`,
      right: usd(price - loan), wrong: [usd(price * (100 - ltv) / 100), usd(loan), usd(appraisal * (100 - ltv) / 100)],
      explain: `LTV uses the lower of price and appraisal: ${usd(Math.min(price, appraisal))} × ${ltv}% = loan ${usd(loan)}. Down payment = price − loan = ${usd(price - loan)}.`, tip: 'Lower of price or appraisal.' }
  },
  points: (r) => {
    const loan = r.int(40, 120) * 10000, pts = r.pick([1, 1.5, 2, 2.5])
    return { topic: 'math.ltv', stem: `A lender charges ${pts} points on a loan of ${usd(loan)}. The cost of the points is:`,
      right: usd(loan * pts / 100), wrong: [usd(loan * pts / 1000), usd(loan * pts / 10), usd((loan / 0.8) * pts / 100)],
      explain: `1 point = 1% of the loan: ${usd(loan)} × ${pts}% = ${usd(loan * pts / 100)}.`, tip: 'Points are on the loan, not the price.' }
  },
  cap: (r) => {
    const noi = r.int(30, 120) * 1000, cap = r.pick([4, 5, 6, 7.5, 8])
    return { topic: 'math.cap', stem: `An apartment building produces an annual net operating income of ${usd(noi)}. Using a capitalization rate of ${cap}%, the estimated value of the property is:`,
      right: usd(noi / (cap / 100)), wrong: [usd(noi * cap / 100), usd(noi * cap), usd(noi / (cap / 100) / 12)],
      explain: `Value = NOI ÷ cap rate = ${usd(noi)} ÷ ${cap / 100} = ${usd(noi / (cap / 100))}.`, tip: 'IRV: Income = Rate × Value.' }
  },
  grm: (r) => {
    const rent = r.int(25, 60) * 100, grm = r.int(150, 220)
    return { topic: 'math.cap', stem: `Comparable homes sold at a monthly gross rent multiplier of ${grm}. The subject property rents for ${usd(rent)} per month. The indicated value of the subject property is:`,
      right: usd(rent * grm), wrong: [usd(rent * 12 * grm), usd(rent * grm / 12), usd(rent * 12 * 10)],
      explain: `Value = monthly rent × GRM = ${usd(rent)} × ${grm} = ${usd(rent * grm)}.`, tip: 'Match the rent period to the multiplier.' }
  },
  interest: (r) => {
    const loan = r.int(30, 90) * 10000, rate = r.pick([5, 5.5, 6, 6.5, 7])
    const m = loan * rate / 100 / 12
    return { topic: 'math.interest', stem: `A borrower obtains an interest-only loan of ${usd(loan)} at ${rate}% annual interest. The interest due in the first monthly payment is:`,
      right: usd(m), wrong: [usd(loan * rate / 100), usd(m * 12 / 360 * 30 * 1.1), usd(loan * rate / 1000)],
      explain: `${usd(loan)} × ${rate}% = ${usd(loan * rate / 100)} a year ÷ 12 = ${usd(m)} a month.`, tip: 'Yearly interest ÷ 12.' }
  },
  proration: (r) => {
    const tax = r.int(60, 180) * 100, month = r.pick([['August', 1, 31], ['September', 2, 30], ['October', 3, 31], ['March', 8, 31]] as const)
    const day = r.int(5, 25)
    // Seller paid the whole fiscal year (July 1 – June 30) and owes nothing after the closing day.
    const daysOwedBySeller = (month[1] as number) * 30 + day
    const credit = tax - tax / 360 * daysOwedBySeller
    return { topic: 'math.proration', stem: `A seller has paid the annual property taxes of ${usd(tax)} for the fiscal year beginning July 1. Escrow closes on ${month[0]} ${day}, and the seller is responsible for taxes through the day of closing. Using a 360-day year, the seller’s credit in escrow is:`,
      right: usd(credit), wrong: [usd(tax / 360 * daysOwedBySeller), usd(tax - tax / 365 * daysOwedBySeller * 1.02), usd(tax / 2)],
      explain: `Seller’s share: ${month[1]} months × 30 + ${day} days = ${daysOwedBySeller} days × ${usd(tax)} ÷ 360 = ${usd(tax / 360 * daysOwedBySeller)}. Credit back = ${usd(tax)} − that = ${usd(credit)}.`, tip: 'Count the seller’s days from July 1, 30-day months.' }
  },
  area: (r) => {
    const w = r.int(2, 6) * 66, d = r.int(3, 9) * 110, ppsf = r.pick([20, 25, 40, 50])
    return { topic: 'math.area', stem: `A rectangular lot measures ${w} feet by ${d} feet, and land in the area sells for $${ppsf} per square foot. The value of the lot, and whether it exceeds one acre, is:`,
      right: `${usd(w * d * ppsf)}; ${w * d > 43560 ? 'yes' : 'no'}`, wrong: [`${usd(w * d * ppsf)}; ${w * d > 43560 ? 'no' : 'yes'}`, `${usd((w + d) * 2 * ppsf)}; no`, `${usd(w * d * ppsf / 9)}; no`],
      explain: `${w} × ${d} = ${(w * d).toLocaleString('en-US')} sq ft × $${ppsf} = ${usd(w * d * ppsf)}. One acre = 43,560 sq ft, so it is ${w * d > 43560 ? 'more' : 'less'} than an acre.`, tip: '1 acre = 43,560 sq ft.' }
  },
  net: (r) => {
    const net = r.int(50, 120) * 10000, rate = r.pick([5, 6]), costs = r.int(5, 15) * 1000
    const price = (net + costs) / (1 - rate / 100)
    return { topic: 'math.net', stem: `A seller wants to net ${usd(net)} after paying closing costs of ${usd(costs)} and a commission of ${rate}% of the sales price. The property must sell for:`,
      right: usd(price), wrong: [usd((net + costs) * (1 + rate / 100)), usd(net / (1 - rate / 100)), usd(net + costs + net * rate / 100)],
      explain: `Price = (net + costs) ÷ (1 − rate) = ${usd(net + costs)} ÷ ${(1 - rate / 100).toFixed(2)} = ${usd(price)}. Adding ${rate}% on top undershoots.`, tip: 'Divide by (1 − rate); never add the rate on.' }
  },
  profit: (r) => {
    const cost = r.int(40, 90) * 10000, gain = r.pick([10, 12.5, 20, 25])
    const sale = cost * (1 + gain / 100)
    return { topic: 'math.net', stem: `An investor sold a property for ${usd(sale)}, realizing a profit of ${gain}% on the original purchase price. The investor’s original purchase price was:`,
      right: usd(cost), wrong: [usd(sale * (1 - gain / 100)), usd(sale - cost * gain / 1000), usd(sale / (1 - gain / 100))],
      explain: `Sale = cost × (1 + ${gain}%), so cost = ${usd(sale)} ÷ ${1 + gain / 100} = ${usd(cost)}. Taking ${gain}% off the sale price is the classic mistake.`, tip: 'Profit % is on cost, not on the sale.' }
  },
}
export const MATH_KINDS = Object.keys(GENS)
export const MATH_TOPICS = [...new Set(Object.values(GENS).map((g) => g(rng(1)).topic))]

/** One math question. The id encodes kind and seed, so it can be rebuilt any time. */
export function mathQuestion(kind: string, seed: number): Question {
  const r = rng(seed)
  const g = GENS[kind](r)
  const wrong = [...new Set(g.wrong.filter((w) => w !== g.right))].slice(0, 3)
  // When two classic mistakes give the same number, fill in with near misses.
  const base = Number(g.right.split(';')[0].replace(/[^\d.]/g, '')) || 0
  for (const f of [1.1, 0.9, 1.2, 0.8]) {
    if (wrong.length >= 3) break
    const w = usd(base * f) + (g.right.includes(';') ? g.right.slice(g.right.indexOf(';')) : '')
    if (w !== g.right && !wrong.includes(w)) wrong.push(w)
  }
  const answer = r.int(0, 3)
  const options = [...wrong]
  options.splice(answer, 0, g.right)
  // DRE style: each option completes the stem and ends with a period.
  for (let k = 0; k < options.length; k++) options[k] = options[k] + '.'
  return { id: `math-${kind}-${seed}`, topic: g.topic, cat: topic(g.topic)!.cat,
    stem: g.stem, options, answer, explain: g.explain, tip: g.tip, difficulty: 2, source: 'math', at: 0 }
}

/** Five warm-up questions: the weakest calculation types first, then a mix. */
export function mathSet(seed: number, weakTopics: string[] = [], n = 5): Question[] {
  const r = rng(seed)
  const kinds = [...MATH_KINDS].sort(() => r.next() - 0.5)
  const weakFirst = kinds.filter((k) => weakTopics.includes(GENS[k](rng(1)).topic))
  const order = [...new Set([...weakFirst, ...kinds])].slice(0, n)
  return order.map((k, i) => mathQuestion(k, seed * 31 + i + 1))
}

/** `n` questions of one calculation type (Progress → Practice now). */
export function mathFor(topicId: string, seed: number, n = 5): Question[] {
  const kinds = MATH_KINDS.filter((k) => GENS[k](rng(1)).topic === topicId)
  return kinds.length ? Array.from({ length: n }, (_, i) => mathQuestion(kinds[i % kinds.length], seed * 17 + i + 1)) : []
}
