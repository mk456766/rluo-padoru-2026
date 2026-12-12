import { related } from '../core/data.js'
// 16-unit pixel icons with a dark outline and two-tone highlights
const designs = {
  tree: [
    'ffcc4e:M7 0h2v1h2v1H9v2H7V2H5V1h2zM6 13h4v3H6',
    '24745c:M6 4h4v2h2v2h-1v1h2v2h-1v1h2v2H2v-2h2v-1H3V9h2V8H4V6h2',
    '69dea1:M6 4h3v2H7v2H5V6h1M5 9h4v1H7v1H4v-1h1M3 12h4v1H3',
    'ff6265:M8 6h2v2H8M5 11h2v2H5M10 10h2v2h-2',
  ],
  stats: ['6fd8ff:M1 8h3v6H1M6 3h3v11H6M11 6h3v8h-3', 'c7f2ff:M1 8h3v2H1M6 3h3v2H6M11 6h3v2h-3'],
  badges: [
    'ffc141:M5 2h6v1h4v5h-2v2h-3v1H9v2h3v2H4v-2h3v-2H6v-1H3V8H1V3h4M3 5v2h2V5M11 5v2h2V5',
    'fff396:M5 2h6v1H5M6 4h1v4H6M4 13h8v1H4',
  ],
  prestige: ['96e2c5:M3 3h7V1l4 3-4 4V6H4v4H1V5h2M13 13H6v2l-4-3 4-4v2h6V6h3v5h-2'],
  settings: ['c4d2ff:M6 1h4v2h2V2h2v4h2v4h-2v4h-2v-1h-2v2H6v-2H4v1H2v-4H0V6h2V2h2v1h2M6 6v4h4V6'],
  save: ['cf98fc:M1 1h11v2h2v2h1v10H1', '473d80:M4 1h7v5H4', 'fff6df:M4 9h8v6H4M8 2h2v3H8'],
  help: ['87c6fa:M4 1h8v2h2v5h-2v2H9v1H6V8h4V4H5v2H2V3h2M6 13h3v3H6'],
  up: [
    'f79a3a:M7 1h2v2h2v2h2v2h2v2h-5v6H6V9H1V7h2V5h2V3h2',
    'ffde64:M7 1h2v2h2v2h2v2H9V5H7v2H3V5h2V3h2M6 9h2v5H6',
  ],
  shop: ['cf434e:M2 4h12v11H2M1 4h14v4H1', 'ff8380:M1 4h14v2H1', 'ffdc67:M7 4h2v11H7M4 1h3v2h2V1h3v3H4'],
}
export function icon(id) {
  return (
    '<svg class="pixel" aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
    designs[id]
      .map((x) => {
        const [c, d] = x.split(':')
        return '<path fill="#' + c + '" fill-rule="evenodd" d="' + d + '"/>'
      })
      .join('') +
    '</svg>'
  )
}
export function image(item, s) {
  if (item.id === 'doll') return '<img class="doll" src="./assets/padoru.png" alt="">'
  const level = s.u[related[item.id]?.id || item.id]
  const src = item.icons[Math.max(0, level - 1)] || item.icons[0]
  return src.endsWith('.png')
    ? '<img class="icon" src="./' + src + '" alt="">'
    : '<i class="icon">' + src + '</i>'
}
export function sky(canvas, settings) {
  const ctx = canvas.getContext('2d'),
    stars = Array.from({ length: 65 }, () => [Math.random(), Math.random(), Math.random()])
  const particles = []
  let last = 0
  function frame(t) {
    requestAnimationFrame(frame)
    if (t - last < 33 || document.hidden) return
    last = t
    const opt = settings()
    if (!opt) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    ctx.clearRect(0, 0, w, h)
    if (opt.reduced) return
    if (opt.animation) {
      if (opt.snow)
        for (const [x, y, z] of stars) {
          ctx.fillStyle = 'rgba(255,255,255,' + (0.4 + z * 0.6) + ')'
          ctx.fillRect(
            x * w + Math.sin(t / 2000 + y * 15) * 12,
            (y * h + t * (0.008 + 0.024 * z)) % h,
            2 + z * 2,
            2 + z * 2,
          )
        }
      for (let i = 0; i < 23; i++) {
        const x = ((i * 16 - 5) * w) / 360,
          y = ((Math.floor(9 + 8 * Math.sin(i * 0.28) ** 2) + 5) * h) / 320
        const grad = ctx.createRadialGradient(x, y, 0, x, y, 16)
        grad.addColorStop(0, 'rgba(255,241,162,' + (0.4 + 0.36 * Math.sin(t / 500 + i)) + ')')
        grad.addColorStop(1, 'transparent')
        ctx.fillStyle = grad
        ctx.fillRect(x - 16, y - 16, 32, 32)
        ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * Math.cos(i * 7 + t / 750)) + ')'
        ctx.fillRect(stars[i][0] * w, stars[i][1] * h * 0.6, 3, 3)
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.y += p.vy
      p.x += p.vx
      p.vy += 0.35
      ctx.fillStyle = p.color
      ctx.fillRect(p.x - 3, p.y, 8, 2)
      ctx.fillRect(p.x, p.y - 3, 2, 8)
      if (!--p.ttl) particles.splice(i, 1)
    }
  }
  requestAnimationFrame(frame)
  return (x, y) => {
    for (let i = 0; i < 9; i++)
      particles.push({
        x,
        y,
        vx: Math.random() * 9 - 4.5,
        vy: Math.random() * -8,
        color: i % 2 ? '#fff' : '#ffde58',
        ttl: 17,
      })
  }
}
