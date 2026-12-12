import { spent, summary, mutations } from '../core/skills.js'
import { skillStats } from './tree.js'
import { eq, equipment, ups, txt, goals, B, related, rewards, D } from '../core/data.js'
import {
  quote,
  prestige,
  rates,
  milestoneFactor,
  upgradeFactor,
  upgradeCost,
  gloveRatio,
  clickValue,
  prestigeFactor,
} from '../core/economy.js'
import { progress } from '../systems/achievements.js'
import { format, date, time } from '../utils/format.js'
import { image, icon } from './art.js'
export const $ = (id) => document.getElementById(id)
export const pages = ['stats', 'badges', 'prestige', 'settings', 'save', 'help']
export { button, actions, row } from './controls.js'
import { button, actions, row } from './controls.js'
export const title = (name, html) => {
  $('tooltip').hidden = true
  $('title').textContent = name
  $('content').innerHTML = html
  $('content').className = name.includes('通關') ? 'celebrate' : ''
  if (!$('modal').open) $('modal').showModal()
  $('modal').scrollTop = 0
}
export function menu() {
  return pages.map((id, i) => button(id, icon(id) + txt.nav[i])).join('')
}
const batches = ['1', '5', '10', '100', 'max']
export function setup() {
  $('logo').innerHTML = icon('tree')
  document.querySelector('nav').innerHTML = menu()
  $('upIcon').innerHTML = icon('up')
  $('shopIcon').innerHTML = icon('shop')
  $('batch').innerHTML = batches
    .map((k) => button('batch:' + k, k === 'max' ? k : k + 'x'))
    .join('')
  $('grid').innerHTML = ups
    .map(
      (u) =>
        `<button hidden class="upgrade" data-act="up:${u.id}" aria-label="${u.name}"></button>`,
    )
    .join('')
  $('items').innerHTML = eq
    .map(
      (e) =>
        `<div hidden class="item"><button class="buy" data-act="buy:${e.id}"></button><button class="info" data-act="info:${e.id}" aria-label="${e.name}資訊">i</button></div>`,
    )
    .join('')
  tab('shop')
}
export function tab(id) {
  document.querySelector('aside').dataset.tab = id
  document
    .querySelectorAll('button[data-tab]')
    .forEach((el) => el.classList.toggle('selected', el.dataset.tab === id))
}
function html(el, value) {
  if (el._last !== value) {
    el.innerHTML = value
    el._last = value
  }
}
function number(id, x, s, floor = false) {
  const el = $(id)
  const text = format(x, s.settings.format, floor)
  if (el.textContent !== text) el.textContent = text
  el.dataset.full = format(x, 'full', floor)
}
export function hint(g) {
  const s = g.s
  if (!s.settings.tutorial) return -1
  const choices = [
    !s.life.clicks && !s.n.doll,
    quote(s, eq[0], '1').qty && !s.n.doll,
    s.n.doll,
    ups.some((u) => available(s, u)),
    s.gold.visible,
    prestige(s).ready,
  ]
  return [4, 5, 0, 1, 2, 3].find((i) => choices[i] && !s.tips.includes(i)) ?? -1
}
function available(s, u) {
  return (!u.equipment || s.n[u.equipment]) && s.u[u.id] < 10 && s.cash.gte(upgradeCost(s, u))
}
export function render(g) {
  const s = g.s,
    o = s.settings,
    r = g.r,
    fmt = (x) => format(x, o.format)
  document.body.classList.toggle('reduced', o.reduced)
  document.body.classList.toggle('golden', !!(s.completed || s.legacyCompleted) && o.golden)
  number('cash', s.cash, s, true)
  number('auto', r.auto, s)
  number('tap', clickValue(s, r), s)
  $('combo').hidden = !(s.build.speed || s.build.chorus)
  $('combo').textContent =
    (s.build.speed
      ? '連擊 ' +
        s.combo +
        ' · +' +
        s.combo * s.build.speed +
        '% ' +
        (s.combo === 50 && s.build.rhythm ? '致命節奏 ×1.5' : '')
      : '') + (s.build.chorus ? ' ✦ ' + s.charge + '/100' : '')
  $('mutation').hidden = !s.mutation
  if (s.mutation) {
    const m = mutations[s.mutation]
    $('mutation').textContent = m[3]
    $('mutation').title = m[0]
  }
  number('avg', g.average(), s)
  $('cash').classList.toggle('long', $('cash').textContent.length > 3)
  $('cash').style.fontSize = $('cash').textContent.length > 12 ? 'clamp(14px,4cqw,36px)' : ''
  const p = prestige(s)
  html($('level'), icon('prestige') + ' 轉生 Lv.' + s.level)
  $('fill').style.width = (p.count / 110) * 100 + '%'
  html(
    $('meter'),
    p.ready
      ? (p.gain === p.cap ? '本輪已達上限' : '可轉生') + ' +' + p.gain
      : p.count === 110
        ? '尚缺 ' + fmt(p.missing)
        : '升級進度 ' + p.count + ' / 110',
  )
  const remaining = s.history.length - spent(s.build),
    remind = remaining > 0 && spent(s.build) < 72
  for (const el of document.querySelectorAll('[data-act="prestige"]')) {
    if (el.closest('nav')) el.dataset.points = remind ? String(remaining) : ''
    el.classList.toggle('ready', p.ready)
    if (el.id === 'rebirth' || el.closest('#tabs'))
      html(el, (p.ready ? '轉生 +' + p.gain : '轉生') + (remind ? ' · ' + remaining + '點' : ''))
  }
  html(
    $('buffs'),
    Object.entries(s.buffs)
      .map(
        ([id, t]) =>
          '<small>' +
          (rewards.find((e) => e.id === id)?.name ?? (id === 'start' ? '快速起步' : '精神飽滿')) +
          ' ' +
          Math.ceil(t / 1000) +
          's</small>',
      )
      .join(''),
  )
  $('hero').classList.toggle('boost', Object.keys(s.buffs).length > 0)
  for (const key of ['gold', 'bat']) {
    const el = $(key),
      v = s[key]
    el.hidden = !v.visible
    if (v.visible) {
      const x = key === 'bat' ? Number(v.x > 0.5) : v.x,
        y = key === 'bat' ? Number(v.y > 0.5) : v.y
      el.style.left = 4 + x * ($('stage').clientWidth - el.offsetWidth - 8) + 'px'
      el.style.top = 4 + y * ($('stage').clientHeight * 0.85 - el.offsetHeight - 8) + 'px'
    }
  }
  const h = hint(g)
  $('hint').hidden = h < 0
  if (h >= 0) {
    html($('tip'), txt.tips[h])
    $('tip').dataset.index = h
  }
  html($('upCount'), p.count + ' / 110')
  html($('owned'), '持有 ' + Object.values(s.n).reduce((a, b) => a + b, 0) + ' 個')
  const solo = !s.n.doll
  $('grid').classList.toggle('solo', solo)
  ups.forEach((u, i) => {
    const el = $('grid').children[i],
      l = s.u[u.id]
    el.hidden = !!u.equipment && !s.n[u.equipment]
    if (el.hidden) return
    el.className = 'upgrade ' + (l === 10 ? 'max' : available(s, u) ? 'afford' : 'locked')
    html(
      el,
      image(u, s) +
        (solo
          ? `<div>${u.name}<br><small>Lv.${l} · 提升點擊收益</small></div><b>${l === 10 ? 'MAX' : fmt(upgradeCost(s, u)) + ' Padoru'}</b>`
          : '<small>' + (l === 10 ? 'MAX' : l) + '</small>'),
    )
  })
  for (const [i, el] of [...$('batch').children].entries())
    el.classList.toggle('selected', o.batch === batches[i])
  let last
  eq.forEach((e, i) => {
    const el = $('items').children[i]
    el.hidden = !g.open(e)
    if (el.hidden) return
    last = e
    const q = quote(s, e)
    // Only recompute a purchase preview when output or the affordable batch changes.
    if (el._rates !== r || el._qty !== q.qty) {
      el._rates = r
      el._qty = q.qty
      el._drop = null
      if (q.qty && s.build.digits) {
        const after = rates({ ...s, n: { ...s.n, [e.id]: s.n[e.id] + q.qty } }).auto
        if (after.lt(r.auto)) el._drop = after.minus(r.auto)
      }
    }
    const cost =
      o.batch === 'max'
        ? '可購買 ' + q.qty + ' 個'
        : fmt(q.display) + ' Padoru' + (q.partial ? ' · 可買 ' + q.qty + ' 個' : '')
    el.className = 'item ' + (q.partial ? 'partial' : q.qty ? 'afford' : '')
    const btn = el.firstElementChild
    btn.disabled = !q.qty
    btn.title = format(q.display, 'full') + ' Padoru'
    html(
      btn,
      `<div class="art">${image(e, s)}</div><div class="details"><span>${e.name}</span><span class="price"><i class="coin"></i>${cost}</span><small>每秒生產 ${fmt(r.parts[e.id])}${el._drop ? '<span class="loss">購買後 ' + fmt(el._drop) + '/s</span>' : ''}</small></div><strong>${s.n[e.id]}</strong>`,
    )
  })
  html($('shopFoot'), last === eq.at(-1) ? '' : '🔒 購買 1 個' + last.name + ' 解鎖下一種設備')
}
export function info(g, item) {
  const s = g.s,
    r = g.r,
    e = item,
    fmt = (v) => format(v, s.settings.format)
  let content = '<h3>' + e.name + '</h3><p>' + txt.flavor[e.id] + '</p>'
  if (e.prices) {
    const l = s.u[e.id]
    const effect = (i) =>
      e.id === 'glove'
        ? e.effects[i] + ' + 每秒產量的 ' + (i * Number(gloveRatio(s)) * 100).toFixed(1) + '%'
        : upgradeFactor(s, equipment[e.equipment], i) + ' 倍'
    return (
      content +
      row('影響對象', e.equipment ? equipment[e.equipment].name + '的每秒產量' : '每次點擊收益') +
      row('目前等級', l + ' / 10') +
      row('目前效果', effect(l)) +
      (l === 10
        ? '已滿級'
        : row('下一級', effect(l + 1)) + row('價格', fmt(upgradeCost(s, e)) + ' Padoru'))
    )
  }
  const n = s.n[e.id],
    l = s.u[related[e.id].id],
    q = quote(s, e)
  const mult = r.mult
    .times(s.buffs.start ? 3 : 1)
    .times(s.buffs.rested ? 2 : 1)
    .times(s.buffs.all ? rewards.find((x) => x.id === 'all').factor : 1)
    .times(s.buffs.cat && s.target === e.id ? rewards.find((x) => x.id === 'cat').factor : 1)
  const gain = rates({ ...s, n: { ...s.n, [e.id]: n + q.qty } }).auto.minus(r.auto)
  return (
    content +
    row(
      '每個每秒',
      fmt(n ? r.parts[e.id].div(n) : rates({ ...s, n: { ...s.n, [e.id]: 1 } }).parts[e.id]),
    ) +
    row(
      '產量占比',
      r.auto.isZero() ? '0%' : r.parts[e.id].times(100).div(r.auto).toFixed(2) + '%',
    ) +
    row('升級 × 里程碑', upgradeFactor(s, e, l) + ' × ' + milestoneFactor(s, n)) +
    row('轉生 × 成就 × 限時', r.t + ' × ' + r.a + ' × ' + mult.div(r.mult)) +
    row('下一里程碑', B.milestones.find(([k]) => k > n)?.[0] ?? '已達最高') +
    row('實購數量 / 費用', q.qty + ' / ' + fmt(q.cost)) +
    row(
      '全體每秒產量變化',
      gain.lt(0) ? '<span style="color:#ff8392">' + fmt(gain) + '</span>' : fmt(gain),
    ) +
    row('預估回本', gain.gt(0) ? fmt(q.cost.div(gain)) + ' 秒' : '—')
  )
}
export function stats(g) {
  const s = g.s,
    f = (x) => format(x, s.settings.format)
  const lines = [
    ['income', '取得 Padoru'],
    ['spent', '累計消費'],
    ['clicks', '有效點擊'],
    ['taps', '點擊收益'],
    ['maxCps', '最高每秒點擊'],
    ['production', '設備收益（含離線）'],
    ['peak', '最高常態每秒產量'],
    ['prizes', '事件收益'],
    ['offline', '離線時間', time],
    ['away', '離線收益'],
    ['active', '主動遊玩', time],
    ['shown', '黃金出現'],
    ['caught', '成功採集'],
    ['missed', '錯過'],
  ]
  return (
    ((s.completed || s.legacyCompleted) && s.settings.golden ? '<h3>🏆 Padoru 收藏大師</h3>' : '') +
    row('開始遊戲', date(s.start)) +
    row('經過時間', time(s.wall - s.start)) +
    row('當前餘額', f(s.cash.floor())) +
    row(
      '持有設備',
      Object.values(s.n).reduce((a, b) => a + b, 0),
    ) +
    row('統計項目', '本輪 ／ 生涯') +
    lines.map(([k, n, fn = f]) => row(n, fn(s.round[k]) + ' ／ ' + fn(s.life[k]))).join('') +
    row('轉生次數 / 等級', s.history.length + ' / ' + s.level) +
    row('轉生倍率', g.r.t + '×') +
    row('剩餘進度', f(s.bank)) +
    row(
      '最快輪迴',
      s.history.length ? time(s.history.reduce((m, h) => Math.min(m, h.duration), Infinity)) : '—',
    ) +
    row(
      '成就完成度 / 加成',
      ((100 * Object.keys(s.badges).length) / goals.length).toFixed(1) +
        '% / +' +
        Object.keys(s.badges).length +
        '%',
    ) +
    row('首次通關', date(s.win?.at)) +
    (s.win ? winStats(s) : '') +
    (s.legacyCompleted ? row('首版全成就', date(s.legacyCompleted)) : '') +
    row('全成就', date(s.completed)) +
    skillStats(s) +
    actions(button('history', '歷次轉生'), button('purchased', '本輪升級'))
  )
}
export function winStats(s) {
  return (
    row('通關耗時', time(s.win.elapsed)) +
    row('主動遊玩', time(s.win.active)) +
    row('轉生次數', s.win.count) +
    row('生涯產量', format(s.win.income, s.settings.format))
  )
}
export function prestigeView(g) {
  const p = prestige(g.s),
    s = g.s,
    fmt = (x) => format(x, s.settings.format)
  return (
    '<p>升滿 110 級並可取得至少 1 級後才能轉生。每次取得 1 點技能點，剩餘進度全數保留。</p>' +
    row('單次升級上限', p.cap + ' 級') +
    row(
      '基礎／非終極／終極',
      s.win
        ? '8 ／ +' +
            (summary(s.build).unlocked - summary(s.build).ultimate) +
            ' ／ +' +
            3 * summary(s.build).ultimate
        : '8 級 · 通關後突破',
    ) +
    row('升級進度', p.count + ' / 110') +
    row('本輪產量', fmt(s.round.income)) +
    row('上輪保留', fmt(s.bank)) +
    row('轉生等級', s.level + ' → ' + (s.level + p.gain) + ' （+' + p.gain + '）') +
    row(
      '轉生倍率（沿用配置）',
      g.r.t + '× → ' + prestigeFactor(s, s.level + p.gain, s.history.length + 1) + '×',
    ) +
    row('結算後保留', fmt(p.rest)) +
    (p.gain === p.cap ? '<h3>已達單次上限</h3>' : !p.gain ? row('尚缺產量', fmt(p.missing)) : '') +
    '<p>確認後將重置餘額、設備、升級、里程碑與限時增益。</p>'
  )
}
export function badges(g, filter, category, selected) {
  const s = g.s,
    num = Object.keys(s.badges).length
  const visible = goals.filter(
    (a) =>
      (!category || a.category === category) &&
      [true, !!s.badges[a.id], !s.badges[a.id], a.hidden][filter],
  )
  const item = goals.find((a) => a.id === selected),
    done = item && s.badges[item.id]
  const desc = !item
    ? '選取圖示查看成就詳情'
    : !done && item.hidden
      ? '？ 隱藏成就'
      : item.name +
        ' · ' +
        item.description +
        '<br>' +
        (done ? date(done) : format(progress(s, item, g.r)) + ' / ' + format(item.goal))
  return (
    row(
      '已解鎖 ' + num + ' / ' + goals.length,
      ((100 * num) / goals.length).toFixed(1) + '% · 永久產量 +' + num + '%',
    ) +
    `<div class="track"><div style="width:${(100 * num) / goals.length}%"></div></div>` +
    actions(
      ...['全部', '已取得', '未取得', '隱藏成就'].map((n, i) =>
        button('filter:' + i, n, i === filter ? 'selected' : ''),
      ),
    ) +
    '<select aria-label="成就分類" id="category">' +
    ['', ...new Set(goals.map((x) => x.category))]
      .map(
        (n) =>
          `<option value="${n}" ${n === category ? 'selected' : ''}>${n || '全部分類'}</option>`,
      )
      .join('') +
    '</select>' +
    '<p class="badgeDetail">' +
    desc +
    '</p><div class="badges">' +
    visible
      .map((a) => {
        const got = s.badges[a.id],
          hide = !got && a.hidden
        const percent = got
          ? 100
          : hide
            ? 0
            : Math.min(100, (+progress(s, a, g.r) / Number(a.goal)) * 100)
        const art = ['👆', '🪙', '⚡', '🎁', '⭐', '♻', '🔔', '🦇', '🎄'][
          [...new Set(goals.map((x) => x.kind))].indexOf(a.kind)
        ]
        return button(
          'badge:' + a.id,
          '<i>' +
            (hide ? '？' : art) +
            '</i>' +
            (hide ? '隱藏成就' : a.name) +
            (hide ? '' : `<div class="track"><div style="width:${percent}%"></div></div>`),
          got ? '' : 'unearned',
        )
      })
      .join('') +
    '</div>'
  )
}
export function options(s) {
  const names = {
    master: '主音量',
    click: '點擊音量',
    ui: '介面音量',
    badge: '成就音量',
    mute: '全部靜音',
    sound: '點擊音效模式',
    badgeSound: '成就音效',
    animation: '背景動畫',
    snow: '飄雪效果',
    particles: '點擊粒子',
    float: '收益浮動文字',
    reduced: '減少動態效果',
    format: '數字顯示',
    notices: '成就通知',
    offline: '離線收益通知',
    golden: '金色外觀與稱號',
  }
  const choices = {
    sound: { limit: '最多四個', all: '完全重疊', restart: '重新播放' },
    format: { zh: '中文大數', aa: '字母序列（AA 制）', sci: '科學記號', full: '完整數字' },
  }
  return (
    Object.keys(names)
      .filter((k) => k !== 'golden' || s.completed || s.legacyCompleted)
      .map((k) => {
        const v = s.settings[k]
        return (
          `<label class="row">${names[k]}` +
          (choices[k]
            ? `<select data-opt="${k}">` +
              Object.entries(choices[k])
                .map(
                  ([id, n]) => `<option value="${id}" ${v === id ? 'selected' : ''}>${n}</option>`,
                )
                .join('') +
              '</select>'
            : typeof v === 'number'
              ? `<output>${v}%</output><input type="range" data-opt="${k}" value="${v}">`
              : `<input type="checkbox" data-opt="${k}" ${v ? 'checked' : ''}>`) +
          '</label>'
        )
      })
      .join('') +
    actions(
      button('full', '全螢幕'),
      button('teach', '重新查看教學'),
      button('defaults', '恢復預設設定'),
    ) +
    row('Rluo Padoru Clicker', 'v1.0.0')
  )
}
