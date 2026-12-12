// Offline strategy driver. Aggregate constant-rate taps between decisions,
// never across an event, expiring boost or purchase.
import { Game, fresh } from '../js/core/game.js'
import { D, B, eq, ups, related } from '../js/core/data.js'
import { price, raw, prestige, discount, upgradeCost } from '../js/core/economy.js'
import { priorities, planSkills, allocate } from './skill-plan.js'
import { summary } from '../js/core/skills.js'
import { writeFileSync, appendFileSync } from 'node:fs'
const profiles = [
  [1, 10, 2],
  [3, 10, 4],
  [5, 15, 6],
  [8, 20, 8],
]
const options = new Map()
function option(s, e, n, u) {
  const key = [e.id, n, u, discount(s), discount(s, true)].join(':')
  if (!options.has(key)) {
    const now = raw(e, n, u)
    const cost = price(e, n, 1, discount(s))
    options.set(key, [
      { cost, roi: +cost / +raw(e, n + 1, u).minus(now), item: e },
      ...(n && u < 10
        ? [
            {
              cost: upgradeCost(s, related[e.id]),
              roi: +upgradeCost(s, related[e.id]) / +raw(e, n, u + 1).minus(now),
              id: related[e.id].id,
            },
          ]
        : []),
    ])
  }
  return options.get(key)
}
function plan(g, cps) {
  const s = g.s,
    m = +g.r.mult
  let best = Infinity,
    pick
  for (const e of eq) {
    if (!g.open(e)) break
    for (const x of option(s, e, s.n[e.id], s.u[related[e.id].id])) {
      if (x.item && s.n[e.id] && x.roi / m >= 86400) continue
      if (x.roi < best) {
        pick = x
        best = x.roi
      }
    }
  }
  const l = s.u.glove
  if (l < 10) {
    const cost = upgradeCost(s, ups[0])
    if ((+cost * m) / (cps * (2 ** l * +g.r.t + 0.002 * +g.r.normal)) < best)
      return { cost, id: 'glove' }
  }
  return pick
}
function simulate(profile, seed, style = null, strategy = 'levels') {
  const route = planSkills(style ?? 'baseline'),
    milestones = {}
  const extended = style !== null
  const limit = extended ? 365 : 180
  const result = (reason) => ({
    profile,
    seed,
    style,
    strategy,
    reason,
    milestones,
    days: s.win ? s.win.elapsed / 86400000 : null,
    rounds: s.history.length,
    level: s.level,
  })
  function account() {
    if (
      s.cash.lt(0) ||
      !s.cash.plus(s.round.spent).eq(s.round.income.plus(s.inheritance)) ||
      !s.life.income.eq(s.life.production.plus(s.life.taps).plus(s.life.prizes))
    )
      throw Error('accounting')
  }
  const [visits, minutes, cps] = profiles[profile]
  let state = seed
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const s = fresh(1),
    g = new Game(s, random)
  const visit = 86400000 / visits
  for (let session = 0; session < visits * limit; session++) {
    let left = minutes * 60000
    while (left > 0) {
      if (s.gold.visible) g.collect()
      if (s.bat.visible) g.bat()
      if (s.u.batel === 10) {
        const p = prestige(s)
        if (
          p.ready &&
          (strategy === 'points' || p.gain === p.cap || (!s.win && s.level + p.gain >= B.win))
        ) {
          account()
          g.rebirth()
          allocate(g, route)
          const m = summary(s.build)
          const record = { rounds: s.history.length, days: (s.wall - s.start) / 86400000 }
          for (const [name, ok] of Object.entries({
            first: true,
            ultimate: m.ultimate > 0,
            win: !!s.win,
            one: m.complete >= 1,
            three: m.complete >= 3,
            all: m.complete === 6,
            hundred: s.history.length === 100,
          })) {
            if (ok) milestones[name] ??= record
          }
          if (!extended && s.win) return result('win')
          if (s.history.length === 100) return result('100 rebirths')
          continue
        }
      }
      const next = plan(g, cps)
      if (next && s.cash.gte(next.cost)) {
        if (!(next.item ? g.buy(next.item, '1') : g.upgrade(next.id)) || s.cash.lt(0))
          throw Error('transaction')
        continue
      }
      const r = g.r
      const seconds = next ? Math.ceil((+next.cost - +s.cash) / (+r.auto + cps * +r.tap)) : 30
      const dt = Math.min(
        left,
        s.gold.left,
        s.badges['093'] && !s.build.bat ? Infinity : s.bat.left,
        ...Object.values(s.buffs),
        Math.max(1, Math.min(30, seconds)) * 1000,
      )
      if (extended) {
        // Real accepted taps exercise combos, critical hits and the 100th-tap burst.
        let remaining = dt
        const period = 1000 / cps
        while (remaining > 0) {
          const position = minutes * 60000 - left + dt - remaining
          const tapIndex = Math.ceil(((position - 0.5) * cps) / 1000)
          const gap = Math.round(tapIndex * period) - position
          if (gap === 0) g.tap()
          const step = Math.min(remaining, gap || Math.round((tapIndex + 1) * period) - position)
          g.advance(step)
          remaining -= step
        }
      } else {
        g.input()
        const taps = (cps * dt) / 1000
        g.inc('clicks', taps)
        g.earn('taps', r.tap.times(taps))
        g.advance(dt)
      }
      left -= dt
      g.sounds.length = 0
    }
    const until = s.wall + visit - minutes * 60000
    g.resume(until)
    if (s.wall !== until) throw Error('time')
    account()
  }
  return result('time limit')
}
if (process.argv[2] === '--skills') {
  const n = Number(process.argv[3] ?? 100)
  if (!Number.isInteger(n) || n < 1 || n > 100) throw Error('seed count 1..100')
  const path = 'docs/skills-simulation-' + Date.now() + '.jsonl'
  for (let i = 0; i < n; i++)
    for (let p = 0; p < 4; p++) {
      const seed = Math.imul(i * 4 + p + 1, 2654435761) >>> 0
      for (const style of Object.keys(priorities))
        for (const strategy of ['levels', 'points']) {
          const row = simulate(p, seed, style, strategy)
          appendFileSync(path, JSON.stringify(row) + '\n')
        }
      console.log(path, i + 1, p)
    }
} else {
  const results = []
  const N = Number(process.argv[2] || 100)
  for (let i = 0; i < N; i++) {
    for (let p = 0; p < 4; p++)
      results.push(simulate(p, Math.imul(i * 4 + p + 1, 2654435761) >>> 0))
    if (i % 5 === 0) console.log(i + 1, results.slice(-4))
  }
  for (let p = 0; p < 4; p++) {
    const rows = results.filter((r) => r.profile === p && r.days !== null)
    function median(k) {
      const list = rows.map((r) => r[k]).sort((a, b) => a - b)
      return (list[Math.floor(list.length / 2)] + list[Math.ceil(list.length / 2) - 1]) / 2
    }
    console.log(p, rows.length, median('days'), median('rounds'))
  }
  if (N === 100)
    writeFileSync('docs/simulation.json', JSON.stringify({ profiles, results }, null, 2) + '\n')
}
