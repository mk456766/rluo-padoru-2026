const active = [],
  notes = {
    buy: [784, 1046],
    upgrade: [523, 659, 784],
    badge: [880, 1318, 1760],
    bell: [1175, 1568],
    reward: [660, 880, 1175],
    rebirth: [392, 587, 784, 1175],
    win: [523, 659, 784, 1046, 988, 1046, 1318, 1568],
  }
const tones = new Set()
let ctx, sample
export const voices = () => active.length
const url = new URL('../../assets/Padoru.mp3', import.meta.url)
export function enable() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    sample = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((b) => ctx.decodeAudioData(b))
      .catch(() => null)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
}
export function stop() {
  active.splice(0).forEach((a) => a.stop())
  for (const tone of tones) tone.stop()
  if (ctx?.state === 'running') ctx.suspend().catch(() => {})
}
export function play(kind, o) {
  if (o.mute || document.hidden) return
  const vol = (o.master * (kind === 'click' ? o.click : kind === 'badge' ? o.badge : o.ui)) / 10000
  if (kind === 'click') {
    const limit = { all: Infinity, restart: 1, limit: 4 }[o.sound]
    while (active.length >= limit) active.shift().stop()
    const voice = {
      stop() {
        this.cancelled = true
        this.source?.stop()
        this.player?.pause()
      },
    }
    active.push(voice)
    const finish = () => {
      const i = active.indexOf(voice)
      if (i >= 0) active.splice(i, 1)
    }
    Promise.resolve(sample).then((buffer) => {
      if (voice.cancelled) return
      if (!buffer) {
        const player = (voice.player = new Audio(url))
        player.volume = vol
        player.onended = finish
        player.play().catch(finish)
        return
      }
      const src = (voice.source = ctx.createBufferSource()),
        gain = ctx.createGain()
      src.buffer = buffer
      gain.gain.value = vol
      src.connect(gain).connect(ctx.destination)
      src.onended = finish
      src.start()
    })
  } else if (ctx && !(kind === 'badge' && !o.badgeSound)) {
    notes[kind]?.forEach((freq, i) => {
      const osc = ctx.createOscillator(),
        g = ctx.createGain(),
        t = ctx.currentTime + i * 0.1
      tones.add(osc)
      osc.onended = () => tones.delete(osc)
      osc.frequency.value = freq
      osc.type = kind === 'bell' ? 'sine' : 'triangle'
      g.gain.setValueAtTime(vol * 0.28, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
      osc.connect(g).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.36)
    })
  }
}
