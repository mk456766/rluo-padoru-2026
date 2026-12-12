import { skillState, validBuild, mutations } from '../core/skills.js'
import { fresh } from '../core/game.js'
import { D, settings, goals, eq, B } from '../core/data.js'
const valid = (ok) => {
  if (!ok) throw Error('存檔資料不完整或損壞')
}
const natural = (x) => Number.isSafeInteger(x) && x >= 0
function amount(x) {
  valid(typeof x === 'string' && x.length <= 4096 && /^\d+(\.\d+)?$/.test(x))
  // Retain fractional units even when importing values longer than 100 digits.
  if (x.length + 32 > D.precision) D.set({ precision: x.length + 32 })
  return new D(x)
}
// Version 1 is the first released schema. Register one-step upgrades here.
const migrations = new Map([
  [
    1,
    (s) => {
      valid(Array.isArray(s.history) && s.buffs && s.completed !== undefined)
      Object.assign(s, JSON.parse(JSON.stringify(skillState())))
      s.legacyCompleted = s.completed
      s.completed = null
      for (const [id, left] of Object.entries(s.buffs)) {
        valid(['cat', 'all', 'burst'].includes(id))
        s.segments[id] = [{ left, span: left, extended: false }]
      }
    },
  ],
])
const validMutation = (k) => k === null || (typeof k === 'string' && Object.hasOwn(mutations, k))
function validateSkills(s) {
  const budget = s.history.length
  valid(['play', 'draft', 'reveal'].includes(s.phase) && validMutation(s.mutation))
  valid(validBuild(s.build, budget) && validBuild(s.opening, budget))
  valid(s.phase === 'draft' ? validBuild(s.draft, budget) : s.draft === null)
  valid(s.phase !== 'reveal' || (s.build.mutation && s.mutation))
  if (s.phase !== 'play') {
    valid(budget > 0 && s.cash.isZero() && s.round.income.isZero() && s.round.spent.isZero())
    valid(
      Object.values(s.n).every((n) => n === 0) &&
        Object.values(s.u).every((n) => n === 0) &&
        !Object.keys(s.buffs).length,
    )
  }
  valid(
    !s.mutation ||
      (s.build.mutation && s.phase !== 'draft' && (s.mutation !== 'swarm' || s.build.bat)),
  )
  valid(typeof s.washed === 'boolean' && typeof s.resetDraft === 'boolean')
  valid(natural(s.combo) && s.combo <= 50 && natural(s.charge) && s.charge < 100)
  valid(s.legacyCompleted === null || natural(s.legacyCompleted))
  valid(
    s.mastery === null ||
      ['at', 'elapsed', 'active', 'count', 'level'].every((k) => natural(s.mastery[k])),
  )
  valid(
    Array.isArray(s.presets) &&
      s.presets.length === 3 &&
      s.presets.every(
        (p) =>
          p === null ||
          (typeof p.name === 'string' && p.name.length <= 48 && validBuild(p.build, budget)),
      ),
  )
  s.inheritance = amount(s.inheritance)
  const r = s.records
  for (const [k, v] of Object.entries(skillState().records)) {
    if (typeof v === 'number') valid(natural(r[k]))
    if (D.isDecimal(v)) r[k] = amount(r[k])
  }
  valid(Array.isArray(r.cans) && r.cans.length === 4 && r.cans.every(natural))
  valid(Object.keys(mutations).every((k) => natural(r.mutations[k])))
  valid(s.segments && typeof s.segments === 'object' && !Array.isArray(s.segments))
  for (const id of new Set([...Object.keys(s.segments), ...Object.keys(s.buffs)])) {
    if (['rested', 'start'].includes(id)) {
      valid(!s.segments[id])
      continue
    }
    const q = s.segments[id]
    valid(
      Array.isArray(q) &&
        q.length &&
        q.every(
          (p) =>
            natural(p.left) &&
            p.left > 0 &&
            natural(p.span) &&
            p.span > 0 &&
            typeof p.extended === 'boolean' &&
            p.left <= p.span * (p.extended ? 3 : 1),
        ),
    )
    valid(q.reduce((a, p) => a + p.left, 0) === s.buffs[id])
  }
  for (const [i, h] of s.history.entries())
    if (h.opening !== undefined) {
      valid(validBuild(h.opening, i) && validBuild(h.ending, i) && validMutation(h.mutation))
      valid(
        natural(h.cap) &&
          h.cap >= 8 &&
          h.cap <= 56 &&
          h.gain > 0 &&
          h.gain <= h.cap &&
          h.points === 1 &&
          typeof h.washed === 'boolean',
      )
      amount(h.inheritance)
    }
}

export function restore(json) {
  const s = JSON.parse(json)
  valid(s && natural(s.version))
  if (s.version > 2) throw Error('存檔來自較新版，請先更新遊戲')
  while (s.version < 2) {
    const migrate = migrations.get(s.version)
    valid(migrate)
    migrate(s)
    s.version++
  }
  const template = fresh()
  for (const k of Object.keys(template)) valid(Object.hasOwn(s, k))
  for (const k of ['round', 'life', 'n', 'u', 'settings', 'badges', 'buffs'])
    valid(s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]))
  for (const k of ['cash', 'bank']) s[k] = amount(s[k])
  for (const k of ['start', 'wall', 'since', 'level', 'foreground']) valid(natural(s[k]))
  valid(
    Number.isFinite(s.lastInput) &&
      Array.isArray(s.hits) &&
      s.hits.length <= B.cps &&
      s.hits.every(natural),
  )
  valid(Array.isArray(s.tips) && s.tips.every(natural))
  for (const k of ['round', 'life'])
    for (const [id, v] of Object.entries(template[k])) {
      if (typeof v === 'number') valid(natural(s[k][id]))
      else s[k][id] = amount(s[k][id])
    }
  for (const k of ['n', 'u']) {
    valid(Object.keys(s[k]).length === Object.keys(template[k]).length)
    for (const id of Object.keys(template[k]))
      valid(natural(s[k][id]) && s[k][id] <= (k === 'u' ? 10 : 100000))
  }
  valid(Array.isArray(s.history))
  for (const h of s.history) {
    for (const k of ['at', 'duration', 'active', 'clicks', 'before', 'gain', 'after'])
      valid(natural(h[k]))
    amount(h.income)
  }
  valid(s.win === null || typeof s.win === 'object')
  if (s.win) {
    for (const k of ['at', 'elapsed', 'active', 'count']) valid(natural(s.win[k]))
    amount(s.win.income)
  }
  valid(s.completed === null || natural(s.completed))
  for (const [id, date] of Object.entries(s.badges))
    valid(natural(date) && goals.some((g) => g.id === id))
  valid(s.target === null || eq.some((e) => e.id === s.target))
  for (const [id, v] of Object.entries(s.buffs))
    valid(['cat', 'burst', 'all', 'rested', 'start'].includes(id) && natural(v) && v > 0)
  for (const e of [s.bat, s.gold]) {
    valid(natural(e.left) && e.left > 0 && typeof e.visible === 'boolean')
    if (e.visible) valid([e.x, e.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
  }
  for (const [k, v] of Object.entries(settings)) {
    const x = s.settings[k]
    valid(typeof x === typeof v)
    if (typeof v === 'number') valid(natural(x) && x <= 100)
  }
  valid(
    ['1', '5', '10', '100', 'max'].includes(s.settings.batch) &&
      ['limit', 'all', 'restart'].includes(s.settings.sound) &&
      ['zh', 'aa', 'sci', 'full'].includes(s.settings.format),
  )
  validateSkills(s)
  return s
}
const encoder = new TextEncoder()
async function key() {
  if (!globalThis.crypto?.subtle) throw Error('請透過 HTTPS 或 localhost 使用存檔碼')
  const digest = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode('Rluo Padoru Clicker / portable save v1'),
  )
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt'])
}
export async function encode(json) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), encoder.encode(json)),
  )
  let out = String.fromCharCode(...iv)
  for (let i = 0; i < cipher.length; i += 8192)
    out += String.fromCharCode(...cipher.subarray(i, i + 8192))
  return btoa(out)
}
export async function decode(code) {
  let bytes
  try {
    const data = Uint8Array.from(atob(code.trim()), (c) => c.charCodeAt(0))
    bytes = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: data.slice(0, 12) },
      await key(),
      data.slice(12),
    )
  } catch {
    throw Error('無法解密，請檢查存檔碼及安全連線')
  }
  return restore(new TextDecoder().decode(bytes))
}
export function openStore(name) {
  return new Promise((ok, fail) => {
    const req = indexedDB.open(name, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('slots')
    req.onerror = () => fail(req.error)
    req.onsuccess = () => ok(new Store(req.result))
  })
}
export class Store {
  constructor(db) {
    this.db = db
    this.id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  }
  // The lease check and every write share a transaction, including forced transfers.
  transaction(fn) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('slots', 'readwrite'),
        st = tx.objectStore('slots')
      let result, err
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(err || tx.error)
      const req = st.get('lease')
      req.onsuccess = () => {
        try {
          result = fn(st, req.result)
        } catch (e) {
          err = e
          tx.abort()
        }
      }
    })
  }
  lease(force = false) {
    return this.transaction((st, l) => {
      if (!force && l && l.id !== this.id && Math.abs(Date.now() - l.time) < 9000) return false
      st.put({ id: this.id, time: Date.now() }, 'lease')
      return true
    })
  }
  release() {
    return this.transaction((st, l) => {
      if (l?.id === this.id) st.delete('lease')
    })
  }
  async rows() {
    const req = this.db.transaction('slots').objectStore('slots').getAll()
    return new Promise((resolve, reject) => {
      req.onsuccess = () =>
        resolve(req.result.filter((r) => r.json).sort((a, b) => b.time - a.time))
      req.onerror = () => reject(req.error)
    })
  }
  save(json, backup, clear = false) {
    return this.transaction((st, l) => {
      if (l?.id !== this.id) throw Error('操作權已轉移')
      const time = Date.now()
      if (clear) st.clear()
      st.put({ id: this.id, time }, 'lease')
      const put = (slot, data) => st.put({ slot, json: data, time }, slot)
      if (backup) put(backup.name, backup.json)
      put('main', json)
      if (!clear)
        for (const [name, span, count] of [
          ['hour', 3600000, 6],
          ['day', 86400000, 7],
        ]) {
          const bucket = Math.floor(time / span)
          // Advance one slot per actual backup, even after a long absence.
          const req = st.get('cursor-' + name)
          req.onsuccess = () => {
            if (req.result?.bucket === bucket) return
            const index = ((req.result?.index ?? -1) + 1) % count
            put(name + index, json)
            st.put({ bucket, index }, 'cursor-' + name)
          }
        }
      return time
    })
  }
}
