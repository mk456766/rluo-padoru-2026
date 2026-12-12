import { D, rewards, eq } from './data.js'
import { hour, offlineLimit } from './skills.js'

export const goldDuration = (s) => [15, 30, 60][s.build.stay] * 1000
export function timer(s, key, rng) {
  const [a, b] =
    key === 'gold'
      ? [180, 420]
      : s.mutation === 'swarm'
        ? [15, 45]
        : s.build.bat
          ? [60, 180]
          : [600, 1200]
  const scale = key === 'gold' ? (10 - s.build.lucky) * (s.mutation === 'gold' ? 50 : 100) : 1000
  return { left: (a + Math.floor(rng() * (b - a + 1))) * scale, visible: false }
}
function draws(g, random = g.rng) {
  if (g.s.build.double && random() < 0.2) {
    g.s.records.doubles++
    return 2
  }
  return 1
}
export function collectGold(g, force) {
  const s = g.s,
    b = s.build
  if (s.phase !== 'play' || !s.gold.visible) return
  const fast = (s.gold.span ?? 15000) - s.gold.left <= 1000
  s.gold = g.timer('gold')
  g.inc('caught', 1)
  const owned = eq.filter((e) => s.n[e.id])
  const pool = b.blessing ? [35, 25, 20, 10, 10] : rewards.map((e) => e.weight)
  const names = [],
    count = draws(g)
  for (let i = 0; i < count; i++) {
    let roll = g.rng() * 100
    const reward = !owned.length
      ? rewards[2]
      : (!i && rewards.find((e) => e.id === force)) ||
        rewards.find((e, j) => (roll -= pool[j]) < 0) ||
        rewards.at(-1)
    names.push(reward)
    const { id, duration, factor } = reward
    if (duration) {
      if (id === 'cat' && !s.buffs.cat) s.target = owned[Math.floor(g.rng() * owned.length)].id
      const span = duration * (1000 + 250 * b.duration)
      ;(s.segments[id] ??= []).push({ left: span, span, extended: false })
      s.buffs[id] = (s.buffs[id] || 0) + span
      g.invalidate()
    } else g.earn('prizes', g.r.normal.times(factor).times(b.windfall ? '1.5' : 1))
  }
  g.evaluate(fast ? ['094'] : [])
  g.sounds.push('reward')
  g.dirty = true
  return { ...names[0], name: names.map((x) => x.name).join(' ＋ ') }
}
// Each queued award can be extended once, even when its timer is shared.
export function tickBuffs(g, dt) {
  const s = g.s
  for (const id in s.buffs) {
    const queue = s.segments[id]
    let left = dt
    while (queue?.length && left > 0) {
      const part = queue[0],
        used = Math.min(left, part.left)
      part.left -= used
      left -= used
      if (!part.left) queue.shift()
    }
    if ((s.buffs[id] -= dt) <= 0) {
      delete s.segments[id]
      delete s.buffs[id]
      g.invalidate()
    }
  }
}
export function catchBat(g) {
  const s = g.s
  if (s.phase !== 'play' || !s.bat.visible || (s.badges['093'] && !s.build.bat)) return false
  s.bat = g.timer('bat')
  s.records.bats++
  if (s.build.bat) {
    for (const [id, queue] of Object.entries(s.segments)) {
      for (const part of queue)
        if (!part.extended) {
          part.extended = true
          part.left += 2 * part.span
          s.buffs[id] += 2 * part.span
          s.records.extensions++
        }
    }
  }
  g.evaluate(['093'])
  g.dirty = true
  return true
}
export function offlineRewards(g, dt) {
  const s = g.s,
    b = s.build,
    r = s.records,
    h = Math.min(dt, offlineLimit(s)) / hour
  const normal = g.r.normal
  const cans = [0, 0, 0, 0]
  let gift = new D(0),
    food = new D(0)
  if (b.gift && h >= 1) {
    const i = [1, 4, 8, 12, 24, 48, 72].findLastIndex((x) => h >= x)
    gift = normal.times(60 * [5, 15, 30, 60, 180, 360, 720][i])
    r.gift = r.gift.plus(gift)
    r.gifts++
  }
  if (b.guard) {
    // Preview and restore of the same save must replay the same search sequence.
    let seed = (s.wall - dt) >>> 0
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const interval = (30 - 3 * b.lucky) * 60000
    const times = Math.floor(Math.min(dt, offlineLimit(s)) / interval)
    for (let i = 0; i < times; i++) {
      const count = draws(g, random)
      for (let j = 0; j < count; j++) {
        const roll = random() * 100 + (b.blessing ? 5 : 0)
        const k = roll < 50 ? 0 : roll < 80 ? 1 : roll < 95 ? 2 : 3
        cans[k]++
        r.cans[k]++
      }
    }
    food = normal
      .times(cans.reduce((sum, n, i) => sum + n * [5, 10, 20, 60][i], 0))
      .times(b.windfall ? 90 : 60)
    r.food = r.food.plus(food)
  }
  const total = gift.plus(food)
  g.earn('prizes', total)
  g.inc('away', total)
  const rested = !!b.rested && h >= 0.5
  if (rested) {
    s.buffs.rested = 600000
    g.invalidate()
  }
  return { gift, food, cans, rested }
}
