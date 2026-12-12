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
  assert.deepEqual(accepted, Array.from({ length: 200 }, (_, i) => i * 50))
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
  assert.equal(goals.length, 100)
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
  assert.ok(g.r.a.eq(2))
  const t = g.s.completed
  max(g)
  g.s.round.income = new D('1e24')
  g.rebirth()
  assert.equal(t, g.s.completed)
  assert.ok(g.r.a.eq(2))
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
  assert.ok(gain.eq((86400 + 360) * 2))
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
  assert.throws(() => restore('{"version":2}'), /新版/)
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
