const notes = {
  cast: [80, 92],
  pin: [83],
  charged: [81, 88],
  catch: [76],
  recall: [82, 70],
  hit: [47, 38],
  kill: [62, 69, 74],
  reflect: [88, 93, 100],
  dash: [64, 58],
  swap: [57, 69, 76, 81],
  shield: [78, 73],
  shatter: [89, 85, 78],
  pain: [49, 42, 30],
  boost: [74, 81, 86, 88, 93],
  clear: [62, 69, 74, 77, 81, 86],
  roar: [38, 33, 26],
  crash: [42, 30],
  fire: [58],
  wave: [50, 57],
  boom: [40, 32],
  warn: [55, 54],
  block: [63],
  heal: [74, 78, 81],
  ui: [76, 81],
  lost: [69, 65, 64, 57, 50],
  won: [62, 69, 74, 78, 81, 86, 90, 93]
}
const chords = [
  [38, 45, 53, 57, 60, 64, 65, 69],
  [34, 41, 50, 53, 57, 60, 62, 65],
  [41, 48, 52, 57, 60, 64, 65, 69],
  [36, 43, 52, 55, 58, 62, 64, 67],
  [38, 45, 50, 53, 57, 62, 65, 69],
  [34, 41, 50, 53, 57, 60, 62, 69],
  [31, 38, 46, 50, 53, 57, 62, 65],
  [33, 40, 49, 52, 55, 58, 61, 64]
]
export class Sound {
  constructor(on = true) {
    this.on = on
    this.step = 0
    this.last = {}
    this.mode = 0
  }
  unlock() {
    if (!this.on) return
    try {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext
        if (!Audio) return
        this.ctx = new Audio()
        this.master = this.ctx.createGain()
        this.master.gain.value = 0.45
        this.master.connect(this.ctx.destination)
        const len = this.ctx.sampleRate * 0.5
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
        const data = this.noise.getChannelData(0)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
      if (!this.timer) {
        this.next = this.ctx.currentTime + 0.04
        this.timer = setInterval(() => this.sequence(), 75)
      }
    } catch {
      this.on = false
    }
  }
  stop() {
    clearInterval(this.timer)
    this.timer = null
    if (this.ctx) this.ctx.suspend().catch(() => {})
  }
  tone(n, t, len, amp, wave = 'sine', slide = 0) {
    const ctx = this.ctx
    const noise = wave === 'noise'
    const sound = noise ? ctx.createBufferSource() : ctx.createOscillator()
    if (noise) sound.buffer = this.noise
    else {
      sound.type = wave
      const freq = 440 * 2 ** ((n - 69) / 12)
      sound.frequency.setValueAtTime(freq, t)
      if (slide) sound.frequency.exponentialRampToValueAtTime(freq * 2 ** (slide / 12), t + len)
    }
    const vol = ctx.createGain()
    vol.gain.setValueAtTime(0.0001, t)
    vol.gain.linearRampToValueAtTime(amp, t + 0.008)
    vol.gain.exponentialRampToValueAtTime(0.0001, t + len)
    sound.connect(vol)
    vol.connect(this.master)
    sound.start(t)
    sound.stop(t + len + 0.01)
  }
  sequence() {
    const now = this.ctx.currentTime
    if (this.next < now - 0.15) this.next = now
    while (this.next < now + 0.18) {
      const t = this.next,
        i = this.step % 16,
        b = Math.floor(this.step / 16) % 8
      const row = chords[b],
        active = this.mode > 0,
        intense = this.mode === 2
      if (i === 0 || (active && [6, 8, 12].includes(i))) {
        this.tone(row[i === 6 ? 1 : 0], t, 0.71, 0.115, 'triangle')
        if (!i) this.tone(row[2], t, 2.9, 0.038)
      }
      if (active) {
        if ([0, 6, 10].includes(i) || (intense && !(i % 4))) this.tone(50, t, 0.21, 0.22, 'sine', -25)
        if (i === 4 || i === 12) this.tone(0, t, 0.14, 0.067, 'noise')
        if (i % 2 || intense) this.tone(0, t, 0.044, 0.019, 'noise')
      }
      const order = [3, 4, 5, 3, 6, 5, 4, 2, 4, 5, 6, 4, 7, 5, 4, 3]
      if (!(i % 2) || intense) {
        const pitch = row[order[i]] + (b === 3 || b >= 6 ? 12 : 0)
        this.tone(pitch, t, 0.59, 0.06, 'triangle')
        this.tone(pitch + 12, t + 0.12, 0.42, 0.013)
      }
      if (![2, 6, 10, 14].includes(i) && i % 4 === 0) {
        this.tone(row[[6, 4, 5, 3][i / 4]] + 12, t, 0.91, 0.047)
      }
      this.step++
      this.next += intense ? 0.11 : active ? 0.135 : 0.19
    }
  }
  play(name) {
    if (!this.on || !this.ctx || !notes[name]) return
    const now = this.ctx.currentTime
    if (now - (this.last[name] ?? -1) < 0.07) return
    this.last[name] = now
    const dull = ['hit', 'pain', 'boom', 'crash', 'roar'].includes(name)
    const airy = ['swap', 'cast', 'recall', 'dash'].includes(name)
    const long = ['won', 'lost', 'clear', 'boost'].includes(name)
    if (dull || airy) this.tone(0, now, dull ? 0.095 : 0.13, dull ? 0.127 : 0.058, 'noise')
    notes[name].forEach((n, i) => {
      const t = now + i * (long ? 0.102 : airy ? 0.024 : 0.043)
      this.tone(
        n,
        t,
        long ? 0.91 : dull ? 0.29 : 0.23,
        dull ? 0.26 : airy ? 0.082 : 0.093,
        dull ? 'triangle' : 'sine',
        dull ? -15 : airy ? -6 : 0
      )
      if (long || name === 'reflect') this.tone(n + 12, t + 0.035, 0.43, 0.036, 'triangle')
    })
  }
}
