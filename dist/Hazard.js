import { angle, dist, fromLine, keep, offset, point, ray, TAU } from './math.js'

const foes = {
  bat: [4, 17, 106, 100],
  mage: [8, 21, 74, 165],
  bull: [19, 30, 70, 275],
  eye: [10, 22, 88, 210],
  king: [234, 43, 102, 1800]
}

export class Hazard {
  constructor(kind, at, id, delay, difficulty) {
    const [life, r, pace, worth] = foes[kind]
    this.kind = kind
    this.id = id
    this.r = r
    this.pace = pace
    this.worth = worth
    this.hp = this.max = life + (difficulty === 2 && kind === 'king' ? 60 : 0)
    this.side = id % 2 ? 1 : -1
    this.pattern = 0
    this.enraged = false
    this.shell = kind === 'eye'
    this.chill = this.flash = 0
    this.face = at.x < 560 ? 1 : -1
    Object.assign(this, point(at))
    this.set('spawn', 0.54 + delay)
  }
  set(state, t) {
    this.state = state
    this.t = this.duration = t
  }
  get active() {
    return this.hp > 0 && !['spawn', 'rise', 'leap'].includes(this.state)
  }
  get progress() {
    return 1 - Math.max(0, this.t) / this.duration
  }
  walk(a, step) {
    if (Math.abs(Math.cos(a)) > 0.2) this.face = Math.sign(Math.cos(a))
    Object.assign(this, keep(offset(this, a, step), this.kind === 'king' ? 19 : 4))
  }
  advance(g, dt) {
    if (this.hp <= 0) return
    this.flash = Math.max(this.flash - dt, 0)
    this.chill = Math.max(this.chill - dt, 0)
    const p = g.hero
    const king = this.kind === 'king'
    const slow = this.chill && !king ? 0.54 : 1
    dt *= g.tempo * slow
    this.t -= dt
    const d = dist(this, p),
      a = angle(this, p)
    if (king && this.hp <= this.max / 2 && !this.enraged) {
      this.enraged = true
      this.pattern = 0
      this.set('rise', 1.35)
      g.quake(10)
      g.emit('roar', this, { label: 'rage' })
      for (const side of [-1, 1]) g.spawn('bat', { x: 560 + side * 355, y: 179 }, 0.43)
      return
    }
    if (this.state === 'rush') return this.rush(g, dt)
    if (this.state === 'wind' && this.t <= 0) return this.attack(g)
    if (this.state === 'leap' && this.t <= 0) {
      Object.assign(this, this.landing)
      g.blast(this, 105, 0, true)
      this.burst(g, 11)
      this.set('recover', 0.82)
      return
    }
    if (this.state !== 'hunt') {
      if (this.t <= 0) {
        this.set(
          'hunt',
          king ? 0.44 : this.kind === 'mage' ? 0.47 + (this.id % 4) * 0.24 : this.kind === 'eye' ? 0.82 : 0.25
        )
      }
      return
    }
    this.face = p.x < this.x ? -1 : 1
    let dir = a,
      speed = this.pace
    if (this.kind === 'bat') {
      if (!g.world.index && !g.world.wave && g.time < 1.2) return
      if (d < 152 && this.t <= 0) return this.warn(g, 'rush', 0.35, a, 205)
      dir += Math.sin(g.time * 4 + this.id * 71) * 0.6
      speed += Math.min(g.world.index * 6, 28)
    } else if (this.kind === 'bull') {
      if (this.t <= 0) return this.warn(g, 'rush', 0.89, a)
    } else if (this.kind === 'mage') {
      if (this.t <= 0) return this.warn(g, 'shoot', 0.62, a)
      dir += this.side * (d < 248 ? 2.58 : d > 420 ? 0.58 : 1.57)
    } else if (this.kind === 'eye') {
      if (this.t <= 0) {
        g.mark(p, 73, 0.96 / g.tempo)
        if (g.world.index >= 3) g.mark(keep(offset(p, p.speed ? p.travel : a, 128)), 56, 1.26 / g.tempo)
        this.side *= -1
        return this.set('recover', 1.04)
      }
      dir += this.side * (d < 216 ? 2.27 : 1.02)
    } else if (king) {
      if (this.t <= 0) return this.scheme(g, a)
      speed = this.enraged ? 195 : 125
      dir += this.side * 0.68
    }
    this.walk(dir, speed * dt)
  }

  warn(g, move, seconds, a, range) {
    this.set('wind', seconds)
    this.move = move
    this.aim = a
    this.dest = ray(this, a, range)
    this.face = Math.cos(a) < 0 ? -1 : 1
    if (move === 'rush' && this.kind !== 'bat') g.emit('warn', this)
  }
  scheme(g, a) {
    const sequence = this.enraged
      ? ['royal', 'swords', 'rush', 'nova', 'leap', 'royal', 'rush']
      : ['shoot', 'rush', 'royal', 'leap', 'swords', 'nova']
    const move = sequence[this.pattern++ % sequence.length]
    this.side *= -1
    if (move === 'leap') {
      this.landing = keep(point(g.hero), 20)
      this.set('leap', 0.86)
      g.emit('jump', this)
    } else {
      if (move === 'swords') {
        const vertical = this.pattern % 2 === 1
        const n = vertical ? 6 : 4
        for (let i = 0; i < n; i++) {
          const v = (vertical ? 151 : 174) + i * (vertical ? 164 : 116)
          const start = vertical ? { x: v, y: 115 } : { x: 71, y: v }
          const end = vertical ? { x: v, y: 590 } : { x: 1050, y: v }
          g.mark(start, 31, (0.96 + i * 0.1) / g.tempo, end)
        }
      }
      this.warn(g, move, move === 'royal' ? 0.84 : this.enraged ? 0.53 : 0.73, a)
    }
  }
  burst(g, n) {
    const a = angle(this, g.hero)
    for (let i = 0; i < n; i++) {
      const q = g.shoot(this, a + (i * TAU) / n, this.enraged ? 231 : 192)
      Object.assign(q, offset(this, q.a, 65))
    }
  }
  attack(g) {
    const king = this.kind === 'king'
    if (this.move === 'rush') {
      this.set('rush', 1.9)
      this.rammed = new Set()
      return
    }
    if (this.move === 'royal') {
      const sword = g.shoot(this, angle(this, g.hero), 481)
      sword.royal = true
      sword.goal = ray(this, sword.a, 735)
      sword.life = 5
      g.emit('cast', this)
      this.set('recover', 1)
      return
    }
    if (this.move === 'shoot') {
      const count = king ? 2 : g.world.index >= 3 ? 1 : 0
      for (let i = -count; i <= count; i++)
        g.shoot(this, (king ? angle(this, g.hero) : this.aim) + i * (king ? 0.36 : 0.34), king ? 350 : 292)
    }
    if (this.move === 'nova') {
      this.burst(g, this.enraged ? 16 : 12)
      if (this.enraged) {
        g.mark(g.hero, 79, 0.78 / g.tempo)
        g.mark({ x: 1120 - g.hero.x, y: 699 - g.hero.y }, 108, 1.02 / g.tempo)
      }
    }
    this.set('recover', king ? 0.53 : 1.02)
  }
  rush(g, dt) {
    const bat = this.kind === 'bat'
    const step = (bat ? 481 : this.kind === 'king' ? 845 : 700) * dt
    const start = point(this)
    const done = dist(this, this.dest) <= step
    Object.assign(this, done ? this.dest : offset(this, angle(this, this.dest), step))
    if (fromLine(g.hero, start, this) < this.r + 12) g.hurt(this.kind)
    if (!bat) {
      for (const other of g.foes)
        if (
          other !== this &&
          other.active &&
          !this.rammed.has(other) &&
          fromLine(other, start, this) < this.r + other.r
        ) {
          this.rammed.add(other)
          g.hit(other, 12, 'ram')
        }
      for (const c of g.world.place.casks) if (fromLine(c, start, this) < this.r + 20) c.fuse = 0.001
    }
    if (done || this.t < 0) {
      if (!bat) {
        g.quake(6)
        g.emit('crash', this)
      }
      this.set(bat ? 'recover' : 'stun', bat ? 0.52 : this.kind === 'king' ? 0.92 : 1.64)
    }
  }
}
