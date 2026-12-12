import Decimal from '../../vendor/decimal.js'
export const D = Decimal.clone({ precision: 100, toExpPos: 1e6, toExpNeg: -1e6 })
const load = async (name) => {
  const url = new URL('../../data/' + name + '.json', import.meta.url)
  if (url.protocol === 'file:' && typeof window === 'undefined')
    return JSON.parse(await (await import('node:fs/promises')).readFile(url, 'utf8'))
  const res = await fetch(url, { cache: 'no-cache' })
  if (!res.ok) throw Error(name + ' 載入失敗')
  return res.json()
}
export const [eq, ups, goals, B, events, txt, skillText] = await Promise.all(
  ['equipment', 'upgrades', 'achievements', 'balance', 'events', 'texts', 'skills'].map(load),
)
export const rewards = events.rewards
export const groups = Object.groupBy
  ? Object.groupBy(goals, (x) => x.kind)
  : goals.reduce((a, x) => {
      ;(a[x.kind] ??= []).push(x)
      return a
    }, {})
export const equipment = Object.fromEntries(eq.map((x) => [x.id, x]))
export const upgrades = Object.fromEntries(ups.map((x) => [x.id, x]))
export const related = Object.fromEntries(ups.slice(1).map((x) => [x.equipment, x]))
export const settings = {
  master: 70,
  click: 80,
  ui: 60,
  badge: 60,
  mute: false,
  sound: 'limit',
  badgeSound: true,
  animation: true,
  snow: true,
  particles: true,
  float: true,
  reduced: false,
  format: 'zh',
  notices: true,
  offline: true,
  golden: false,
  batch: '1',
  tutorial: true,
}
