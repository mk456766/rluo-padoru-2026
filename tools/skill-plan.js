import { branches, spent } from '../js/core/skills.js'

export const priorities = {
  baseline: [],
  click: [0, 3, 5],
  production: [1, 4, 2],
  offline: [2, 3, 1],
  luck: [3, 0, 5],
  rebirth: [4, 1, 2],
  revelation: [5, 3, 0],
  balanced: [],
}
// Unlock an ultimate via the first route, then complete the branch.
// Three tokens reserved for an ultimate are spent together on the third.
const order = [0, 1, 2, 5, 3, 4, 0, 0, 1, 3]
export function planSkills(style) {
  if (style === 'baseline') return []
  const sequence = [...new Set([...priorities[style], 0, 1, 2, 3, 4, 5])]
  const lists = sequence.map((j) => order.map((i) => branches[j].ids[i]))
  return style === 'balanced' ? order.flatMap((_, i) => lists.map((ids) => ids[i])) : lists.flat()
}
export function allocate(game, plan) {
  const s = game.s
  if (s.phase !== 'draft') throw Error('配點階段錯誤')
  const remaining = { ...s.draft }
  for (const id of plan) {
    if (remaining[id]) {
      remaining[id]--
      continue
    }
    if (!game.invest(id)) break
  }
  if (spent(s.draft) > s.history.length || !game.commitBuild()) throw Error('技能配置錯誤')
  if (s.phase === 'reveal') game.beginRound()
}
