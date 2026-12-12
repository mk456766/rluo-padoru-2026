import {
  byId,
  spent,
  validBuild,
  ready,
  recordBuild,
  emptyBuild,
  skillState,
  nightClock,
  hour,
  offlineLimit,
  inherited,
  mutations,
} from './skills.js'
import { timer, collectGold, catchBat, tickBuffs, offlineRewards, goldDuration } from './rewards.js'
import { D, B, settings, eq, ups, upgrades } from './data.js'
import { rates, quote, prestige, clickValue, upgradeCost } from './economy.js'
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
    version: 2,
    ...skillState(),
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
    return timer(this.s, key, this.rng)
  }
  invest(id) {
    const s = this.s,
      n = byId[id],
      b = s.draft ?? s.build
    if (
      !Object.hasOwn(byId, id) ||
      s.phase === 'reveal' ||
      !ready(b, n) ||
      b[id] >= n.max ||
      spent(b) + n.cost > s.history.length
    )
      return false
    b[id]++
    if (!s.draft) {
      if (id === 'bat' && !s.bat.visible) s.bat = this.timer('bat')
      if (id === 'lucky' && !s.gold.visible)
        s.gold.left = Math.ceil((s.gold.left * (10 - b.lucky)) / (11 - b.lucky))
      if (id === 'stay' && s.gold.visible) {
        const span = goldDuration(s)
        s.gold.left += span - (s.gold.span ?? 15000)
        s.gold.span = span
      }
      recordBuild(this)
    }
    this.dirty = true
    return true
  }
  configure(build = emptyBuild()) {
    const s = this.s
    if (s.phase !== 'draft' || !validBuild(build, s.history.length)) return false
    s.draft = { ...build }
    s.resetDraft = true
    this.dirty = true
    return true
  }
  commitBuild() {
    const s = this.s
    if (s.phase !== 'draft' || !validBuild(s.draft, s.history.length)) return false
    const old = s.build
    s.build = s.draft
    s.draft = null
    s.washed = s.resetDraft && spent(old) > 0
    if (s.washed) s.records.resets++
    const changed =
      s.washed &&
      Object.keys(old).some((k) => old[k] > s.build[k]) &&
      Object.keys(old).some((k) => old[k] < s.build[k])
    recordBuild(this, changed)
    s.phase = 'reveal'
    if (s.build.mutation) {
      const pool = Object.keys(mutations).filter((k) => k !== 'swarm' || s.build.bat)
      s.mutation = pool[Math.floor(this.rng() * pool.length)]
      s.records.mutations[s.mutation]++
      this.invalidate()
      return true
    }
    return this.beginRound()
  }
  beginRound() {
    const s = this.s
    if (s.phase !== 'reveal') return false
    s.phase = 'play'
    s.since = s.wall
    s.opening = { ...s.build }
    s.inheritance = inherited(s)
    s.cash = s.inheritance
    s.records.legacy = s.records.legacy.plus(s.inheritance)
    if (s.build.start) s.buffs.start = 1800000
    s.bat = this.timer('bat')
    s.gold = this.timer('gold')
    this.invalidate()
    this.evaluate()
    this.dirty = true
    return true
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
      if (this.inSecond >= 8) this.streak++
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
    if (s.phase !== 'play') return false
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
    if (s.build.speed) s.combo = Math.min(50, s.combo + 1)
    s.records.combo = Math.max(s.records.combo, s.combo)
    this.crit = !!s.build.stomp && this.rng() < (s.build.rhythm && s.combo === 50 ? 0.2 : 0.1)
    this.burst = !!s.build.chorus && ++s.charge === 100
    const gain = clickValue(s, this.r)
      .times(this.crit ? 5 : 1)
      .times(this.burst ? 100 : 1)
    if (this.crit) s.records.crits++
    if (this.burst) {
      s.charge = 0
      s.records.bursts++
      s.records.peak = D.max(gain, s.records.peak)
    }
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
    if (this.s.phase !== 'play' || !this.open(item)) return false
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
    if (
      s.phase !== 'play' ||
      !u ||
      l >= 10 ||
      (u.equipment && !s.n[u.equipment]) ||
      s.cash.lt(upgradeCost(s, u))
    )
      return false
    const cost = upgradeCost(s, u)
    s.u[id]++
    this.spend(cost, 'upgrade')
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
    if (s.phase !== 'play') {
      s.wall = end
      return
    }
    const start = s.wall
    let base = new D(0),
      sleep = new D(0),
      shift = new D(0)
    this.settling = offline
    if (offline) {
      this.inc('offline', ms)
      s.combo = 0
      this.resetStreak()
      s.hits = []
      this.samples = []
      s.lastInput = s.foreground - 60001
      ms = Math.min(ms, offlineLimit(s))
    }
    const keys = offline ? [] : s.badges['093'] && !s.build.bat ? ['gold'] : ['gold', 'bat']
    while (ms > 0) {
      const elapsed = s.wall - start,
        step = Math.min(5, Math.floor(elapsed / (2 * hour)))
      const nightCut = s.build.night ? nightClock(s.wall).left : Infinity
      const shiftCut =
        offline && s.build.shift && step < 5 ? (step + 1) * 2 * hour - elapsed : Infinity
      const dt = Math.min(
        ms,
        nightCut,
        shiftCut,
        ...Object.values(s.buffs),
        ...keys.map((k) => s[k].left),
      )
      const rate = this.r.auto
      s.wall += dt
      ms -= dt
      if (!offline) {
        this.inc('active', Math.max(0, Math.min(dt, s.lastInput + 60000 - s.foreground)))
        s.foreground += dt
        if (s.combo && s.foreground - s.hits.at(-1) >= 2000) s.combo = 0
      }
      let amount = rate.times(dt).div(1000)
      if (offline) {
        base = base.plus(amount)
        const extra = amount.times(s.build.sleep).div(10)
        sleep = sleep.plus(extra)
        amount = amount.plus(extra)
        const bonus = amount.times(step * s.build.shift).div(20)
        shift = shift.plus(bonus)
        amount = amount.plus(bonus)
      }
      if (dt === nightCut) this.invalidate()
      this.earn('production', amount)
      if (offline) this.inc('away', amount)
      tickBuffs(this, dt)
      for (const key of keys)
        if ((s[key].left -= dt) <= 0) {
          if (s[key].visible) {
            if (key === 'gold') this.inc('missed', 1)
            s[key] = this.timer(key)
          } else {
            const span = key === 'gold' ? goldDuration(s) : 8000
            s[key] = { visible: true, span, left: span, x: this.rng(), y: this.rng() }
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
        s.segments = {}
        this.invalidate()
      }
      s.wall = end
      this.invalidate()
      const rewards = offlineRewards(this, end - start)
      this.evaluate()
      this.settling = false
      this.dirty = true
      return { base, sleep, shift, ...rewards }
    }
  }
  resume(now) {
    const dt = Math.max(0, now - this.s.wall),
      cash = this.s.cash
    const playing = this.s.phase === 'play'
    const detail = this.advance(dt, true)
    if (playing && dt >= 24 * hour) this.evaluate(['100'])
    return { dt: playing ? dt : 0, gain: this.s.cash.minus(cash), ...detail }
  }
  bat() {
    return catchBat(this)
  }
  collect(force) {
    return collectGold(this, force)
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
      opening: s.opening,
      ending: s.build,
      mutation: s.mutation,
      washed: s.washed,
      inheritance: s.inheritance.toFixed(),
      cap: p.cap,
      points: 1,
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
    Object.assign(s, round(s.wall), {
      phase: 'draft',
      draft: { ...s.build },
      resetDraft: false,
      mutation: null,
      segments: {},
      combo: 0,
      charge: 0,
      hits: [],
      gold: this.timer('gold'),
      inheritance: new D(0),
    })
    this.resetStreak()
    this.samples = []
    this.invalidate()
    this.evaluate()
    this.dirty = true
    return true
  }
}
