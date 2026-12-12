import { D, eq, ups } from '../js/core/data.js'
export function install({ game, draw, store }) {
  window.advanceTime = (ms) => {
    game().advance(Math.floor(ms))
    draw()
  }
  const lab = document.createElement('details')
  lab.style = 'position:fixed;bottom:0;right:0;background:#111c3c;padding:8px;z-index:6'
  lab.innerHTML =
    '<summary>測試工具</summary><select id="target">' +
    [
      '增加餘額',
      '轉生等級',
      '離線秒數',
      '前進秒數',
      '黃金 Padoru',
      '蝙蝠',
      '成就判定',
      '損壞測試存檔',
      ...eq.map((x) => x.name),
      ...ups.map((x) => x.name),
      'all',
      'burst',
      'cat',
      'harvest',
      'miracle',
    ]
      .map((n) => '<option>' + n + '</option>')
      .join('') +
    '</select><input type="number" value="1" min="0" style="width:92px"><button>執行</button>'
  document.body.append(lab)
  lab.querySelector('button').onclick = async () => {
    const el = lab.querySelector('select'),
      i = el.selectedIndex - 8,
      v = Math.floor(+lab.querySelector('input').value)
    if (!Number.isFinite(v) || v < 0) return
    const g = game(),
      s = g.s
    if (i === -8) g.earn('prizes', new D(v))
    if (i === -7) s.level = v
    if (i === -6) {
      s.wall -= 1000 * v
      g.resume(s.wall + 1000 * v)
    }
    if (i === -5) window.advanceTime(v * 1000)
    if (i === -4 || i >= 21) s.gold = { visible: true, left: 15000, x: 0.25, y: 0.4 }
    if (i === -3) s.bat = { visible: true, left: 8000, x: 1, y: 0 }
    if (i === -1) {
      await store.save('invalid')
      location.reload()
      return
    }
    if (eq[i]) s.n[eq[i].id] = v
    if (ups[i - 10]) s.u[ups[i - 10].id] = Math.min(10, v)
    if (i >= 21) g.collect(el.value)
    g.invalidate()
    g.evaluate()
    g.dirty = true
    draw()
  }
}
