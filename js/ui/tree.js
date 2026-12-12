import { skillText } from '../core/data.js'
import {
  nodes,
  branches,
  byId,
  ready,
  spent,
  summary,
  matching,
  nightClock,
  inherited,
  mutations,
} from '../core/skills.js'
import { format, time, date } from '../utils/format.js'
import { icon } from './art.js'
import { button, actions, row } from './controls.js'

const text = (id) => skillText[id]
const name = (id) => text(id).name
const art = (id) => `<img src="./assets/skills/${id}.svg" alt="">`
const escape = (t) =>
  t
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const guides = [
  '每次轉生獲得 1 點。選取節點查看效果，前置投入 1 點即可往下解鎖。任一路線可通往終極技能。',
  '轉生後可免費洗點、套用預設或反覆調整。開始新輪迴後只能加點，剩餘點數繼續保留。',
  '聖誕異變每輪抽選一次，效果持續到下次轉生。點擊主畫面異變圖示可查看效果。',
]
export const treeState = () => ({
  id: '',
  branch: null,
  map: false,
  confirm: false,
  presets: false,
})
function graph(b, points, ui) {
  const single = ui.branch !== null
  let wires = '',
    buttons = ''
  for (const [j, branch] of branches.entries()) {
    if (single && j !== ui.branch) continue
    const angle = (j * Math.PI) / 3
    const coords = branch.ids.map((_, i) => {
      if (single)
        return [
          [50, 83],
          [27, 60],
          [27, 35],
          [73, 60],
          [73, 35],
          [50, 12],
        ][i]
      const r = [14, 23, 33, 23, 33, 42.8][i],
        d = [0, -6, -9, 6, 9, 0][i]
      return [
        50 + r * Math.sin(angle) + d * Math.cos(angle),
        50 - r * Math.cos(angle) + d * Math.sin(angle),
      ]
    })
    branch.ids.forEach((id, i) => {
      const [x, y] = coords[i],
        n = byId[id],
        full = b[id] === n.max,
        locked = !ready(b, n),
        can = !locked && !full && points >= n.cost
      for (const from of n.requires.length ? n.requires : single ? [] : ['']) {
        const [a, c] = from ? coords[branch.ids.indexOf(from)] : [50, 50]
        wires += `<line x1="${a}" y1="${c}" x2="${x}" y2="${y}" stroke="${b[id] && (!from || b[from]) ? branch.color : '#465577'}" stroke-width=".55"/>`
      }
      buttons += `<button data-act="node:${id}" title="${name(id)}" aria-label="${name(id)} ${b[id]}/${n.max}" aria-pressed="${ui.id === id}" class="node n${i} ${locked ? 'dim' : full ? 'capped' : can ? 'can' : ''}" style="left:${x}%;top:${y}%;--branch:${branch.color}"><span>${art(id)}</span><i>${locked ? '🔒' : full ? '✓' : b[id] + '/' + n.max}</i>${single ? '<small>' + name(id) + '</small>' : ''}</button>`
    })
  }
  return `<div class="skyMap ${single ? 'one' : ''}"><div class="orbit"><svg viewBox="0 0 100 100">${wires}</svg>${single ? '' : '<div class="coreTree ' + (spent(b) === 72 ? 'complete' : '') + '">' + icon('tree') + '</div>'}${buttons}</div></div>`
}
export function dynamic(s, id) {
  const b = s.draft ?? s.build,
    total = Object.values(s.n).reduce((a, c) => a + c, 0),
    night = nightClock(s.wall)
  const next = Math.min(byId[id].max, b[id] + 1)
  switch (id) {
    case 'encore':
      return '累計 ' + s.history.length + ' 次 · 產量 +' + 2 * s.history.length + '%'
    case 'overtime':
      return '持有 ' + total + ' 個 · 產量 +' + Math.min(100, total / 20) + '%'
    case 'digits':
      return (
        '符合條件的設備 ' + Object.values(s.n).filter((n) => matching(s, n)).length + ' / 10 種'
      )
    case 'holiday':
      return '單次上限 ' + 24 * (1 + b.holiday) + ' → ' + 24 * (1 + next) + ' 小時'
    case 'legacy':
      return (
        '按目前等級預估開局取得 ' + format(inherited(s, { ...b, legacy: next }), s.settings.format)
      )
    case 'night':
      return '台灣時間 · ' + (night.night ? '夜間' : '日間') + '，' + time(night.left) + ' 後切換'
    case 'mutation':
      return Object.values(mutations)
        .map((m) => m[3] + m[0] + ' · ' + m[1])
        .join('<br>')
    case 'chorus':
      return '目前累積 ' + s.charge + ' / 100'
    default:
      return ''
  }
}
function detail(s, ui, b, points) {
  const id = ui.id,
    n = byId[id]
  if (!n)
    return (
      '<h3>聖誕樹</h3><p>選取技能查看效果與前置條件。每系可投入 12 點。</p>' +
      branches
        .map(
          (branch, j) =>
            `<button class="branchLine" data-act="branch:${j}" style="color:${branch.color}">${branch.name}　${summary(b).levels[j]} / 12　›</button>`,
        )
        .join('')
    )
  const m = text(id),
    full = b[id] === n.max,
    ok = ready(b, n)
  const cost = full
    ? '已滿級'
    : !ok
      ? '前置尚未解鎖'
      : points < n.cost
        ? '還差 ' + (n.cost - points) + ' 點'
        : button('invest:' + id, (b[id] ? '升級' : '解鎖') + ' · ' + n.cost + ' 點', 'primary')
  return (
    `<h3 style="color:${branches[n.branch].color}">${art(id)}${m.name}</h3><small>${branches[n.branch].name} · ${['基礎', '進階', '特殊', '進階', '特殊', '終極'][n.i]}　Lv.${b[id]} / ${n.max}</small><blockquote>${m.flavor}</blockquote><p>${m.effect}</p><b id="dynamic">${dynamic(s, id)}</b>` +
    row('消耗', n.cost + ' 點' + (n.max > 1 ? '／級' : '')) +
    row('前置', n.requires.map((k) => (b[k] ? '✓ ' : '') + name(k)).join(' 或 ') || '無') +
    row('單次轉生上限', '+' + n.cost + (s.win ? ' 級' : ' 級（通關後生效）')) +
    (ui.confirm
      ? '<p>確定花費 3 點解鎖終極技能？</p>' +
        actions(button('node:' + id, '取消'), button('unlock:' + id, '確認解鎖', 'red'))
      : actions(cost, button('overview', '返回總覽')))
  )
}
function presets(s, b) {
  return (
    '<h3>配置預設</h3>' +
    s.presets
      .map(
        (p, i) =>
          `<div class="preset"><input aria-label="預設 ${i + 1}" id="slot${i}" maxlength="24" value="${escape(p?.name || '配置 ' + (i + 1))}">${button('storeBuild:' + i, p ? '覆寫' : '儲存')}${p ? '<small>' + spent(p.build) + ' 點</small>' + (s.draft && spent(p.build) <= s.history.length ? button('useBuild:' + i, '套用') : '') : ''}</div>`,
      )
      .join('') +
    '<p>儲存目前配置（' +
    spent(b) +
    ' 點）。轉生配點時可套用。</p>' +
    button('preset', '返回技能樹')
  )
}
export function tree(s, ui) {
  const b = s.draft ?? s.build,
    m = summary(b),
    points = s.history.length - spent(b)
  const intro =
    s.draft && s.settings.tutorial
      ? [6, 7]
          .filter((i) => !s.tips.includes(i) && (i === 6 || spent(s.build) > 0))
          .map(
            (i) => '<p class="guide">' + guides[i - 6] + button('dismiss:' + i, '知道了') + '</p>',
          )
          .join('')
      : ''
  const bar = actions(
    ...(s.draft
      ? [
          button('resetSkills', '免費洗點'),
          button(
            'startRound',
            s.resetDraft || spent(b) !== spent(s.build) ? '確認開始新輪迴' : '直接開始',
            'primary',
          ),
        ]
      : [button('prestige', '轉生資訊')]),
    button('preset', '配置預設'),
    ...(s.draft ? [button('save', '存檔')] : []),
  )
  const status = `<div class="treeStatus"><b>可用 ${points} 點</b>　${m.full === 36 ? '全部技能已達滿級' : '已解鎖 ' + m.unlocked + ' / 36'}　上限 ${s.win ? 8 + m.bonus : 8} 級</div>`
  if (ui.presets) return status + presets(s, b)
  const cards = branches
    .map(
      (br, i) =>
        `<button style="color:${br.color}" data-act="branch:${i}">${art(br.ids[0])}${br.name}<br>${m.levels[i]} / 12</button>`,
    )
    .join('')
  const focus = ui.branch !== null
  return (
    status +
    bar +
    intro +
    `<div class="skillLayout ${focus || ui.map ? 'expanded' : ''}"><div class="branchCards">${cards}${button('map', '完整技能樹')}</div>
 <div class="graphWrap">${focus || ui.map ? button('overview', '‹ 六系總覽') + (focus ? '　' + branches[ui.branch].name + ' · ' + m.levels[ui.branch] + ' / 12' : '') : ''}${graph(b, points, ui)}</div>
 <section class="skillDetail ${ui.id ? 'chosen' : ''}">${detail(s, ui, b, points)}</section></div>`
  )
}
export function reveal(s) {
  const [name, desc, quote, pic] = mutations[s.mutation]
  return `<div class="reveal"><div>${pic}</div><h2>${name}</h2><p>${quote}</p><strong>${desc}</strong><p>效果持續至下次轉生</p>${s.phase === 'reveal' ? (!s.tips.includes(8) && s.settings.tutorial ? '<p>' + guides[2] + '</p>' : '') + actions(button('begin', '開始遊戲', 'primary'), button('save', '存檔')) : button('close', '知道了')}</div>`
}
export function skillStats(s) {
  const m = summary(s.build),
    r = s.records,
    f = (x) => format(x, s.settings.format)
  return (
    '<h3>轉生技能</h3>' +
    row(
      '取得／投入／剩餘',
      [s.history.length, spent(s.build), s.history.length - spent(s.build)].join(' ／ '),
    ) +
    row('解鎖／滿級／終極', m.unlocked + '/36 · ' + m.full + '/36 · ' + m.ultimate + '/6') +
    row('洗點次數', r.resets) +
    row('首次全滿', date(s.mastery?.at)) +
    (s.mastery
      ? row('耗時／主動遊玩', time(s.mastery.elapsed) + ' ／ ' + time(s.mastery.active)) +
        row('全滿時轉生', s.mastery.count + ' 次 · Lv.' + s.mastery.level)
      : '') +
    row('最高連擊／暴擊次數', r.combo + ' ／ ' + r.crits) +
    row('爆發次數／最高收益', r.bursts + ' ／ ' + f(r.peak)) +
    row('回歸次數／禮物收益', r.gifts + ' ／ ' + f(r.gift)) +
    row('普通／高級／豪華／黃金罐頭', r.cans.join(' ／ ')) +
    row('罐頭收益', f(r.food)) +
    row('額外獎勵次數', r.doubles) +
    row('蝙蝠採集／延長段數', r.bats + ' ／ ' + r.extensions) +
    row('累計繼承', f(r.legacy)) +
    Object.entries(mutations)
      .map(([k, v]) => row(v[0], r.mutations[k] + ' 次'))
      .join('')
  )
}
export function historySkills(h, i) {
  if (!h.opening) return '<p>舊版紀錄，無技能資料</p>'
  return (
    row('本輪異變', mutations[h.mutation]?.[0] || '無') +
    row('開局遺產', format(h.inheritance)) +
    row('洗點／上限／取得點數', (h.washed ? '是' : '否') + ' ／ ' + h.cap + ' ／ +1') +
    ['opening', 'ending']
      .map(
        (k, j) =>
          '<h3>' +
          (j ? '結束' : '開局') +
          '配置</h3>' +
          nodes
            .filter((n) => h[k][n.id])
            .map((n) => name(n.id) + ' Lv.' + h[k][n.id])
            .join('、') +
          actions(
            ...[0, 1, 2].map((slot) =>
              button('historyBuild:' + i + '-' + k + '-' + slot, '存至預設 ' + (slot + 1)),
            ),
          ),
      )
      .join('')
  )
}
export function pinch(container) {
  const orbit = container?.querySelector('.orbit')
  if (!orbit) return
  const touches = new Map()
  let scale = 1,
    start = 0,
    ox = 0,
    oy = 0,
    moved = false
  container.addEventListener(
    'click',
    (e) => {
      if (moved && e.detail) e.stopPropagation()
    },
    true,
  )
  const distance = () => {
    const [a, b] = touches.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  container.onpointerdown = (e) => {
    if (e.pointerType === 'mouse') return
    if (!touches.size) moved = false
    touches.set(e.pointerId, e)
    if (touches.size === 2) {
      start = distance()
      moved = true
    }
  }
  container.onpointermove = (e) => {
    const prev = touches.get(e.pointerId)
    if (!prev) return
    touches.set(e.pointerId, e)
    if (touches.size === 2) {
      const d = distance()
      if (start) scale = Math.max(1, Math.min(3, (scale * d) / start))
      start = d
    } else if (scale > 1) {
      moved = true
      ox += e.x - prev.x
      oy += e.y - prev.y
    }
    const limit = ((scale - 1) * container.clientWidth) / 2
    ox = Math.max(-limit, Math.min(limit, ox))
    oy = Math.max(-limit, Math.min(limit, oy))
    orbit.style.transform = `translate(${ox}px,${oy}px) scale(${scale})`
  }
  container.onpointercancel = container.onpointerup = (e) => touches.delete(e.pointerId)
}
