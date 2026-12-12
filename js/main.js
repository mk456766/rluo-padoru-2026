import { tree, treeState, pinch, historySkills, reveal, dynamic, guides } from './ui/tree.js'
import { byId, spent, summary, offlineLimit, hour } from './core/skills.js'
import { Game, fresh } from './core/game.js'
import { txt, ups, goals, settings, equipment, upgrades } from './core/data.js'
import { prestige, clickValue } from './core/economy.js'
import { openStore, restore, encode, decode } from './storage/save.js'
import { time, date, format } from './utils/format.js'
import { sky } from './ui/art.js'
import * as audio from './audio/sound.js'
import {
  $,
  setup,
  render,
  button,
  row,
  actions,
  menu,
  title,
  info,
  stats,
  options,
  badges,
  tab,
  prestigeView,
  winStats,
} from './ui/view.js'

const lab = location.pathname.endsWith('/tools/lab/')
const namespace = 'rluo-padoru' + (lab ? '-lab' : '')
let channel
try {
  channel = new BroadcastChannel(namespace)
} catch {}
let g,
  store,
  owner = false,
  paused = true,
  busy = false,
  broken = false,
  clock = 0,
  saveTime = 0,
  saveDue = 0,
  lastStats = 0
let page = '',
  preview,
  backups = [],
  selection = '',
  filter = 0,
  category = '',
  transfer,
  lastAttempt = 0
const modal = $('modal'),
  blocked = $('blocked')
const now = () => Math.floor(performance.now())
const fmt = (x) => format(x, g.s.settings.format)
const particles = sky($('sky'), () => owner && !paused && g?.s.settings)
const queue = []
function notify(text, force = false) {
  if (!force && !g.s.settings.notices) return
  queue.push(text)
  flush()
}
function flush() {
  if (!queue.length || $('notice').childElementCount >= 3) return
  const el = document.createElement('div')
  el.textContent = queue.shift()
  $('notice').append(el)
  setTimeout(() => {
    el.remove()
    flush()
  }, 4000)
}
let ui = treeState()
function skillPage() {
  const s = g.s
  show('tree', s.draft ? '轉生配點' : '轉生技能樹', tree(s, ui))
  pinch(modal.querySelector('.skyMap'))
  if (ui.id && matchMedia('(max-width:780px)').matches)
    modal.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' })
}
function pendingPage() {
  if (!owner || !g || broken) return
  if (g.s.phase === 'draft') skillPage()
  if (g.s.phase === 'reveal') show('reveal', '聖誕異變', reveal(g.s))
}
function show(id, name, content) {
  modal.querySelector('.dialogTop button').hidden = !!(
    g?.s.phase !== 'play' && ['tree', 'reveal'].includes(id)
  )
  page = id
  title(name, content)
}
function close() {
  modal.close()
  page = ''
  preview = null
}
modal.onclose = () => {
  if (!modal.open) {
    page = ''
    preview = null
    pendingPage()
  }
}
modal.oncancel = (e) => {
  if (g?.s.phase !== 'play') e.preventDefault()
}
blocked.oncancel = (e) => e.preventDefault()
function message(text) {
  show('message', '提示', '<p id="messageText"></p>' + button('close', '知道了'))
  $('messageText').textContent = text
}
function warning(text) {
  $('warning').hidden = !text
  $('warning').innerHTML = text ? text + ' ' + button('save', '匯出存檔') : ''
}
function lost() {
  owner = false
  paused = true
  audio.stop()
  close()
  if (!blocked.open) blocked.showModal()
}
async function persist(backup, clear = false, state = g.s) {
  if (!store || !owner || (broken && state === g.s && !clear)) return false
  try {
    lastAttempt = now()
    const t = await store.save(JSON.stringify(state), backup, clear)
    saveTime = t
    warning('')
    if ($('savedAt')) $('savedAt').textContent = date(t)
    return true
  } catch (e) {
    if (e.message === '操作權已轉移') lost()
    else warning('儲存失敗，請匯出進度並檢查可用空間。')
    return false
  }
}
function advance() {
  if (!owner || busy || paused || broken || !g) return
  const t = now(),
    dt = t - clock
  clock = t
  g.advance(dt)
}
function draw() {
  if (!g || !owner || broken) return
  const s = g.s
  if (g.unlocks.length) {
    const ids = g.unlocks.splice(0)
    if (ids.length > 5) notify('🏆 解鎖 ' + ids.length + ' 項成就 · 永久產量 +' + ids.length + '%')
    else
      for (const id of ids) notify('🏆 ' + goals.find((x) => x.id === id).name + ' · 永久產量 +1%')
    audio.play('badge', s.settings)
    if (s.completed && ids.length && Object.keys(s.badges).length === goals.length)
      notify('🏆 Padoru 收藏大師 · 已解鎖金色外觀')
  }
  for (const id of g.sounds.splice(0)) audio.play(id, s.settings)
  if (g.changed) {
    saveDue ||= now() + 750
    g.changed = false
  }
  if (
    !busy &&
    !paused &&
    (g.dirty || (saveDue && now() >= saveDue) || (now() - lastAttempt >= 15000 && store))
  ) {
    g.dirty = false
    saveDue = 0
    persist()
  }
  render(g)
  if (page === 'stats' && now() - lastStats >= 1000) {
    $('content').innerHTML = stats(g)
    lastStats = now()
  }
  if (page === 'tree' && ui.id === 'night' && $('dynamic') && now() - lastStats >= 1000) {
    $('dynamic').textContent = dynamic(s, ui.id)
    lastStats = now()
  }
  if (page === 'prestige') {
    $('summary').innerHTML = prestigeView(g)
    $('confirmRebirth').disabled = !prestige(s).ready
  }
}
function welcome(away) {
  if (g.s.phase !== 'play') {
    if (!modal.open) pendingPage()
    return
  }
  if (away?.dt > 60000 && g.s.settings.offline) {
    show(
      'away',
      '🎄 歡迎回來！',
      '你離開了 ' +
        time(away.dt) +
        '。<p>在你不在的期間，阿洛大人依然努力地 Padoru。</p>' +
        (away.sleep.gt(0) || away.shift.gt(0) || away.gift.gt(0) || away.cans.some(Boolean)
          ? row('設備基礎收益', fmt(away.base))
          : '') +
        [
          ['sleep', '睡覺也要工作'],
          ['shift', '夜班津貼'],
          ['gift', '回歸禮物'],
        ]
          .map(([k, n]) => (away[k].gt(0) ? row(n, '+' + fmt(away[k])) : ''))
          .join('') +
        (away.cans.some(Boolean)
          ? row(
              '黑炭帶回 ' + away.cans.reduce((a, b) => a + b, 0) + ' 個罐頭',
              '+' + fmt(away.food),
            ) +
            away.cans
              .map((v, i) => (v ? ['普通', '高級', '豪華', '黃金'][i] + ' ×' + v : ''))
              .filter(Boolean)
              .join(' · ')
          : '') +
        row('獲得收益', fmt(away.gain) + ' Padoru') +
        (away.rested ? '<p>精神飽滿已生效 10 分鐘</p>' : '') +
        (away.dt > offlineLimit(g.s)
          ? '已達 ' + offlineLimit(g.s) / hour + ' 小時收益上限。'
          : '') +
        actions(button('close', '太棒了！', 'primary')),
    )
  }
}
function enter(next) {
  ui = treeState()
  g = next
  clock = now()
  paused = document.hidden
  broken = false
  saveDue = 0
  queue.length = 0
  $('notice').replaceChildren()
}
async function start(force = false) {
  if (busy) return
  busy = true
  try {
    if (store && !(await store.lease(force))) {
      lost()
      return
    }
    owner = true
    blocked.close()
    channel?.postMessage('claimed')
    const rows = store ? await store.rows() : []
    const main = rows.find((r) => r.slot === 'main')
    if (!main && rows.length) throw Error('找不到主要存檔')
    let saved = main?.json
    if (store) {
      const pending = sessionStorage.getItem(namespace + '-pending')
      sessionStorage.removeItem(namespace + '-pending')
      if (pending && saved) {
        const local = JSON.parse(pending)
        if (
          local.owner === store.id &&
          local.savedAt === main.time &&
          local.wall >= JSON.parse(saved).wall
        )
          saved = local.json
      }
    }
    const next = new Game(saved ? restore(saved) : fresh())
    next.s.combo = 0
    const away = main && !document.hidden ? next.resume(Date.now()) : null
    saveTime = main?.time || 0
    enter(next)
    if (!paused) await persist()
    welcome(away)
  } catch (e) {
    broken = true
    owner = true
    g = new Game()
    warning('存檔讀取失敗，原始資料已保留。')
    await saves(e.message)
  } finally {
    busy = false
    draw()
  }
}
async function pause() {
  if (!owner || paused || broken || busy) return
  advance()
  paused = true
  audio.stop()
  g.resetStreak()
  await persist()
}
async function resume() {
  if (!paused || !owner || broken || busy) return
  if (store && !(await store.lease())) return lost()
  if (!paused || !owner || document.hidden) return
  const away = g.resume(Date.now())
  clock = now()
  paused = false
  draw()
  welcome(away)
}
document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()))
window.addEventListener('pagehide', () => {
  pause()
  if (owner && store) {
    if (g && !broken && !busy) {
      try {
        sessionStorage.setItem(
          namespace + '-pending',
          JSON.stringify({
            owner: store.id,
            savedAt: saveTime,
            wall: g.s.wall,
            json: JSON.stringify(g.s),
          }),
        )
      } catch {}
    }
    store.release()
  }
  owner = false
})
window.addEventListener('pageshow', (e) => {
  if (e.persisted) start()
})
if (channel)
  channel.onmessage = async ({ data }) => {
    if (data === 'transfer' && owner && store && !busy) {
      await pause()
      await store.release()
      lost()
      channel.postMessage('free')
    }
    if (data === 'free' && transfer) {
      clearTimeout(transfer)
      transfer = null
      start(true)
    }
    if (data === 'claimed' && owner && store && !(await store.lease())) lost()
  }
$('take').onclick = () => {
  if (transfer) return
  transfer = setTimeout(() => {
    transfer = null
    start(true)
  }, 700)
  channel?.postMessage('transfer')
}
setInterval(async () => {
  if (store && owner && !paused && !busy) {
    try {
      if (!(await store.lease())) lost()
    } catch {
      warning('無法更新儲存狀態，請匯出進度。')
    }
  }
}, 3000)
function backup(name) {
  return { name, json: JSON.stringify(g.s) }
}
async function replace(next, name, clear = false) {
  if (busy || !owner) return false
  const before = name && !clear && !broken ? backup(name) : null
  busy = true
  try {
    if (store) {
      const ok = await persist(before, clear, next.s)
      if (!ok) {
        if (owner) message('儲存失敗，未取代進度。')
        return false
      }
    } else if (!clear && name === 'import') {
      message('無法建立匯入前備份，原進度已保留。')
      return false
    }
    close()
    enter(next)
    return true
  } finally {
    busy = false
  }
}
async function saves(error = '') {
  const rows = store ? await store.rows().catch(() => []) : []
  backups = []
  const labels = { hour: '每小時', day: '每日', rebirth: '轉生前', import: '匯入前' }
  let list = ''
  for (const slot of rows) {
    if (slot.slot === 'main') continue
    try {
      const s = restore(slot.json)
      list += button(
        'backup:' + backups.length,
        (labels[slot.slot.replace(/\d/g, '')] || '備份') +
          ' · ' +
          date(slot.time) +
          ' · Lv.' +
          s.level +
          ' · ' +
          format(s.life.income) +
          ' Padoru',
      )
      backups.push(s)
    } catch {}
  }
  const msg = error
    ? (error.includes('新版') ? '請更新遊戲，存檔來自較新版。' : '無法載入主要存檔。') +
      (list ? '可選擇下方最新有效備份。' : '請匯入外部存檔。')
    : ''
  show(
    'save',
    '存檔管理',
    msg +
      (broken
        ? ''
        : row('上次儲存', '<span id="savedAt">' + date(saveTime) + '</span>') +
          actions(
            button('manual', '立即儲存'),
            button('export', '產生存檔碼'),
            button('download', '下載 .txt'),
          )) +
      '<textarea id="code" aria-label="存檔碼" placeholder="貼上 Base64 存檔碼"></textarea>' +
      actions(button('copy', '複製存檔碼'), button('import', '預覽匯入', 'primary')) +
      '<input id="upload" type="file" accept=".txt,text/plain"><h3>本機備份</h3><p>清除網站資料會一併刪除所有本機備份。</p>' +
      actions(list || '尚無備份') +
      actions(button('delete', '刪除遊戲進度', 'danger')),
  )
}
function previewSave(s) {
  preview = s
  const test = new Game(restore(JSON.stringify(s)))
  const away = test.resume(Date.now())
  show(
    'preview',
    '確認匯入存檔',
    row('儲存日期', date(s.wall)) +
      row('轉生等級', s.level) +
      row('生涯產量', fmt(s.life.income)) +
      row('已取得成就', Object.keys(s.badges).length + ' / ' + goals.length) +
      row('預計離線收益', fmt(away.gain)) +
      '<p>匯入後將覆蓋目前遊戲進度。</p>' +
      actions(button('save', '取消'), button('confirmImport', '確認匯入', 'red')),
  )
}
function badgePage() {
  const top = page === 'badges' ? modal.scrollTop : 0
  show('badges', '🏆 成就收藏', badges(g, filter, category, selection))
  modal.scrollTop = top
}
async function act(action) {
  if (!owner || busy || (paused && !broken)) return
  const [key, id] = action.split(':')
  if (
    broken &&
    !['save', 'import', 'backup', 'confirmImport', 'delete', 'erase', 'reset', 'close'].includes(
      key,
    )
  )
    return
  advance()
  const s = g.s,
    o = s.settings
  g.input()
  switch (key) {
    case 'tree':
      ui = treeState()
      skillPage()
      break
    case 'overview':
    case 'branch':
    case 'map':
      ui = treeState()
      if (key === 'branch') ui.branch = Number(id)
      ui.map = key === 'map'
      skillPage()
      break
    case 'node':
      ui.id = id
      ui.confirm = false
      skillPage()
      break
    case 'dismiss':
      s.tips.push(Number(id))
      g.dirty = true
      skillPage()
      break
    case 'invest':
    case 'unlock':
      if (key === 'invest' && byId[id].cost === 3) ui.confirm = true
      else if (key === 'invest' || (ui.confirm && ui.id === id)) {
        g.invest(id)
        ui.confirm = false
      }
      skillPage()
      break
    case 'resetSkills':
      g.configure()
      ui = treeState()
      skillPage()
      break
    case 'preset':
      ui.presets = !ui.presets
      skillPage()
      break
    case 'storeBuild':
      s.presets[id] = {
        name:
          $('slot' + id)
            .value.trim()
            .slice(0, 24) || '配置 ' + (+id + 1),
        build: { ...(s.draft ?? s.build) },
      }
      g.dirty = true
      skillPage()
      break
    case 'historyBuild': {
      const [i, field, slot] = id.split('-')
      const build = s.history[i][field]
      if (build && (!s.presets[slot] || window.confirm('覆寫預設 ' + (+slot + 1) + '？'))) {
        s.presets[slot] = {
          name: '第 ' + (+i + 1) + ' 輪' + (field === 'opening' ? '開局' : '結束'),
          build: { ...build },
        }
        g.dirty = true
        message('已儲存至預設 ' + (+slot + 1))
      }
      break
    }
    case 'useBuild':
      if (g.configure(s.presets[id].build)) {
        ui = treeState()
        skillPage()
      }
      break
    case 'startRound':
    case 'begin': {
      const next = new Game(restore(JSON.stringify(s)))
      if (key === 'startRound') {
        if (o.tutorial)
          for (const i of spent(s.build) ? [6, 7] : [6])
            if (!next.s.tips.includes(i)) next.s.tips.push(i)
        if (!next.commitBuild()) break
      } else {
        if (!next.beginRound()) break
        if (o.tutorial && !next.s.tips.includes(8)) next.s.tips.push(8)
      }
      if (await replace(next, null)) pendingPage()
      break
    }
    case 'mutation':
      show('mutation', '聖誕異變', reveal(s))
      break
    case 'close':
      close()
      pendingPage()
      break
    case 'menu':
      show('menu', '選單', actions(menu()))
      break
    case 'batch':
      o.batch = id
      g.changed = true
      break
    case 'buy':
      g.buy(equipment[id])
      break
    case 'info':
      show('info', '設備資訊', info(g, equipment[id]))
      break
    case 'up':
      if (matchMedia('(hover:none),(max-width:780px)').matches)
        show(
          'up',
          '升級資訊',
          info(g, upgrades[id]) +
            (s.u[id] < 10 ? actions(button('purchase:' + id, '購買', 'primary')) : ''),
        )
      else if (!g.upgrade(id)) notify(s.u[id] === 10 ? '已滿級' : 'Padoru 不足', true)
      break
    case 'purchase':
      if (g.upgrade(id)) close()
      else message('Padoru 不足')
      break
    case 'gold': {
      const reward = g.collect()
      if (reward) notify('⭐ ' + reward.name, true)
      break
    }
    case 'bat': {
      const first = s.badges['093'] === undefined
      if (g.bat() && first)
        window.open('https://www.youtube.com/shorts/rpTXPFWEIsY', '_blank', 'noopener,noreferrer')
      break
    }
    case 'next':
      s.tips.push(Number($('tip').dataset.index))
      g.changed = true
      break
    case 'skip':
      o.tutorial = false
      g.changed = true
      break
    case 'teach':
      s.tips = []
      o.tutorial = true
      g.dirty = true
      show(
        'teach',
        '新手教學',
        txt.tips.map((t, i) => '<p>' + (i + 1) + '. ' + t + '</p>').join(''),
      )
      break
    case 'stats':
      show(key, '遊戲統計', stats(g))
      break
    case 'history':
      show(
        key,
        '歷次轉生',
        s.history
          .map(
            (h, i) =>
              `<details><summary>第 ${i + 1} 次 · ${date(h.at)}</summary>${row('等級', h.before + ' → ' + h.after + ' (+' + h.gain + ')') + row('本輪耗時', time(h.duration)) + row('主動遊玩', time(h.active)) + row('本輪產量', fmt(h.income)) + row('有效點擊', h.clicks) + historySkills(h, i)}</details>`,
          )
          .reverse()
          .join('') || '尚未轉生',
      )
      break
    case 'purchased':
      show(
        key,
        '本輪升級',
        ups
          .filter((u) => s.u[u.id])
          .map((u) => row(u.name, 'Lv.' + s.u[u.id]))
          .join('') || '尚未購買升級',
      )
      break
    case 'badges':
      filter = 0
      category = selection = ''
      badgePage()
      break
    case 'filter':
      filter = Number(id)
      selection = ''
      badgePage()
      break
    case 'badge':
      selection = id
      badgePage()
      break
    case 'prestige':
      show(
        key,
        '準備轉生',
        actions(button('tree', '技能樹 · ' + (s.history.length - spent(s.build)) + ' 點')) +
          '<div id="summary"></div>' +
          actions(
            button('close', '取消'),
            '<button id="confirmRebirth" class="red" data-act="confirm">確認轉生</button>',
          ),
      )
      break
    case 'confirm': {
      const next = new Game(restore(JSON.stringify(s)))
      if (next.rebirth() && (await replace(next, 'rebirth'))) {
        if (!s.win && next.s.win)
          show(
            'win',
            '🎄 首次通關！',
            '<strong>聖誕快樂！</strong>' +
              winStats(next.s) +
              '<h3>突破轉生極限</h3><p>從下次轉生起，每個已解鎖節點提高 1 級上限，終極技能提高 3 級。</p>' +
              row(
                '基礎 8 級 ＋ ' + summary(next.s.build).bonus + ' 級',
                '上限 ' + (8 + summary(next.s.build).bonus) + ' 級',
              ) +
              actions(button('close', '繼續遊玩', 'red')),
          )
        else pendingPage()
      }
      break
    }
    case 'help':
      show(
        key,
        '遊戲說明',
        txt.help
          .map(
            (t, i) =>
              '<p><b>' +
              [
                '操作',
                '設備',
                '升級',
                '收益',
                '黃金 Padoru',
                '成就',
                '轉生',
                '離線',
                '存檔',
                '快捷鍵',
              ][i] +
              '</b>　' +
              t +
              '</p>',
          )
          .join('') +
          '<h3>轉生技能</h3>' +
          guides.map((v) => '<p>' + v + '</p>').join(''),
      )
      break
    case 'settings':
      show(key, '設定', options(s))
      break
    case 'defaults':
      s.settings = { ...settings }
      g.dirty = true
      show('settings', '設定', options(s))
      break
    case 'full':
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen()
      else message('此瀏覽器不支援全螢幕。')
      break
    case 'save':
      await saves()
      break
    case 'manual':
      if (await persist()) await saves()
      break
    case 'export':
    case 'download': {
      const code = await encode(JSON.stringify(s))
      if (key === 'export') $('code').value = code
      else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }))
        a.download = 'rluo-' + Date.now() + '.txt'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      }
      break
    }
    case 'copy':
      if (!$('code').value) $('code').value = await encode(JSON.stringify(s))
      $('code').select()
      if (navigator.clipboard) await navigator.clipboard.writeText($('code').value)
      else document.execCommand('copy')
      break
    case 'import':
      previewSave(await decode($('code').value))
      break
    case 'backup':
      previewSave(backups[Number(id)])
      break
    case 'confirmImport': {
      if (!preview) break
      const next = new Game(restore(JSON.stringify(preview))),
        away = next.resume(Date.now())
      if (await replace(next, 'import')) welcome(away)
      break
    }
    case 'delete':
      show(
        key,
        '刪除遊戲進度',
        '所有進度、設定及本機備份都會永久刪除。' +
          actions(button('save', '返回存檔頁匯出'), button('erase', '繼續刪除', 'danger')),
      )
      break
    case 'erase':
      show(
        key,
        '最後確認',
        '請輸入 DELETE <input id="deleteText" autocomplete="off">' +
          actions(button('close', '取消'), button('reset', '確認刪除', 'danger')),
      )
      break
    case 'reset':
      if ($('deleteText')?.value === 'DELETE') await replace(new Game(), 'reset', true)
      break
  }
  draw()
}
const invoke = (action) => act(action).catch((e) => message(e.message))
function tap(x, y) {
  if (!g || !owner || busy || paused || broken || modal.open) return
  advance()
  const v = g.tap()
  if (!v) return
  const o = g.s.settings,
    hero = $('hero'),
    bounds = $('stage').getBoundingClientRect()
  audio.play('click', o)
  if (!o.reduced) {
    const source = hero.getBoundingClientRect()
    x = (x || source.x + source.width / 2) - bounds.left
    y = (y || source.y + source.height / 2) - bounds.top
    hero.firstElementChild.animate(
      [{ transform: 'scale(.92)' }, { transform: 'scale(1.055)' }, { transform: 'scale(1)' }],
      { duration: 180 },
    )
    if (o.particles) particles(x, y)
    if (o.float) {
      const label = document.createElement('div')
      label.className = 'gain' + (g.crit ? ' crit' : '') + (g.burst ? ' burst' : '')
      label.textContent = '+' + fmt(v)
      label.style.left = x + 'px'
      label.style.top = y - 20 + 'px'
      $('stage').append(label)
      setTimeout(() => label.remove(), 900)
    }
  }
  draw()
}
$('hero').onpointerdown = (e) => {
  if (e.button === 0) tap(e.clientX, e.clientY)
}
$('hero').onclick = (e) => {
  if (e.detail === 0) tap()
}
document.addEventListener('pointerdown', audio.enable)
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act],button[data-tab],[data-full]')
  if (!el) return
  if (el.dataset.tab && owner && g) {
    g.input()
    tab(el.dataset.tab)
  }
  if (el.dataset.act) {
    $('tooltip').hidden = true
    invoke(el.dataset.act)
  }
})
// WebKit 觸控文字時可能只送出指標事件。
document.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch' || modal.open || !g || !owner) return
  const el = e.target.closest('[data-full]')
  if (el) {
    showTooltip(el)
    tooltipTimer = setTimeout(() => ($('tooltip').hidden = true), 2500)
  }
})
let tooltipTimer
document.addEventListener('pointerdown', () => {
  if (tooltipTimer) {
    clearTimeout(tooltipTimer)
    tooltipTimer = undefined
    $('tooltip').hidden = true
  }
})
document.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch' || modal.open || !g || !owner) return
  const el = e.target.closest('[data-full],.upgrade,.buy')
  if (el) showTooltip(el)
})
function showTooltip(el) {
  clearTimeout(tooltipTimer)
  tooltipTimer = undefined
  const tooltip = $('tooltip'),
    id = el.dataset.act?.split(':')[1]
  tooltip.classList.toggle('number-tip', !id)
  if (id) tooltip.innerHTML = info(g, equipment[id] || upgrades[id])
  else
    tooltip.textContent =
      el.dataset.full + (['auto', 'avg'].includes(el.id) ? ' Padoru/s' : ' Padoru')
  tooltip.hidden = false
  const rect = el.getBoundingClientRect()
  if (!id) {
    const left = rect.left + (rect.width - tooltip.offsetWidth) / 2
    tooltip.style.left = Math.max(5, Math.min(left, innerWidth - tooltip.offsetWidth - 5)) + 'px'
    tooltip.style.top =
      (rect.top > tooltip.offsetHeight + 10
        ? rect.top - tooltip.offsetHeight - 5
        : rect.bottom + 5) + 'px'
    return
  }
  tooltip.style.left = Math.max(5, rect.left - tooltip.offsetWidth - 5) + 'px'
  tooltip.style.top = Math.max(5, Math.min(innerHeight - tooltip.offsetHeight - 5, rect.top)) + 'px'
}
document.addEventListener('pointerout', (e) => {
  if (e.pointerType === 'touch') return
  if (e.target.closest('.upgrade,.buy,[data-full]')) $('tooltip').hidden = true
})
document.addEventListener('keydown', (e) => {
  audio.enable()
  if (
    !owner ||
    busy ||
    broken ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.target.matches('input,textarea,select')
  )
    return
  if (e.key === 'Escape' && modal.open) {
    e.preventDefault()
    if (g.s.phase === 'play' || !['tree', 'reveal'].includes(page)) {
      close()
      pendingPage()
    }
    return
  }
  if (modal.open) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) tap()
    return
  }
  if (e.repeat) return
  const key = e.key.toLowerCase()
  if (key === 'm') {
    const o = g.s.settings
    o.mute = !o.mute
    if (o.mute) audio.stop()
    g.dirty = true
    notify(o.mute ? '已靜音' : '音效已開啟', true)
  }
  if ('12345'.includes(key)) invoke('batch:' + ['1', '5', '10', '100', 'max'][Number(key) - 1])
  const target = { a: 'badges', s: 'stats', r: 'prestige', t: 'tree', f: 'full' }[key]
  if (target) invoke(target)
})
document.addEventListener('input', (e) => {
  const el = e.target,
    k = el.dataset.opt
  if (!k || !owner || busy) return
  g.s.settings[k] =
    el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value
  if (el.type === 'range') el.previousElementSibling.textContent = el.value + '%'
  if (g.s.settings.mute) audio.stop()
  g.dirty = true
  g.input()
  draw()
})
document.addEventListener('change', async (e) => {
  if (e.target.id === 'category') {
    category = e.target.value
    selection = ''
    badgePage()
  }
  if (e.target.id === 'upload' && e.target.files.length) {
    $('code').value = await e.target.files[0].text()
    invoke('import')
  }
})
window.render_game_to_text = () =>
  JSON.stringify(
    g && {
      screen: owner ? page || 'game' : 'inactive',
      cash: g.s.cash,
      auto: g.r.auto,
      tap: clickValue(g.s, g.r),
      counts: g.s.n,
      upgrades: g.s.u,
      level: g.s.level,
      phase: g.s.phase,
      build: g.s.draft ?? g.s.build,
      points: g.s.history.length - spent(g.s.draft ?? g.s.build),
      cap: prestige(g.s).cap,
      mutation: g.s.mutation,
      combo: g.s.combo,
      charge: g.s.charge,
      achievements: Object.keys(g.s.badges),
      batch: g.s.settings.batch,
      coords: 'stage normalized, top left (0,0), right/down',
      gold: g.s.gold,
      bat: g.s.bat,
      buffs: g.s.buffs,
    },
  )
setup()
try {
  store = await openStore(namespace)
  // A reload can tear down IndexedDB before the release transaction commits.
  const previous = sessionStorage.getItem(namespace)
  if (previous && performance.getEntriesByType('navigation')[0]?.type === 'reload')
    store.id = previous
  sessionStorage.setItem(namespace, store.id)
} catch {
  store = null
  warning('無法使用本機儲存，目前為暫時遊玩。')
}
await start()
setInterval(() => {
  if (owner && !paused && !busy && !broken) {
    advance()
    draw()
  }
}, 100)
if (lab) {
  const { install } = await import('../tools/lab.js')
  install({ game: () => g, draw, store })
}
