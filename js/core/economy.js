import { D, eq, ups, B, related, rewards } from './data.js'
import { summary, matching, nightClock } from './skills.js'
export function discount(s, upgrade = false) {
  return (
    (100 - 10 * (upgrade ? s.build.practice : s.build.bulk)) * (s.mutation === 'sale' ? 85 : 100)
  )
}
export const upgradeCost = (s, u) =>
  new D(u.prices[s.u[u.id]]).times(discount(s, true)).div(10000).ceil()
const factors = Object.fromEntries(rewards.map((r) => [r.id, r.factor]))
const sums = new Map()
// Use an exact rational recurrence. Each item rounds independently.
export function total(item, n, rate = 10000) {
  const key = item.id + ':' + rate
  let c = sums.get(key)
  if (!c) {
    const places = item.rate.split('.')[1].length
    c = {
      a: BigInt(item.price),
      b: 1n,
      m: BigInt(item.rate.replace('.', '')),
      d: 10n ** BigInt(places),
      sum: [new D(0)],
    }
    sums.set(key, c)
  }
  while (c.sum.length <= n) {
    const unit = (c.a + c.b - 1n) / c.b
    c.sum.push(c.sum.at(-1).plus(((unit * BigInt(rate) + 9999n) / 10000n).toString()))
    c.a *= c.m
    c.b *= c.d
  }
  return c.sum[n]
}
export function price(item, n, count = 1, rate = 10000) {
  return total(item, n + count, rate).minus(total(item, n, rate))
}
export function quote(s, item, batch = s.settings.batch) {
  const n = s.n[item.id],
    max = batch === 'max'
  const costOf = (k) => price(item, n, k, discount(s))
  let hi = max ? 1 : Number(batch),
    lo = 0
  if (max) while (costOf(hi).lte(s.cash)) hi *= 2
  const full = costOf(hi)
  while (lo < hi) {
    const mid = Math.ceil((hi + lo) / 2)
    if (costOf(mid).lte(s.cash)) lo = mid
    else hi = mid - 1
  }
  const cost = costOf(lo)
  return {
    qty: lo,
    cost,
    display: max ? cost : full,
    partial: !max && lo > 0 && lo < Number(batch),
  }
}
export const milestone = (n) => B.milestones.findLast((x) => n >= x[0])[1]
export function raw(item, n, u) {
  return new D(item.base).times(n).times(milestone(n)).times(related[item.id].effects[u])
}
export function prestige(s) {
  const available = s.bank.plus(s.round.income)
  const L = new D(s.level),
    base = new D(B.prestigeBase).times(s.build.cycle ? '0.8' : 1),
    cap = B.cap + (s.win ? summary(s.build).bonus : 0)
  const need = (k) => base.times(L.times(2).plus(k)).times(k)
  let gain = 0
  while (gain < cap && available.gte(need(gain + 1))) gain++
  const count = Object.values(s.u).reduce((a, b) => a + b, 0)
  return {
    gain,
    cap,
    count,
    ready: s.phase === 'play' && count === ups.length * 10 && gain > 0,
    rest: available.minus(need(gain)),
    missing: D.max(0, need(1).minus(available)),
  }
}
export const upgradeFactor = (s, e, l) =>
  new D(related[e.id].effects[l])
    .minus(1)
    .times(100 + 15 * s.build.precision)
    .div(100)
    .plus(1)
export const milestoneFactor = (s, n) =>
  new D(milestone(n)).times(n >= 10 && s.build.scale ? '1.25' : 1)
export const gloveRatio = (s) => new D(B.clickRatio).plus(new D(s.build.glove).div(1000))
export function prestigeFactor(s, l = s.level, r = s.history.length) {
  return new D(B.levelBonus)
    .plus(new D(s.build.memory).div(100))
    .times(l)
    .plus(1)
    .times(100 + 2 * r * s.build.encore)
    .div(100)
}
export function rates(s) {
  const b = s.build,
    t = prestigeFactor(s)
  const a = new D(B.badgeBonus).times(Object.keys(s.badges).length).plus(1)
  const counts = Object.values(s.n),
    all = counts.every(Boolean),
    boosts = s.buffs
  const perfect =
    all && b.perfect && counts.filter((n) => matching(s, n) || n % 10 === 0).length >= 5
  const mult = t
    .times(a)
    .times(10 + b.industry)
    .div(10)
    .times(all && b.allWork ? '1.25' : 1)
    .times(
      2000 +
        b.overtime *
          Math.min(
            2000,
            counts.reduce((x, y) => x + y, 0),
          ),
    )
    .div(2000)
    .times(perfect ? '1.5' : 1)
    .times(s.mutation === 'work' ? '1.5' : 1)
    .times(nightClock(s.wall).night ? 4 + b.night : 4)
    .div(4)
  let normal = new D(0),
    auto = new D(0)
  const parts = {}
  const temporary = (boosts.rested ? 2 : 1) * (boosts.start ? 3 : 1)
  for (const e of eq) {
    const n = s.n[e.id]
    if (!n) {
      parts[e.id] = new D(0)
      continue
    }
    const v = new D(e.base)
      .times(n)
      .times(upgradeFactor(s, e, s.u[related[e.id].id]))
      .times(milestoneFactor(s, n))
      .times(mult)
      .times(matching(s, n) ? 10 + 3 * b.digits : 10)
      .div(10)
      .times(n % 10 === 0 ? 10 + 1.5 * b.tidy : 10)
      .div(10)
    normal = normal.plus(v)
    parts[e.id] = v
      .times(temporary)
      .times(boosts.all ? factors.all : 1)
      .times(boosts.cat && s.target === e.id ? factors.cat : 1)
    auto = auto.plus(parts[e.id])
  }
  const g = s.u.glove
  const tap = t
    .times(ups[0].effects[g])
    .plus(auto.times(gloveRatio(s)).times(g))
    .times(boosts.burst ? factors.burst : 1)
    .times(temporary)
    .times(s.mutation === 'hyper' ? 3 : 1)
    .times(4 + b.hand)
    .div(4)
  return { auto, normal, tap, parts, mult, t, a }
}
export function clickValue(s, r, combo = s.combo) {
  return r.tap
    .times(100 + combo * s.build.speed)
    .div(100)
    .times(combo === 50 && s.build.rhythm ? '1.5' : 1)
}
