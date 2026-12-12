import { D, B, groups } from './data.js'

export const branches = [
  ['點擊', 'hand glove stomp speed rhythm chorus', '#ff7283'],
  ['生產', 'industry bulk scale precision allWork overtime', '#ffab63'],
  ['掛機', 'sleep holiday gift shift rested guard', '#6ecbff'],
  ['幸運', 'lucky stay windfall duration blessing double', '#ffdb63'],
  ['轉生', 'memory legacy start practice cycle encore', '#6ce0af'],
  ['啟示', 'digits night bat tidy perfect mutation', '#cfa2ff'],
].map(([name, ids, color]) => ({ name: name + '系', ids: ids.split(' '), color }))
export const nodes = branches.flatMap(({ ids }, branch) =>
  ids.map((id, i) => ({
    id,
    branch,
    i,
    max: [3, 2, 1, 2, 1, 1][i],
    cost: i === 5 ? 3 : 1,
    requires: [[], [0], [1], [0], [3], [2, 4]][i].map((j) => ids[j]),
  })),
)
export const byId = Object.fromEntries(nodes.map((x) => [x.id, x]))
export const mutations = {
  work: ['全民加班', '所有設備產量 +50%', '今天全員到齊，誰也別想先下班。', '⚙️'],
  hyper: ['手指超頻', '點擊收益 +200%', '鍵盤已經跟不上你的手指了。', '⚡'],
  gold: ['黃金年代', '黃金 Padoru 出現間隔減半', '連雪花都鍍上了一層金。', '⭐'],
  swarm: ['蝙蝠入侵', '蝙蝠每 15～45 秒出現一次', '今天的蝙蝠好像有點太多了。', '🦇'],
  sale: ['聖誕特賣', '設備與升級價格降低 15%', '聖誕老人把價目表剪掉了一角。', '🎁'],
  chaos: ['數字崩壞', '所有已持有設備皆符合強迫症', '1 是 1，10 也是 1，100 當然也是 1。', '🔢'],
}
export const emptyBuild = () => Object.fromEntries(nodes.map((n) => [n.id, 0]))
export const spent = (b) => nodes.reduce((sum, n) => sum + n.cost * b[n.id], 0)
export const ready = (b, n) => !n.requires.length || n.requires.some((id) => b[id])
export function validBuild(b, budget) {
  return (
    b &&
    typeof b === 'object' &&
    Object.keys(b).length === 36 &&
    nodes.every(
      (n) =>
        Number.isInteger(b[n.id]) && b[n.id] >= 0 && b[n.id] <= n.max && (!b[n.id] || ready(b, n)),
    ) &&
    spent(b) <= budget
  )
}
export function summary(b) {
  let unlocked = 0,
    full = 0,
    ultimate = 0
  for (const n of nodes) {
    if (b[n.id]) {
      unlocked++
      if (n.cost === 3) ultimate++
    }
    if (b[n.id] === n.max) full++
  }
  const levels = branches.map(({ ids }) => ids.reduce((t, id) => t + b[id] * byId[id].cost, 0))
  return {
    unlocked,
    full,
    ultimate,
    levels,
    complete: levels.filter((v) => v === 12).length,
    active: levels.filter(Boolean).length,
    bonus: unlocked + 2 * ultimate,
  }
}
export function skillState() {
  return {
    build: emptyBuild(),
    opening: emptyBuild(),
    presets: [null, null, null],
    phase: 'play',
    draft: null,
    washed: false,
    resetDraft: false,
    mutation: null,
    inheritance: new D(0),
    combo: 0,
    charge: 0,
    segments: {},
    mastery: null,
    legacyCompleted: null,
    records: {
      resets: 0,
      combo: 0,
      crits: 0,
      bursts: 0,
      peak: new D(0),
      gifts: 0,
      gift: new D(0),
      cans: [0, 0, 0, 0],
      food: new D(0),
      doubles: 0,
      bats: 0,
      extensions: 0,
      mutations: Object.fromEntries(Object.keys(mutations).map((k) => [k, 0])),
      legacy: new D(0),
    },
  }
}
export const hour = 3600000
export const offlineLimit = (s) => (1 + s.build.holiday) * B.offlineHours * hour
export const repeated = (n) => n > 0 && /^(\d)\1*$/.test(String(n))
export const matching = (s, n) => n > 0 && (s.mutation === 'chaos' || repeated(n))
export function nightClock(t) {
  const day = (t + 8 * hour) % (24 * hour)
  return {
    night: day < 6 * hour || day >= 22 * hour,
    left: (day < 6 * hour ? 6 : day < 22 * hour ? 22 : 30) * hour - day,
  }
}
export const inherited = (s, b = s.build) => new D(s.level).pow(2).times([0, 1000, 10000][b.legacy])
export function skillProgress(s) {
  const m = summary(s.build)
  return [
    Number(!!m.unlocked),
    m.active,
    m.ultimate,
    m.complete,
    m.complete,
    m.complete,
    m.ultimate,
    Number(!!s.badges['108']),
    m.unlocked,
    m.full,
  ]
}
export function recordBuild(g, changed = false) {
  const s = g.s,
    values = skillProgress(s),
    ids = []
  if (changed) values[7] = 1
  if (values[9] === 36 && !s.mastery)
    s.mastery = {
      at: s.wall,
      elapsed: s.wall - s.start,
      active: s.life.active,
      count: s.history.length,
      level: s.level,
    }
  groups.skills.forEach((goal, i) => {
    if (values[i] >= Number(goal.goal)) ids.push(goal.id)
  })
  g.invalidate()
  g.evaluate(ids)
  g.dirty = true
}
