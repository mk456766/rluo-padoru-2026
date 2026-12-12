import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Game, fresh } from '../js/core/game.js'
import { D, eq, ups, goals, B, rewards } from '../js/core/data.js'
import { total, price, quote, milestone, prestige } from '../js/core/economy.js'
import { encode, decode, restore } from '../js/storage/save.js'
import { format } from '../js/utils/format.js'
const make = () => new Game(fresh(100000), () => 0)
const gold = (g) => {
  g.s.gold = { visible: true, left: 15000, x: 0, y: 0 }
}
const max = (g) => {
  for (const u of ups) g.s.u[u.id] = 10
  for (const e of eq) g.s.n[e.id] = 1
  g.invalidate()
}
test('all prices and equipment mappings agree with the 110 approved values', () => {
  const rows = readFileSync('docs/balance.md', 'utf8')
    .split('## 逐級購買價格')[1]
    .split('##')[0]
    .split('\n')
    .filter((l) => l.startsWith('|'))
    .slice(2)
  assert.equal(rows.length, 11)
  for (const [i, u] of ups.entries()) {
    const g = make()
    const [name, ...prices] = rows[i]
      .split('|')
      .slice(1, -1)
      .map((x) => x.trim().replaceAll(',', ''))
    assert.equal(name, u.name)
    assert.deepEqual(u.prices, prices)
    g.s.cash = new D('1e30')
    if (i) {
      assert.equal(g.upgrade(u.id), false)
      g.s.n[u.equipment] = 1
    }
    for (let l = 1; l <= 10; l++) {
      const before = g.s.cash
      assert.ok(g.upgrade(u.id))
      assert.ok(before.minus(g.s.cash).eq(prices[l - 1]))
      assert.equal(u.effects[l], i ? 1.5 + l / 2 : 2 ** l)
    }
    assert.equal(g.upgrade(u.id), false)
  }
})
test('progressive unlock and partial batches across milestones', () => {
  const g = make()
  g.s.cash = new D(5000)
  assert.equal(g.buy(eq[1]), false)
  for (const k of ['1', '5', '10', '100', 'max']) {
    const q = quote(g.s, eq[0], k)
    assert.equal(q.qty, Math.min(30, k === 'max' ? Infinity : +k))
    assert.ok(q.cost.eq(total(eq[0], q.qty)))
  }
  assert.equal(quote(g.s, eq[0], '100').display.toString(), '78287548')
  assert.equal(g.buy(eq[0], '100'), 30)
  assert.ok(g.s.cash.eq(637))
  assert.ok(price(eq[0], 30).eq(663))
  assert.equal(g.buy(eq[0]), false)
  assert.ok(g.s.badges['036'] && g.s.badges['037'] && !g.s.badges['038'])
  for (const [i, [threshold, factor]] of B.milestones.entries()) {
    assert.equal(milestone(threshold), factor)
    if (i) assert.equal(milestone(threshold - 1), B.milestones[i - 1][1])
  }
  for (const e of eq) {
    const t = make()
    t.s.cash = total(e, 301)
    assert.equal(quote(t.s, e, 'max').qty, 301)
    t.s.cash = t.s.cash.minus(1)
    assert.equal(quote(t.s, e, 'max').qty, 300)
  }
})
test('minimum spacing starts on accepted taps only, including at time zero', () => {
  const g = make()
  assert.ok(g.tap())
  assert.equal(g.tap(), false)
  g.advance(49)
  assert.equal(g.tap(), false)
  g.advance(1)
  assert.ok(g.tap())
  assert.equal(g.s.life.clicks, 2)
  assert.ok(g.s.cash.eq(2))
})
test('continuous 100 Hz input awards one tap every 50 ms without pauses', () => {
  const g = make()
  const accepted = []
  for (let t = 0; t < 10000; t += 10) {
    if (g.tap()) accepted.push(t)
    g.advance(10)
  }
  assert.deepEqual(
    accepted,
    Array.from({ length: 200 }, (_, i) => i * 50),
  )
  assert.equal(g.s.life.maxCps, 20)
  assert.equal(g.s.round.clicks, 200)
  assert.ok(g.s.cash.eq(200))
  assert.ok(g.s.badges['097'])
})
test('097 requires ten consecutive seconds of eight accepted taps', () => {
  const g = make()
  for (let second = 0; second < 15; second++) {
    const taps = second === 4 ? 7 : 8
    for (let i = 0; i < taps; i++) {
      assert.ok(g.tap())
      assert.equal(g.tap(), false)
      g.advance(125)
    }
    if (taps === 7) g.advance(125)
    assert.equal(Boolean(g.s.badges['097']), second === 14)
  }
})
test('10-second streak at 100 ms per tap', () => {
  const h = make()
  for (let i = 0; i < 100; i++) {
    h.tap()
    h.advance(100)
  }
  assert.ok(h.s.badges['097'])
  h.advance(80000)
  assert.equal(h.s.life.active, 69900)
})
test('all ordinary badges at and below each gate', () => {
  assert.equal(goals.length, 110)
  for (const a of goals.slice(0, 92)) {
    for (const d of [-1, 0]) {
      const g = make(),
        s = g.s,
        v = new D(a.goal).plus(d)
      switch (a.kind) {
        case 'equipment':
          s.n[a.target] = +v
          break
        case 'upgrade':
          s.u[a.target] = +v
          break
        case 'level':
          s.level = +v
          break
        case 'rate': {
          // Isolate the gate from production changes due to newly earned badges.
          const r = { normal: v }
          Object.defineProperty(g, 'r', { get: () => r })
          break
        }
        default:
          s.life[a.kind] = a.kind === 'income' ? v : +v
      }
      g.evaluate()
      assert.equal(!!s.badges[a.id], d === 0, a.id)
    }
  }
})
test('exact configurations, all collectibles and persistent bonuses', () => {
  const g = make()
  for (const e of eq) g.s.n[e.id] = 1
  g.s.n.newt = 100
  g.s.n.doll = 2
  g.evaluate()
  assert.ok(!g.s.badges['095'])
  g.s.n.doll = 1
  g.evaluate()
  assert.ok(g.s.badges['095'])
  g.s.n.coal = 220
  g.s.cash = new D('1e25')
  g.buy(eq[4], '5')
  assert.ok(!g.s.badges['096'])
  g.s.n.coal = 222
  g.s.n.santa = 25
  g.evaluate()
  assert.ok(g.s.badges['096'] && g.s.badges['098'])
  g.s.bat.visible = true
  assert.ok(g.bat())
  assert.equal(g.bat(), false)
  g.evaluate(goals.map((x) => x.id))
  assert.ok(g.s.completed)
  assert.ok(g.r.a.eq(2.1))
  const t = g.s.completed
  max(g)
  g.s.round.income = new D('1e24')
  g.rebirth()
  assert.equal(t, g.s.completed)
  assert.ok(g.r.a.eq(2.1))
})
test('gold exceptions, normal rates, reward types and expiration', () => {
  const g = make()
  gold(g)
  g.advance(1000)
  assert.equal(g.collect().id, 'burst')
  assert.ok(g.s.badges['094'])
  assert.ok(g.tap().eq(77))
  for (let i = 0; i < 130; i++) {
    g.advance(100)
    g.tap()
  }
  assert.ok(g.s.badges['099'])
  for (const e of rewards) {
    const h = make()
    h.s.n.doll = 1
    h.evaluate()
    gold(h)
    h.advance(1001)
    const normal = h.r.normal,
      before = h.s.cash
    assert.equal(h.collect(e.id).id, e.id)
    assert.ok(!h.s.badges['094'])
    if (e.duration) {
      if (e.id !== 'burst') assert.ok(h.r.auto.eq(h.r.normal.times(e.factor)))
      h.advance(e.duration * 1000)
      assert.ok(!h.s.buffs[e.id])
    } else assert.ok(h.s.cash.minus(before).eq(normal.times(e.factor)))
    assert.equal(h.collect(), undefined)
  }
})
test('offline interval paid once, real-time buff split and foreground timers', () => {
  const g = make()
  g.s.n.doll = 1
  g.evaluate(goals.map((x) => x.id))
  g.s.buffs.all = 60000
  g.invalidate()
  gold(g)
  const now = g.s.wall + 30 * 3600000
  const { gain } = g.resume(now)
  assert.ok(gain.eq((86400 + 360) * 2.1))
  assert.equal(g.s.gold.left, 15000)
  assert.ok(g.resume(now).gain.isZero())
  assert.ok(g.resume(now - 1).gain.isZero())
  const t = make()
  t.resume(t.s.wall + 86400000)
  assert.ok(t.s.badges['100'])
})
test('prestige thresholds, carry and first clear', () => {
  const g = make(),
    s = g.s
  s.round.income = new D(B.prestigeBase).minus(1)
  max(g)
  assert.equal(g.rebirth(), false)
  s.round.income = new D('6.25e20')
  s.u.fur = 9
  assert.equal(g.rebirth(), false)
  for (let i = 1; i <= 7; i++) {
    max(g)
    const a = s.bank.plus(s.round.income),
      l = s.level
    assert.equal(prestige(s).gain, i === 7 ? 2 : 8)
    assert.ok(g.rebirth())
    assert.equal(s.history.length, i)
    assert.ok(g.commitBuild())
    assert.ok(s.bank.plus(new D(B.prestigeBase).times(s.level ** 2 - l * l)).eq(a))
    assert.equal(s.n.doll, 0)
    assert.equal(s.u.fur, 0)
  }
  assert.equal(s.win.count, 7)
  assert.ok(s.bank.eq(0))
  max(g)
  s.round.income = new D('1e24')
  g.rebirth()
  assert.equal(s.win.count, 7)
})
test('four formats and no fractional loss after spending and restore', () => {
  const g = make()
  g.s.cash = new D('625000000000000000000.25')
  g.buy(eq[0])
  const json = JSON.stringify(g.s)
  assert.ok(restore(json).cash.eq('624999999999999999990.25'))
  assert.equal(format(999999999, 'aa'), '999.99 M')
  assert.equal(format('6.25e20', 'aa'), '625 AB')
  assert.equal(format('1e90', 'aa'), '1 AZ')
  assert.equal(format('1e93', 'aa'), '1 BA')
  assert.equal(format('1e2043', 'aa'), '1 AAA')
  assert.equal(format('6.25e20'), '6.25 垓')
  assert.equal(format('1e40'), '1e40')
  assert.equal(format('12345.789', 'full'), '12,345.78')
})
test('authenticated save transport, invalid and newer versions', async () => {
  const g = make()
  g.advance(1234)
  const json = JSON.stringify(g.s),
    code = await encode(json)
  assert.notEqual(code, await encode(json))
  assert.equal(JSON.stringify(await decode(code)), json)
  await assert.rejects(decode(code.slice(0, 40) + 'aaaa' + code.slice(44)))
  assert.throws(() => restore('{"version":3}'), /新版/)
  assert.throws(() => restore('{"version":1}'))
})
test('income achievements can unlock subsequent production gates immediately', () => {
  const g = make()
  g.s.n.doll = 24
  g.s.u.fur = 1
  g.s.level = 6
  g.evaluate()
  assert.ok(g.r.normal.lt(100))
  g.s.life.clicks = 150000
  g.evaluate()
  assert.ok(g.r.normal.gte(100) && g.s.badges['027'])
})
test('held event time, a missed event, rebirth timer rules and bonus carry', () => {
  const g = make()
  gold(g)
  g.s.bat = { visible: true, x: 0.2, y: 0.3, left: 7300 }
  g.advance(5000)
  g.advance(600000, true)
  assert.equal(g.s.gold.left, 10000)
  assert.equal(g.s.bat.left, 2300)
  max(g)
  g.s.round.income = new D('1e24')
  assert.ok(g.rebirth())
  assert.ok(!g.s.gold.visible)
  assert.equal(g.s.bat.left, 2300)
  assert.equal(g.s.life.missed, 0)
  assert.ok(g.commitBuild())
  assert.ok(!g.s.bat.visible)
  gold(g)
  g.advance(15000)
  assert.equal(g.s.life.missed, 1)
})
test('clicks combine rebirth and production exactly once', () => {
  const g = make()
  g.s.n.doll = 100
  g.s.u.fur = 10
  g.s.u.glove = 10
  g.s.level = 10
  assert.ok(g.r.auto.eq(11700))
  assert.ok(g.r.tap.eq(1770))
})

import {
  nodes,
  spent,
  summary,
  validBuild,
  emptyBuild,
  skillState,
  hour,
  nightClock,
} from '../js/core/skills.js'
import { upgradeCost, discount, rates } from '../js/core/economy.js'
const experienced = (count = 72) => {
  const g = make()
  g.s.history = Array.from({ length: count }, (_, i) => ({
    at: 1,
    duration: 1,
    active: 1,
    income: '0',
    clicks: 0,
    before: i,
    gain: 1,
    after: i + 1,
  }))
  return g
}
const reload = (g) => new Game(restore(JSON.stringify(g.s)), () => 0)
test('v1 migration derives budget once, retains classic date and active buffs', () => {
  const g = experienced(80),
    s = g.s
  for (const key of Object.keys(skillState())) delete s[key]
  s.version = 1
  s.completed = 54321
  s.buffs.burst = 1234
  for (const goal of goals.slice(0, 100)) s.badges[goal.id] = 1
  const h = reload(g)
  assert.equal(h.s.legacyCompleted, 54321)
  assert.equal(h.s.completed, null)
  assert.equal(h.s.segments.burst[0].span, 1234)
  assert.ok(h.invest('hand'))
  const j = reload(h)
  assert.equal(j.s.history.length - spent(j.s.build), 79)
  assert.ok(j.s.badges['101'])
  assert.equal(j.s.completed, null)
  j.s.build.chorus = 1
  assert.throws(() => reload(j))
})
test('36 nodes: thresholds, both routes, maximum cap, mastery, overspending', () => {
  const g = experienced(),
    s = g.s
  assert.equal(g.invest('chorus'), false)
  for (const n of nodes) assert.ok(g.invest(n.id))
  assert.equal(spent(s.build), 48)
  assert.equal(summary(s.build).bonus, 48)
  assert.ok(s.badges['109'] && !s.badges['110'])
  assert.equal(prestige(s).cap, 8)
  for (const n of nodes) while (s.build[n.id] < n.max) assert.ok(g.invest(n.id))
  assert.ok(s.mastery && s.badges['110'])
  assert.equal(spent(s.build), 72)
  assert.equal(g.invest('hand'), false)
  assert.ok(!validBuild(s.build, 71))
  s.level = 48
  max(g)
  s.round.income = new D('1e26')
  assert.ok(g.rebirth())
  assert.equal(s.level, 56)
  assert.equal(s.history.at(-1).cap, 8)
  assert.equal(prestige(s).cap, 56)
  assert.ok(g.configure({ ...emptyBuild(), hand: 1 }))
  assert.equal(g.invest('chorus'), false)
  assert.ok(g.commitBuild())
  assert.equal(prestige(s).cap, 9)
  assert.ok(reload(g).s.mastery)
})
test('draft and reveal suspend clocks, reset transfers and opening rewards apply once', () => {
  const g = experienced(12)
  g.invest('hand')
  max(g)
  g.s.round.income = new D('1e22')
  g.rebirth()
  const old = g.s.wall
  assert.ok(g.configure())
  for (const id of ['digits', 'tidy', 'perfect', 'mutation', 'memory', 'legacy', 'start'])
    assert.ok(g.invest(id))
  const h = reload(g)
  h.resume(old + hour)
  assert.equal(h.tap(), false)
  assert.equal(h.s.phase, 'draft')
  assert.equal(h.s.cash.toString(), '0')
  assert.ok(!h.s.badges['108'])
  h.commitBuild()
  assert.ok(h.s.badges['108'])
  assert.equal(h.s.phase, 'reveal')
  const j = reload(h)
  j.resume(old + hour * 2)
  assert.equal(j.s.mutation, 'work')
  assert.equal(j.commitBuild(), false)
  assert.equal(j.s.buffs.start, undefined)
  j.beginRound()
  assert.ok(j.s.cash.eq(64000) && j.s.round.income.isZero())
  assert.equal(j.s.buffs.start, 1800000)
  assert.equal(reload(j).beginRound(), false)
  assert.equal(j.s.since, old + hour * 2)
})
test('real cap consumption, surplus and cycle discount', () => {
  const g = experienced(),
    s = g.s
  s.win = { at: 1 }
  s.level = 50
  max(g)
  s.round.income = new D('2.5e20')
  assert.equal(prestige(s).gain, 8)
  for (const n of nodes.slice(0, 6)) g.invest(n.id)
  assert.equal(prestige(s).cap, 16)
  assert.equal(prestige(s).gain, 9)
  assert.ok(prestige(s).rest.eq('4.75e18'))
  for (const id of ['memory', 'practice', 'cycle']) g.invest(id)
  const p = prestige(s)
  assert.ok(p.rest.plus(new D('2e17').times(p.gain * (100 + p.gain))).eq(s.round.income))
  assert.equal(p.gain, 11)
})
test('same-tap multipliers, cooldown, idle reset and saved hundredth tap', () => {
  const g = experienced()
  for (const n of nodes.slice(0, 6)) for (let i = 0; i < n.max; i++) g.invest(n.id)
  for (let i = 0; i < 99; i++) {
    g.tap()
    g.advance(50)
  }
  const h = reload(g)
  gold(h)
  h.collect()
  assert.ok(h.tap().eq(202125))
  assert.equal(h.s.life.clicks, 100)
  assert.equal(h.s.records.crits, 100)
  assert.equal(h.s.records.bursts, 1)
  assert.equal(h.tap(), false)
  h.advance(2000)
  assert.equal(h.s.combo, 0)
})
test('stacked discounts use per-unit rounding and preserve max quote', () => {
  const g = make(),
    s = g.s
  s.mutation = 'sale'
  s.build.bulk = s.build.practice = 2
  assert.equal(discount(s), 6800)
  assert.ok(upgradeCost(s, ups[0]).eq(204))
  s.cash = new D(26)
  assert.equal(g.buy(eq[0], 'max'), 3)
  assert.ok(s.cash.isZero())
})
test('production bonuses, repeated digits and chaos combine', () => {
  const g = make(),
    s = g.s
  s.n.doll = 55
  s.build.digits = 3
  assert.ok(rates(s).auto.eq(55 * 1.9 * 6))
  s.n.doll = 56
  assert.ok(rates(s).auto.eq(56 * 6))
  max(g)
  s.n.doll = 100
  s.mutation = 'chaos'
  Object.assign(s.build, { perfect: 1, tidy: 2, scale: 1, precision: 2, allWork: 1, industry: 3 })
  assert.ok(
    rates(s).parts.doll.eq(
      new D(100).times(15).times('8.15').times('1.25').times('1.3').times('3.705'),
    ),
  )
})
test('bat only extends each queued reward once, golden timer independent of stay', () => {
  const g = experienced(),
    s = g.s
  for (const id of ['digits', 'night', 'bat', 'lucky', 'stay']) g.invest(id)
  s.gold = { visible: true, left: 28000, span: 30000, x: 0, y: 0 }
  g.collect()
  assert.ok(!s.badges['094'])
  s.bat.visible = true
  g.bat()
  g.advance(10000)
  gold(g)
  g.collect()
  const h = reload(g)
  h.s.bat.visible = true
  h.bat()
  assert.equal(h.s.buffs.burst, 80000)
  h.s.bat.visible = true
  h.bat()
  assert.equal(h.s.buffs.burst, 80000)
  h.advance(80000)
  assert.equal(h.s.buffs.burst, undefined)
})
test('offline awards: cap, night and shift boundaries, doubled cans and gift', () => {
  const g = make(),
    s = g.s
  g.evaluate(goals.map((x) => x.id))
  Object.assign(s.build, {
    sleep: 3,
    holiday: 2,
    shift: 2,
    gift: 1,
    rested: 1,
    guard: 1,
    lucky: 3,
    double: 1,
    windfall: 1,
    night: 2,
  })
  s.n.doll = 1
  s.wall = Date.UTC(2026, 11, 12, 12)
  g.invalidate()
  assert.equal(nightClock(s.wall).left, 2 * hour)
  const a = g.resume(s.wall + 12 * hour)
  assert.ok(a.base.eq(16 * 3600 * 2.1))
  assert.ok(a.sleep.eq(a.base.times('.3')))
  assert.ok(a.shift.eq(new D('2.1').times('1.3').times(3600).times(4)))
  const found = a.cans.reduce((a, b) => a + b)
  assert.ok(found >= 34 && found <= 68)
  assert.ok(
    a.food.eq(
      new D(a.cans.reduce((sum, n, i) => sum + n * [5, 10, 20, 60][i], 0)).times(90).times(2.1),
    ),
  )
  assert.ok(a.gift.eq(3600 * 2.1))
  assert.ok(a.gain.eq(s.life.away) && s.cash.eq(s.life.income))
  assert.ok(g.resume(s.wall).gain.isZero())
  assert.equal(s.buffs.rested, 600000)
  const later = g.resume(s.wall + 100 * hour)
  assert.ok(later.cans.reduce((a, b) => a + b) >= 205 && later.cans.reduce((a, b) => a + b) <= 410)
  assert.ok(later.gift.gt(0))
})

test('preview and confirmation keep the same canned rewards within an interval', () => {
  const g = experienced()
  for (const id of ['sleep', 'holiday', 'gift', 'guard', 'lucky', 'stay', 'windfall', 'double'])
    assert.ok(g.invest(id))
  g.s.n.doll = 1
  const dt = 8 * hour
  const a = reload(g).resume(g.s.wall + dt)
  const b = reload(g).resume(g.s.wall + dt + 500)
  assert.deepEqual(a.cans, b.cans)
  assert.ok(a.food.eq(b.food))
})

import { priorities, planSkills, allocate } from '../tools/skill-plan.js'
test('all eight simulation routes reserve multi-point costs and reach the planned budget', () => {
  for (const style of Object.keys(priorities)) {
    const g = make()
    for (let i = 1; i <= 72; i++) {
      g.s.history.push({})
      g.s.phase = 'draft'
      g.s.draft = { ...g.s.build }
      allocate(g, planSkills(style))
      assert.ok(validBuild(g.s.build, i))
    }
    assert.equal(spent(g.s.build), style === 'baseline' ? 0 : 72)
  }
})

test('full tree, all six mutations and 56-level cap use the confirmed build', () => {
  const names = ['work', 'hyper', 'gold', 'swarm', 'sale', 'chaos']
  for (const [i, mutation] of names.entries()) {
    const g = experienced()
    const s = g.s
    s.level = 100
    s.win = { at: 1, elapsed: 0, active: 0, count: 7, income: '0' }
    for (const n of nodes) assert.ok(g.invest(n.id))
    s.round.income = new D('3584000000000000000000')
    max(g)
    const p = prestige(s)
    assert.equal(p.gain, 56)
    assert.ok(p.rest.eq('716800000000000000000'))
    assert.ok(g.rebirth())
    g.rng = () => (i + 0.5) / 6
    assert.ok(g.commitBuild())
    assert.equal(s.mutation, mutation)
    assert.equal(s.records.mutations[mutation], 1)
    const h = reload(g)
    h.beginRound()
    assert.equal(h.s.mutation, mutation)
    assert.equal(h.s.history.at(-1).points, 1)
    assert.equal(h.s.history.at(-1).cap, 56)
    assert.equal(h.s.history.at(-1).gain, 56)
    if (mutation === 'swarm') assert.equal(h.s.bat.left, 15000)
    if (mutation === 'gold') assert.equal(h.s.gold.left, 81000)
    if (mutation === 'sale') assert.ok(upgradeCost(h.s, ups[0]).eq(230))
  }
})
test('one adoption per skill, no free points from templates or no-op respec', () => {
  const g = experienced(6)
  for (const id of ['hand', 'speed', 'rhythm', 'chorus']) assert.ok(g.invest(id))
  assert.equal(g.invest('speed'), false)
  assert.equal(g.configure(), false)
  max(g)
  g.s.round.income = new D('1e24')
  g.rebirth()
  const old = { ...g.s.build }
  assert.equal(g.configure({ ...old, hand: 3 }), false)
  assert.ok(g.configure())
  assert.ok(g.configure(old))
  assert.ok(g.commitBuild())
  assert.ok(!g.s.badges['108'])
  assert.equal(g.s.records.resets, 1)
  assert.equal(g.s.history.length - spent(g.s.build), 1)
})
test('lucky double award on a fresh round and bat give exactly 135 seconds', () => {
  const g = experienced()
  for (const id of ['lucky', 'duration', 'duration', 'blessing', 'double', 'digits', 'night', 'bat'])
    assert.ok(g.invest(id))
  gold(g)
  g.collect()
  g.s.bat.visible = true
  g.bat()
  assert.equal(g.s.buffs.burst, 135000)
  assert.equal(g.s.life.caught, 1)
  assert.equal(g.s.records.doubles, 1)
  assert.equal(reload(g).s.segments.burst.length, 2)
})
