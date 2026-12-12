import { skillProgress } from '../core/skills.js'
import { groups, goals } from '../core/data.js'
export function progress(s, g, r) {
  switch (g.kind) {
    case 'skills':
      return skillProgress(s)[Number(g.id) - 101]
    case 'equipment':
      return s.n[g.target]
    case 'upgrade':
      return s.u[g.target]
    case 'level':
      return s.level
    case 'rate':
      return r.normal
    case 'secret':
      return Number(!!s.badges[g.id])
    default:
      return s.life[g.kind]
  }
}
export function check(game, signals = []) {
  const s = game.s
  const add = (id) => {
    if (s.badges[id] !== undefined) return
    s.badges[id] = s.wall
    game.unlocks.push(id)
    game.dirty = true
    game.invalidate()
    if (Object.keys(s.badges).length === goals.length) {
      s.completed = s.wall
      s.settings.golden = true
    }
  }
  for (const id of signals) add(id)
  if (!s.n.doll && s.round.taps.gte(10000)) add('099')
  if (s.n.coal === 222) add('096')
  if (s.n.santa === 25) add('098')
  if (s.n.server && Object.keys(s.n).every((id) => id === 'newt' || s.n[id] === 1)) add('095')
  for (const kind of ['clicks', 'income', 'level', 'caught', 'equipment', 'upgrade']) {
    for (const g of groups[kind]) {
      if (s.badges[g.id] !== undefined) continue
      const v = progress(s, g)
      if (typeof v === 'number' ? v >= Number(g.goal) : v.gte(g.goal)) add(g.id)
      else if (kind !== 'equipment' && kind !== 'upgrade') break
    }
  }
  for (const g of groups.rate) if (!s.badges[g.id] && game.r.normal.gte(g.goal)) add(g.id)
  for (const st of [s.round, s.life]) if (game.r.normal.gt(st.peak)) st.peak = game.r.normal
}
