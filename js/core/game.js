import { D, B, settings, eq, ups, events, rewards, upgrades } from './data.js'
import { rates, quote, prestige } from './economy.js'
import { check } from '../systems/achievements.js'
const zeros = (items) => Object.fromEntries(items.map((x) => [x.id, 0]))
const stats = () => ({
  income: new D(0),
  spent: new D(0),
  taps: new D(0),
  production: new D(0),
  away: new D(0),
  prizes: new D(0),
  peak: new D(0),
  clicks: 0,
  maxCps: 0,
  offline: 0,
  active: 0,
  shown: 0,
  caught: 0,
  missed: 0,
})
function round(now) {
  return {
    since: now,
    round: stats(),
    cash: new D(0),
    n: zeros(eq),
    u: zeros(ups),
    buffs: {},
    target: null,
  }
}
export function fresh(now = Date.now()) {
  return {
    version: 1,
    start: now,
    wall: now,
    life: stats(),
    level: 0,
    bank: new D(0),
    history: [],
    badges: {},
    settings: { ...settings },
    tips: [],
    win: null,
    completed: null,
    foreground: 0,
    lastInput: -60001,
    hits: [],
    gold: null,
    bat: null,
    ...round(now),
  }
}
export class Game {
  constructor(state = fresh(), rng = Math.random) {
    this.s = state
    this.rng = rng
    this.unlocks = []
    this.sounds = []
    this.samples = []
    state.gold ??= this.timer('gold')
    state.bat ??= this.timer('bat')
    this.resetStreak()
  }
  resetStreak() {
    this.streak = 0
    this.interval = null
    this.inSecond = 0
  }
  get r() {
    return (this.cached ??= rates(this.s))
  }
  invalidate() {
    this.cached = null
  }
  timer(key) {
    const [a, b] = events[key]
    return { left: (a + Math.floor(this.rng() * (b - a + 1))) * 1000, visible: false }
  }
  input() {
    this.s.lastInput = this.s.foreground
  }
  inc(key, x) {
    for (const st of [this.s.round, this.s.life]) {
      st[key] = typeof st[key] === 'number' ? st[key] + x : st[key].plus(x)
    }
  }
  earn(key, x) {
    if (x.isZero()) return
    this.s.cash = this.s.cash.plus(x)
    this.inc('income', x)
    this.inc(key, x)
    if (key !== 'prizes' && !this.settling) {
      const list = this.samples,
        t = this.s.foreground
      if (list.at(-1)?.[0] === t) list.at(-1)[1] = list.at(-1)[1].plus(x)
      else list.push([t, x])
      while (list.length && list[0][0] <= t - 10000) list.shift()
    }
  }
  average() {
    return this.samples
      .filter(([t]) => this.s.foreground - t < 10000)
      .reduce((a, x) => a.plus(x[1]), new D(0))
      .div(10)
  }
  evaluate(signals) {
    check(this, signals)
  }
  updateStreak(t) {
    while (this.interval !== null && t - this.interval >= 1000) {
      if (this.inSecond >= 10) this.streak++
      else {
        this.resetStreak()
        break
      }
      this.interval += 1000
      this.inSecond = 0
      if (this.streak >= 10) {
        this.evaluate(['097'])
        this.resetStreak()
      }
    }
  }
  tap() {
    const s = this.s,
      t = s.foreground
    const last = s.hits.at(-1)
    if (last !== undefined && t - last < Math.ceil(1000 / B.cps)) return false
    // Keep one second of accepted inputs solely for the peak CPS statistic.
    s.hits = s.hits.filter((x) => t - x < 1000)
    this.input()
    this.updateStreak(t)
    this.interval ??= t
    this.inSecond++
    s.hits.push(t)
    for (const st of [s.round, s.life]) st.maxCps = Math.max(st.maxCps, s.hits.length)
    const gain = this.r.tap
    this.inc('clicks', 1)
    this.earn('taps', gain)
    this.evaluate()
    return gain
  }
  open(item) {
    const i = eq.indexOf(item)
    return i === 0 || (i > 0 && this.s.n[eq[i - 1].id] > 0)
  }
  buy(item, batch) {
    if (!this.open(item)) return false
    const { cost, qty } = quote(this.s, item, batch)
    if (!qty) return false
    this.s.n[item.id] += qty
    this.spend(cost, 'buy')
    return qty
  }
  upgrade(id) {
    const s = this.s,
      u = upgrades[id],
      l = s.u[id]
    if (!u || l >= 10 || (u.equipment && !s.n[u.equipment]) || s.cash.lt(u.prices[l])) return false
    s.u[id]++
    this.spend(u.prices[l], 'upgrade')
    return true
  }
  spend(cost, sound) {
    this.input()
    this.s.cash = this.s.cash.minus(cost)
    this.inc('spent', cost)
    this.invalidate()
    this.evaluate()
    this.sounds.push(sound)
    this.changed = true
  }
  // Advance in segments bounded by event timers and real-time buff expiration.
  advance(ms, offline = false) {
    if (ms <= 0) return
    const s = this.s,
      end = s.wall + ms
    this.settling = offline
    if (offline) {
      this.inc('offline', ms)
      this.resetStreak()
      s.hits = []
      this.samples = []
      s.lastInput = s.foreground - 60001
      ms = Math.min(ms, B.offlineHours * 3600000)
    }
    const keys = offline ? [] : s.badges['093'] ? ['gold'] : ['gold', 'bat']
    while (ms > 0) {
      const dt = Math.min(ms, ...Object.values(s.buffs), ...keys.map((k) => s[k].left))
      s.wall += dt
      ms -= dt
      if (!offline) {
        this.inc('active', Math.max(0, Math.min(dt, s.lastInput + 60000 - s.foreground)))
        s.foreground += dt
      }
      const amount = this.r.auto.times(dt).div(1000)
      this.earn('production', amount)
      if (offline) this.inc('away', amount)
      for (const id in s.buffs)
        if ((s.buffs[id] -= dt) <= 0) {
          delete s.buffs[id]
          this.invalidate()
        }
      for (const key of keys)
        if ((s[key].left -= dt) <= 0) {
          if (s[key].visible) {
            if (key === 'gold') this.inc('missed', 1)
            s[key] = this.timer(key)
          } else {
            s[key] = { visible: true, left: events[key][2] * 1000, x: this.rng(), y: this.rng() }
            if (key === 'gold') {
              this.inc('shown', 1)
              this.sounds.push('bell')
            }
          }
          this.dirty = true
        }
      if (!offline) this.updateStreak(s.foreground)
      this.evaluate()
    }
    if (offline) {
      if (end - s.wall > 0) {
        s.buffs = {}
        this.invalidate()
      }
      s.wall = end
      this.settling = false
      this.dirty = true
    }
  }
  resume(now) {
    const dt = Math.max(0, now - this.s.wall),
      cash = this.s.cash
    this.advance(dt, true)
    if (dt >= B.offlineHours * 3600000) this.evaluate(['100'])
    return { dt, gain: this.s.cash.minus(cash) }
  }
  bat() {
    if (!this.s.bat.visible || this.s.badges['093']) return false
    this.s.bat = this.timer('bat')
    this.evaluate(['093'])
    return true
  }
  collect(force) {
    const s = this.s
    if (!s.gold.visible) return
    const fast = events.gold[2] * 1000 - s.gold.left <= 1000
    s.gold = this.timer('gold')
    this.inc('caught', 1)
    const owned = eq.filter((e) => s.n[e.id])
    let roll = this.rng() * 100
    const reward = !owned.length
      ? rewards.find((r) => r.id === 'burst')
      : rewards.find((r) => r.id === force) ||
        rewards.find((r) => (roll -= r.weight) < 0) ||
        rewards.at(-1)
    const { id, duration, factor } = reward
    if (duration) {
      if (id === 'cat' && !s.buffs.cat) s.target = owned[Math.floor(this.rng() * owned.length)].id
      s.buffs[id] = (s.buffs[id] || 0) + duration * 1000
      this.invalidate()
    } else this.earn('prizes', this.r.normal.times(factor))
    this.evaluate(fast ? ['094'] : [])
    this.sounds.push('reward')
    this.dirty = true
    return reward
  }
  rebirth() {
    const s = this.s,
      p = prestige(s)
    if (!p.ready) return false
    const before = s.level
    s.level += p.gain
    s.bank = p.rest
    s.history.push({
      at: s.wall,
      duration: s.wall - s.since,
      active: s.round.active,
      income: s.round.income.toFixed(),
      clicks: s.round.clicks,
      before,
      gain: p.gain,
      after: s.level,
    })
    this.sounds.push('rebirth')
    if (!s.win && s.level >= B.win) {
      s.win = {
        at: s.wall,
        elapsed: s.wall - s.start,
        active: s.life.active,
        count: s.history.length,
        income: s.life.income.toFixed(),
      }
      this.sounds.push('win')
    }
    Object.assign(s, round(s.wall), { gold: this.timer('gold') })
    this.samples = []
    this.invalidate()
    this.evaluate()
    this.dirty = true
    return true
  }
}
