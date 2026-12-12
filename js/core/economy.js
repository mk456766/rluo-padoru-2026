import { D, eq, ups, B, related, rewards } from './data.js'
const factors = Object.fromEntries(rewards.map((r) => [r.id, r.factor]))
const sums = new Map()
// Use an exact rational recurrence. Each item rounds independently.
export function total(item, n) {
  let c = sums.get(item)
  if (!c) {
    const places = item.rate.split('.')[1].length
    c = {
      a: BigInt(item.price),
      b: 1n,
      m: BigInt(item.rate.replace('.', '')),
      d: 10n ** BigInt(places),
      sum: [new D(0)],
    }
    sums.set(item, c)
  }
  while (c.sum.length <= n) {
    const unit = (c.a + c.b - 1n) / c.b
    c.sum.push(c.sum.at(-1).plus(unit.toString()))
    c.a *= c.m
    c.b *= c.d
  }
  return c.sum[n]
}
export function price(item, n, count = 1) {
  return total(item, n + count).minus(total(item, n))
}
export function quote(s, item, batch = s.settings.batch) {
  const n = s.n[item.id],
    max = batch === 'max'
  let hi = max ? 1 : Number(batch),
    lo = 0
  if (max) while (price(item, n, hi).lte(s.cash)) hi *= 2
  const full = price(item, n, hi)
  while (lo < hi) {
    const mid = Math.ceil((hi + lo) / 2)
    if (price(item, n, mid).lte(s.cash)) lo = mid
    else hi = mid - 1
  }
  const cost = price(item, n, lo)
  return { qty: lo, cost, display: max ? cost : full, partial: !max && lo > 0 && lo < Number(batch) }
}
export const milestone = (n) => B.milestones.findLast((x) => n >= x[0])[1]
export function raw(item, n, u) {
  return new D(item.base).times(n).times(milestone(n)).times(related[item.id].effects[u])
}
export function prestige(s) {
  const available = s.bank.plus(s.round.income)
  const L = new D(s.level),
    base = new D(B.prestigeBase)
  const need = (k) => base.times(L.times(2).plus(k)).times(k)
  let gain = 0
  while (gain < B.cap && available.gte(need(gain + 1))) gain++
  const count = Object.values(s.u).reduce((a, b) => a + b, 0)
  return {
    gain,
    count,
    ready: count === ups.length * 10 && gain > 0,
    rest: available.minus(need(gain)),
    missing: D.max(0, need(1).minus(available)),
  }
}
export function rates(s) {
  const t = new D(B.levelBonus).times(s.level).plus(1)
  const a = new D(B.badgeBonus).times(Object.keys(s.badges).length).plus(1)
  const mult = t.times(a),
    boosts = s.buffs
  let normal = new D(0),
    auto = new D(0)
  const parts = {}
  for (const e of eq) {
    const n = s.n[e.id],
      v = n ? raw(e, n, s.u[related[e.id].id]).times(mult) : new D(0)
    normal = normal.plus(v)
    parts[e.id] = v
      .times(boosts.all ? factors.all : 1)
      .times(boosts.cat && s.target === e.id ? factors.cat : 1)
    auto = auto.plus(parts[e.id])
  }
  const g = s.u.glove
  const tap = t
    .times(ups[0].effects[g])
    .plus(auto.times(B.clickRatio).times(g))
    .times(boosts.burst ? factors.burst : 1)
  return { auto, normal, tap, parts, mult, t, a }
}
