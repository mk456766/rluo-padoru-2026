import { D } from '../core/data.js'
const trunc = (x) => x.toDecimalPlaces(2, D.ROUND_DOWN).toFixed()
function letters(i) {
  let result = ''
  for (let n = i + 27; n > 0; n = Math.floor((n - 1) / 26))
    result = String.fromCharCode(65 + ((n - 1) % 26)) + result
  return result
}
export function format(value, mode = 'zh', integer = false) {
  let v = new D(value)
  if (integer) v = v.floor()
  if (v.isZero()) return '0'
  if (mode === 'sci' || (mode === 'zh' && v.e >= 40)) return trunc(v.div(new D(10).pow(v.e))) + 'e' + v.e
  const step = mode === 'aa' ? 3 : 4
  const i = Math.floor(v.e / step)
  if (i < 1 || mode === 'full') {
    const [n, d] = trunc(v).split('.')
    return n.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : '')
  }
  const unit = mode === 'aa' ? ['', 'K', 'M', 'B', 'T'][i] || letters(i - 5) : ' 萬億兆京垓秭穰溝澗'[i]
  return trunc(v.div(new D(10).pow(i * step))) + ' ' + unit
}
export function time(ms) {
  const seconds = Math.floor(ms / 1000)
  return (
    [
      Math.floor(seconds / 86400),
      Math.floor(seconds / 3600) % 24,
      Math.floor(seconds / 60) % 60,
      seconds % 60,
    ]
      .map((x, i) => (x ? x + ['天', '小時', '分', '秒'][i] : ''))
      .join(' ') || '0 秒'
  )
}
export const date = (t) => (t ? new Date(t).toLocaleString('zh-TW', { hour12: false }) : '—')
