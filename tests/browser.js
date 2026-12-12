import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright'
import { server } from '../tools/server.js'
import { Game, fresh } from '../js/core/game.js'
import { encode } from '../js/storage/save.js'
import { nodes } from '../js/core/skills.js'
import { D } from '../js/core/data.js'
const srv = server()
await new Promise((r) => srv.listen(0, '127.0.0.1', r))
const url = 'http://127.0.0.1:' + srv.address().port + '/'
const engine = process.env.ENGINE || 'chromium'
const browser = await { chromium, firefox, webkit }[engine].launch(
  process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {},
)
const errors = []
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
function observe(page) {
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  page.setDefaultTimeout(10000)
}
context.on('page', observe)
const page = await context.newPage()
const shot = async (name) => {
  await page.waitForTimeout(250)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: '/tmp/rluo-' + (engine === 'chromium' ? '' : engine + '-') + name + '.png',
  })
}
const state = (p = page) => p.evaluate(() => JSON.parse(window.render_game_to_text()))
const click = (sel) => page.locator(sel).first().click()
const act = (key) => click('[data-act="' + key + '"]:visible')
async function ready(p = page) {
  await p.waitForFunction(
    () =>
      window.render_game_to_text?.() && JSON.parse(window.render_game_to_text()).screen === 'game',
  )
}
const hide = () => page.keyboard.press('Escape')
async function loadSave(s) {
  const code = await encode(JSON.stringify(s))
  await act('save')
  await page.fill('#code', code)
  await act('import')
  await act('confirmImport')
  await page.waitForSelector('#modal', { state: 'hidden' })
}
try {
  await page.goto(url)
  await ready()
  assert.equal(await page.title(), 'Rluo Padoru Clicker')
  await shot('desktop')
  await click('#cash')
  assert.equal(await page.isVisible('#modal'), false)
  assert.equal(await page.textContent('#tooltip'), '0 Padoru')
  await page.mouse.move(0, 0)
  assert.equal(await page.isVisible('#tooltip'), false)
  await page.keyboard.press('Space')
  assert.equal((await state()).cash, '1')
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(85)
    await page.locator('#hero').click()
  }
  assert.equal((await state()).cash, '11')
  if (engine === 'chromium')
    await page.evaluate(async () => {
      const a = await import('./js/audio/sound.js')
      if (a.voices() !== 4) throw Error('default click limit')
      const opt = { master: 50, click: 50, sound: 'restart' }
      a.play('click', opt)
      if (a.voices() !== 1) throw Error('restart')
      opt.sound = 'all'
      for (let i = 0; i < 5; i++) a.play('click', opt)
      if (a.voices() !== 6) throw Error('all')
      a.stop()
      a.play('click', { ...opt, mute: true })
      if (a.voices()) throw Error('mute')
    })
  await act('batch:100')
  await act('buy:doll')
  assert.equal((await state()).counts.doll, 1)
  await act('save')
  await act('manual')
  await act('export')
  await page.waitForFunction(() => document.querySelector('#code')?.value.length > 20)
  await hide()
  await page.reload()
  await ready()
  assert.equal((await state()).counts.doll, 1)
  await act('settings')
  await page.selectOption('[data-opt=format]', 'aa')
  await hide()
  const rich = new Game()
  rich.earn('prizes', new D('1e23'))
  rich.evaluate()
  await loadSave(rich.s)
  for (const id of Object.keys(rich.s.n)) await act('buy:' + id)
  await page.hover('[data-act="up:fur"]')
  assert.match(await page.textContent('#tooltip'), /Rluo玩偶的每秒產量/)
  await act('up:glove')
  assert.equal((await state()).upgrades.glove, 1)
  await page.mouse.move(0, 0)
  await shot('shop')
  await act('badges')
  await act('filter:3')
  await shot('badges')
  await hide()
  await act('stats')
  await act('history')
  await hide()
  await act('help')
  await hide()
  const built = new Game()
  built.s.history = Array.from({ length: 12 }, (_, i) => ({
    at: built.s.wall,
    active: 0,
    duration: 1,
    income: '0',
    clicks: 0,
    before: i,
    gain: 1,
    after: i + 1,
  }))
  built.s.level = 12
  for (const id of Object.keys(built.s.u)) built.s.u[id] = 10
  built.earn('prizes', new D('1e24'))
  await loadSave(built.s)
  await act('prestige')
  await act('confirm')
  await page.waitForSelector('[data-act="startRound"]')
  for (const id of ['digits', 'night', 'bat', 'mutation', 'memory', 'legacy', 'start']) {
    await act('node:' + id)
    await act('invest:' + id)
    if (id === 'mutation') await act('unlock:' + id)
  }
  await act('preset')
  await page.fill('#slot0', '異變流')
  await act('storeBuild:0')
  await act('preset')
  await act('resetSkills')
  assert.equal((await state()).points, 13)
  await act('preset')
  await act('useBuild:0')
  assert.equal((await state()).points, 4)
  await act('startRound')
  await page.waitForSelector('[data-act=begin]')
  const mutation = (await state()).mutation
  await shot('mutation')
  await page.reload()
  await page.waitForSelector('[data-act=begin]')
  assert.equal((await state()).mutation, mutation)
  await act('begin')
  await ready()
  assert.equal((await state()).cash, '400000')
  await page.reload()
  await ready()
  assert.equal((await state()).cash, '400000')
  assert.ok((await state()).buffs.start)
  const afk = new Game()
  afk.s.history = built.s.history
  afk.s.level = 12
  afk.s.n.doll = 1
  for (const id of ['sleep', 'holiday', 'gift', 'shift', 'rested', 'guard']) afk.invest(id)
  afk.s.wall -= 8 * 3600000
  await act('save')
  await page.fill('#code', await encode(JSON.stringify(afk.s)))
  await act('import')
  await act('confirmImport')
  await page.waitForSelector('#content:has-text("黑炭帶回")')
  await shot('offline')
  assert.match(await page.textContent('#content'), /16 個罐頭/)
  await hide()
  const mastery = new Game()
  mastery.s.history = Array.from({ length: 73 }, () => built.s.history[0])
  mastery.s.level = 73
  mastery.s.win = { at: mastery.s.wall, elapsed: 0, active: 0, count: 50, income: '0' }
  for (const n of nodes) for (let i = 0; i < n.max; i++) assert.ok(mastery.invest(n.id))
  await loadSave(mastery.s)
  await page.keyboard.press('t')
  await page.waitForSelector('.coreTree.complete')
  assert.equal((await state()).cap, 56)
  assert.equal((await state()).points, 1)
  assert.equal(await page.locator('.node.capped').count(), 36)
  await shot('mastery')
  await hide()
  const full = new Game()
  Object.keys(full.s.n).forEach((k) => (full.s.n[k] = 1))
  Object.keys(full.s.u).forEach((k) => (full.s.u[k] = 10))
  full.s.level = 48
  full.earn('prizes', new D('1e23'))
  full.evaluate()
  await loadSave(full.s)
  await act('prestige')
  await shot('confirm')
  await act('confirm')
  await page.waitForSelector('.celebrate')
  assert.equal((await state()).level, 56)
  assert.equal((await state()).counts.doll, 0)
  await hide()
  await page.waitForSelector('[data-act="startRound"]')
  await shot('draft')
  await act('node:hand')
  await act('invest:hand')
  await page.reload()
  await page.waitForSelector('[data-act="startRound"]')
  assert.equal((await state()).build.hand, 1)
  await act('startRound')
  await ready()
  assert.equal((await state()).cap, 9)
  await page.keyboard.press('t')
  await shot('tree')
  await hide()
  const second = await context.newPage()
  await second.goto(url)
  await second.click('#take')
  await ready(second)
  assert.equal((await state(second)).level, 56)
  await page.waitForSelector('#blocked')
  await page.click('#take')
  await ready()
  await second.close()
  await act('save')
  await act('delete')
  await act('erase')
  await page.fill('#deleteText', 'DELETE')
  await act('reset')
  await page.waitForSelector('#modal', { state: 'hidden' })
  assert.equal((await state()).level, 0)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [568, 320],
    [844, 390],
    [932, 430],
    [768, 1024],
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
  ]) {
    await page.setViewportSize({ width, height })
    await shot(width)
    const bad = await page.evaluate(() =>
      ['#hero', '#items .item', '#batch', '#menu', 'nav'].filter((q) => {
        const el = document.querySelector(q),
          b = el.getBoundingClientRect()
        return b.width > 0 && (b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.x < 0)
      }),
    )
    assert.deepEqual(bad, [], width + ' layout')
  }
  if (engine === 'chromium') {
    // Rotate both backup families without touching the active game database.
    const slots = await page.evaluate(async () => {
      const { openStore } = await import('./js/storage/save.js')
      const a = await openStore('rotation-test'),
        b = await openStore('rotation-test')
      const original = Date.now
      try {
        await a.lease()
        let t = original()
        Date.now = () => t
        for (let i = 0; i < 10; i++) {
          t += 86400000
          await a.save(String(i))
        }
        for (let i = 0; i < 8; i++) {
          t += 3600000
          await a.save(String(i + 10))
        }
        const rows = await a.rows()
        await b.lease(true)
        let staleBlocked = false
        try {
          await a.save('stale')
        } catch {
          staleBlocked = true
        }
        return [
          rows.filter((r) => r.slot.startsWith('hour')).length,
          rows.filter((r) => r.slot.startsWith('day')).length,
          staleBlocked,
        ]
      } finally {
        Date.now = original
      }
    })
    assert.deepEqual(slots, [6, 7, true])
    const dbName = 'rluo-padoru'
    await page.evaluate(async (name) => {
      await new Promise((ok, fail) => {
        const req = indexedDB.open(name)
        req.onsuccess = () => {
          const tx = req.result.transaction('slots', 'readwrite'),
            db = tx.objectStore('slots')
          const get = db.get('main')
          get.onsuccess = () => {
            db.put({ ...get.result, slot: 'hour0' }, 'hour0')
            db.put({ ...get.result, json: 'invalid' }, 'main')
          }
          tx.oncomplete = ok
          tx.onerror = fail
        }
      })
    }, dbName)
    // Simulate a crash between writes. A pagehide save would mask corruption.
    await page.evaluate(async () => {
      const { openStore } = await import('./js/storage/save.js')
      const other = await openStore('rluo-padoru')
      await other.lease(true)
      await other.release()
    })
    await page.reload()
    await page.waitForSelector('[data-act="backup:0"]')
    await act('backup:0')
    await act('confirmImport')
    await ready()
    assert.equal((await state()).level, 0)
    await act('save')
    await page.fill('#code', 'corrupt')
    await act('import')
    await page.waitForSelector('#messageText')
    assert.equal((await state()).level, 0)
    await hide()
  }
  const mobile = await browser.newPage({
    isMobile: engine !== 'firefox',
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })
  observe(mobile)
  await mobile.goto(url + 'demo/')
  await ready(mobile)
  await mobile.tap('#cash')
  assert.equal(await mobile.isVisible('#modal'), false)
  await mobile.waitForSelector('#tooltip', { state: 'visible', timeout: 2000 })
  await mobile.waitForSelector('#tooltip', { state: 'hidden', timeout: 4000 })
  for (let i = 0; i < 10; i++) {
    if (i) await mobile.waitForTimeout(85)
    await mobile.tap('#hero')
  }
  await mobile.tap('[data-act="buy:doll"]')
  await mobile.tap('[data-tab=ups]')
  await mobile.tap('[data-act="up:fur"]')
  await mobile.waitForSelector('#modal[open]')
  assert.match(await mobile.textContent('#modal'), /Rluo玩偶的每秒產量/)
  assert.equal((await state(mobile)).counts.doll, 1)
  await mobile.tap('#modal [data-act=close]')
  await mobile.tap('#tabs [data-act=prestige]')
  await mobile.tap('[data-act=tree]')
  await mobile.waitForSelector('.branchCards img')
  await mobile.waitForFunction(() =>
    [...document.querySelectorAll('.branchCards img')].every((x) => x.complete && x.naturalWidth),
  )
  await mobile.screenshot({ path: '/tmp/' + engine + '-pad-mobile.png' })
  await mobile.tap('[data-act="branch:5"]')
  await mobile.waitForSelector('[data-act="node:mutation"]')
  await mobile.screenshot({ path: '/tmp/' + engine + '-pad-single.png' })
  await mobile.tap('[data-act="node:mutation"]')
  await mobile.locator('.skillDetail').filter({ hasText: '聖誕異變' }).waitFor()
  await mobile.screenshot({ path: '/tmp/' + engine + '-pad-branch.png' })
  assert.match(await mobile.textContent('.skillDetail'), /聖誕異變/)
  await mobile.close()
  console.log(engine, browser.version(), url, 'OK', errors)
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(errors, await state().catch(() => null))
  await shot('fail')
  throw e
} finally {
  await browser.close()
  srv.close()
}
