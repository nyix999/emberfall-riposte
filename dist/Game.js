import { Player } from './Player.js'
import { Item } from './Item.js'
import { World } from './World.js'
import { Hazard } from './Hazard.js'
import { point, offset, fromLine, ray, angle, dist, clamp } from './math.js'

const still = { x: 0, y: 0 }
const stats = () => ({ kills: 0, reflected: 0, swaps: 0, combo: 0, score: 0, collateral: 0, seconds: 0 })

export class Game {
  constructor(level = 1, seed = Math.floor(Math.random() * 4294967296)) {
    this.level = level
    this.tempo = [0.8, 1, 1.17][level]
    this.hero = new Player(level)
    this.world = new World(seed)
    this.stats = stats()
    this.retries = 0
    this.enter(0)
  }
  enter(index) {
    const room = this.world.enter(index)
    this.hero.reset(room.start)
    this.events = []
    this.foes = []
    this.orbs = []
    this.zones = []
    this.echoes = []
    this.mirrors = []
    this.time = this.combo = this.chain = this.shake = this.hitStop = this.slow = this.clock = 0
    this.pendingAim = null
    this.id = this.swapInput = this.shotInput = 0
    this.hint = room.name
    this.phase = 'ready'
    this.checkpoint = { stats: { ...this.stats }, hp: this.hero.hp, meter: this.hero.meter }
    this.wave()
    // The opening group can be lined up before the player's first input.
    for (const e of this.foes) e.set('hunt', 0.55 + e.id * 0.08)
  }
  retry() {
    if (this.phase !== 'lost') return
    this.retries++
    this.stats = { ...this.checkpoint.stats }
    this.hero.hp = Math.min(this.hero.max, Math.max(4, this.checkpoint.hp))
    this.hero.meter = this.checkpoint.meter
    this.enter(this.world.index)
  }
  wave() {
    for (const { kind, at, delay } of this.world.nextWave(this.hero, this.level === 2))
      this.spawn(kind, at, delay)
    this.emit('wave', this.hero)
    if (!this.world.index && this.world.wave === 1) this.hint = 'rebound'
    if (!this.world.index && this.world.wave === 2) this.hint = 'switchHint'
  }
  spawn(kind, at, delay) {
    const e = new Hazard(kind, at, ++this.id, delay, this.level)
    this.foes.push(e)
    return e
  }
  emit(type, at, extra = {}) {
    this.events.push({ type, ...point(at), ...extra })
  }
  quake(n) {
    this.shake = Math.max(this.shake, n)
  }
  nearest(at, skip) {
    let r = Infinity,
      best
    for (const e of this.foes)
      if (e.active && e !== skip && dist(at, e) < r) {
        best = e
        r = dist(at, e)
      }
    return best
  }
  shoot(owner, a, speed, ally = false) {
    const q = { ...point(owner), owner, ally, a, speed, life: 4 }
    this.orbs.push(q)
    if (!ally) this.emit('fire', q)
    return q
  }
  mark(at, r, delay, end) {
    this.zones.push({ ...point(at), r, t: delay, delay, end })
    this.emit('warn', at)
  }
  feed(n) {
    if (this.hero.charge(n)) {
      this.emit('boost', this.hero, { label: 'boost' })
      this.quake(6)
      this.slow = 0.24
    }
  }
  hurt(cause) {
    const p = this.hero
    if (p.inv > 0 || p.hp <= 0 || this.phase !== 'play') return
    if (p.guard) {
      p.guard = false
      p.wardTime = 9
      p.inv = 0.65
      this.emit('shield', p, { label: 'ward' })
      return
    }
    p.hp--
    p.inv = 1.18
    p.flash = 0.29
    this.chain = this.combo = 0
    this.cause = cause
    this.quake(8)
    this.hitStop = 0.066
    this.emit('pain', p)
    if (p.hp <= 0) {
      this.phase = 'fall'
      this.clock = 0.68
    }
  }
  hit(e, n, source) {
    if (!e.active) return
    const p = this.hero
    if (e.shell) {
      if (source === 'out' || (source === 'back' && !p.blade.power) || source === 'arc') {
        this.emit('block', e, { label: 'shell' })
        if (this.world.index !== 3) this.hint = 'cistern'
        return
      }
      e.shell = false
      this.emit('shatter', e, { label: 'shatter' })
      this.feed(1)
    }
    if (source === 'out' && e.kind === 'bull' && e.state !== 'stun') {
      this.emit('block', e, { label: 'armor' })
      return
    }
    if (e.kind === 'bull' && e.state === 'stun') n += 3
    if (p.has('venom') && e.mark && source !== 'out') {
      n += 6
      e.mark = false
    }
    if (p.has('venom') && source === 'out') e.mark = true
    if (p.has('frost') && source === 'back') e.chill = 1.45
    // Ensure a single burst can never skip the Ash King's second phase.
    if (e.kind === 'king' && !e.enraged) n = Math.min(n, Math.max(0, e.hp - e.max / 2))
    if (!n) return
    e.hp = Math.max(0, e.hp - n)
    e.flash = 0.083
    this.emit('hit', e, { n, source })
    if (e.hp === 0) {
      this.combo = this.chain ? this.combo + 1 : 1
      this.chain = 3.6
      this.stats.combo = Math.max(this.stats.combo, this.combo)
      this.stats.kills++
      this.stats.score += Math.round(e.worth * (1 + Math.min(this.combo - 1, 9) * 0.2))
      if (['ram', 'powder', 'mirror'].includes(source)) {
        this.stats.collateral++
        this.feed(1)
      }
      if (source === 'swap') {
        p.warp = 0
        this.stats.swaps++
        this.feed(1)
      }
      if (p.has('reaper') && this.stats.kills % 6 === 0 && p.hp < p.max) {
        p.hp++
        this.emit('heal', p, { label: 'heal' })
      }
      this.emit('kill', e, { source, boss: e.kind === 'king' })
      this.quake(e.kind === 'king' ? 13 : 3)
      this.hitStop = Math.max(this.hitStop, e.kind === 'king' ? 0.14 : 0.029)
    }
  }

  reflect(q) {
    const p = this.hero
    const target = q.owner?.active ? q.owner : this.nearest(q)
    q.ally = true
    q.speed = q.royal ? 886 : 685
    q.a = target ? angle(q, target) : q.a + Math.PI
    q.life = 2
    this.stats.reflected++
    this.stats.score += 25
    this.emit('reflect', q, { label: 'parry' })
    this.quake(3)
    p.warp = 0
    this.feed(1)
    if (q.royal) {
      this.slow = 0.28
      this.emit('boost', q, { label: 'stolen' })
    }
    if (p.has('spark')) {
      for (const da of [-0.26, 0.26]) this.shoot(q, q.a + da, 657, true)
    }
  }
  // Swept collision tests avoid skipping targets during a fast return or teleport.
  cut(a, b, width, n, source, seen = new Set()) {
    const p = this.hero
    for (const e of this.foes) {
      if (!e.active || seen.has(e) || fromLine(e, a, b) > e.r + width) continue
      seen.add(e)
      const prior = e.hp
      this.hit(e, n, source)
      if (e.hp < prior && source === 'back') p.blade.success = (p.blade.success || 0) + 1
      if (p.has('storm') && source === 'back') {
        const other = this.nearest(e, e)
        if (other && dist(e, other) < 290) {
          this.emit('arc', e, { end: point(other) })
          this.hit(other, 5, 'arc')
        }
      }
    }
    for (const q of this.orbs) if (!q.ally && fromLine(q, a, b) < width + 16) this.reflect(q)
    for (const c of this.world.place.casks)
      if (!c.fuse && fromLine(c, a, b) < c.r + width) {
        c.fuse = source === 'swap' ? 0.06 : 0.44
        this.emit('fuse', c)
      }
    return seen
  }
  // The swap key works on both sides of the throw. Buffer very early presses.
  evade(input) {
    const p = this.hero,
      b = p.blade
    if (p.warp) return
    if (b.mode === 'out' || b.mode === 'pinned') {
      const old = point(p)
      if (p.exchange()) {
        this.emit('swap', old, { end: point(p) })
        this.quake(5)
        const kills = this.stats.kills
        this.cut(old, p, 35, p.full ? 10 : 7, 'swap')
        if (this.stats.kills > kills) {
          this.slow = 0.18
          this.emit('reset', p, { label: 'reset' })
        }
        if (p.has('echo')) this.echoes.push({ ...old, end: point(p), t: 0.39 })
        this.swapInput = 0
      }
    } else {
      const m = input.move || still
      if (p.dodge(m.x || m.y ? Math.atan2(m.y, m.x) : p.aim)) {
        this.swapInput = 0
        this.emit('dash', p)
      }
    }
  }
  weapon(dt, input) {
    const p = this.hero
    if (this.shotInput > 0 && !p.lock && p.blade.mode === 'hand') {
      const incoming = this.orbs.find((q) => q.royal && !q.ally)
      const aim = this.pendingAim || incoming || this.nearest(p) || offset(p, p.aim, 360)
      const range = clamp(dist(p, aim) + (this.pendingAim ? 22 : 177), 165, 562)
      if (p.launch(ray(p, angle(p, aim), range))) {
        this.pendingAim = null
        this.emit('cast', p)
        p.blade.released = !input.hold
        this.shotInput = 0
      }
    }
    const b = p.blade
    if (b.mode === 'hand') return
    const wasFull = p.full
    b.age += dt
    if (p.full && !wasFull && b.mode !== 'back') this.emit('charged', b)
    const prev = point(b)
    if (b.mode === 'out') {
      const step = 1240 * dt,
        last = dist(b, b.goal) <= step
      Object.assign(b, last ? b.goal : offset(b, angle(b, b.goal), step))
      this.cut(prev, b, 17, 2, 'out', b.hit)
      if (last) {
        b.mode = 'pinned'
        this.emit('pin', b)
      }
    }
    if (b.mode === 'pinned') {
      if (p.has('vortex')) {
        for (const e of this.foes)
          if (e.active && e.kind !== 'king' && e.state !== 'rush' && dist(b, e) < 207) {
            e.walk(angle(e, b), Math.min(dist(b, e), 238 * dt))
          }
      }
      for (const q of this.orbs) if (!q.ally && dist(q, b) < 42) this.reflect(q)
      if (!input.hold || b.released) {
        b.mode = 'back'
        b.from = point(b)
        b.hit = new Set()
        b.power = p.full
        this.emit('recall', b, { power: b.power })
        if (p.has('comet') && b.power) this.blast(b, 112, 6, false)
      }
    } else if (b.mode === 'back') {
      const step = (b.power ? 1560 : 1325) * dt,
        last = dist(p, b) <= step
      Object.assign(b, last ? point(p) : offset(b, angle(b, p), step))
      this.cut(prev, b, b.power ? 40 : 23, (b.power ? 8 : 4) + (p.has('razor') ? 4 : 0), 'back', b.hit)
      if (last) {
        if (this.world.place.name === 'mirrors' && dist(b.from, p) > 40) {
          const windup = 1.26 / this.tempo
          this.mirrors.push({ ...b.from, end: point(p), t: windup, max: windup, face: p.face })
        }
        if (b.success >= 2) {
          this.feed(1)
          this.emit('multi', p, { label: 'double' })
        }
        b.mode = 'hand'
        b.trail = []
        p.lock = p.hot ? 0.045 : 0.11
        this.emit('catch', p)
      }
    }
  }

  blast(at, r, n, danger) {
    this.emit('boom', at, { r, danger })
    this.quake(danger ? 6 : 4)
    if (n) for (const e of this.foes) if (dist(e, at) < r + e.r) this.hit(e, n, danger ? 'powder' : 'comet')
    if (danger && dist(at, this.hero) < r + 5) this.hurt(n ? 'powder' : 'eye')
    if (n) for (const c of this.world.place.casks) if (!c.fuse && dist(c, at) <= r + 27) c.fuse = 0.12
  }
  hazards(dt) {
    const p = this.hero
    const place = this.world.place
    for (const q of this.orbs) {
      const prev = point(q)
      if (q.royal && !q.ally) {
        if (q.stuck === undefined) {
          const step = dt * q.speed * this.tempo
          if (dist(q, q.goal) <= step) {
            Object.assign(q, q.goal)
            q.stuck = 0.53
          } else Object.assign(q, offset(q, q.a, step))
        } else if ((q.stuck -= dt) < 0) {
          q.a = angle(q, q.owner)
          Object.assign(q, offset(q, q.a, dt * 660 * this.tempo))
          if (dist(q, q.owner) < 30) q.life = 0
        }
      } else {
        if (q.royal) q.a = angle(q, q.owner)
        Object.assign(q, offset(q, q.a, q.speed * dt * (q.ally ? 1 : this.tempo)))
      }
      q.life -= dt
      if (q.x < 61 || q.x > 1060 || q.y < 100 || q.y > 599) q.life = 0
      if (!q.ally && p.blade.mode !== 'hand' && fromLine(p.blade, prev, q) < 32) this.reflect(q)
      if (q.ally) {
        for (const e of this.foes)
          if (e.active && fromLine(e, prev, q) < e.r + 13) {
            this.hit(e, q.royal ? 38 : 8, 'parry')
            if (q.royal && e.kind === 'king') {
              e.set('stun', 1.48)
              this.emit('crash', e, { label: 'stun' })
              this.quake(8)
            }
            q.life = 0
            break
          }
      } else if (dist(q, p) < 23) {
        this.hurt('orb')
        if (!q.royal) q.life = 0
      }
      for (const c of place.casks)
        if (!c.fuse && dist(c, q) < 30) {
          c.fuse = 0.17
          q.life = 0
        }
    }
    this.orbs = this.orbs.filter((q) => q.life > 0)
    for (const e of this.echoes)
      if ((e.t -= dt) <= 0) {
        this.cut(e, e.end, 38, 7, 'echo')
        this.emit('swap', e, { end: e.end })
      }
    this.echoes = this.echoes.filter((e) => e.t > 0)
    // In Echo Hall the room remembers every catch. A violet afterimage
    // cuts back along the same line a moment later, hitting either side.
    for (const cut of this.mirrors)
      if ((cut.t -= dt) <= 0) {
        this.emit('replay', cut, { end: cut.end })
        this.emit('cast', cut)
        if (fromLine(p, cut, cut.end) < 30) this.hurt('mirror')
        for (const e of this.foes) if (fromLine(e, cut, cut.end) < e.r + 21) this.hit(e, 14, 'mirror')
      }
    this.mirrors = this.mirrors.filter((cut) => cut.t > 0)
    for (const c of place.casks)
      if (c.fuse > 0 && (c.fuse -= dt) <= 0) {
        c.fuse = -1
        this.blast(c, 138, 21, true)
      }
    place.casks = place.casks.filter((c) => c.fuse >= 0)
    for (const z of this.zones)
      if ((z.t -= dt) <= 0) {
        if (z.end) {
          this.emit('pillar', z, { end: z.end })
          if (fromLine(p, z, z.end) < z.r + 4) this.hurt('king')
        } else this.blast(z, z.r, 0, true)
      }
    this.zones = this.zones.filter((z) => z.t > 0)
  }
  deconflict(dt) {
    for (const a of this.foes) {
      if (!a.active || a.state !== 'hunt') continue
      for (const b of this.foes)
        if (a !== b && b.active && dist(a, b) < a.r + b.r + 13) {
          a.walk(angle(b, a), 90 * dt)
        }
    }
  }
  finishRoom() {
    this.phase = 'clear'
    this.clock = 1
    this.orbs = []
    this.zones = []
    this.mirrors = []
    this.stats.score += this.hero.hp * 24
    this.emit('clear', this.hero)
  }
  choose(i) {
    if (this.phase !== 'choose' || !this.offers[i]?.bind(this.hero)) return false
    this.enter(this.world.index + 1)
    return true
  }
  // One fixed step. Input edges are consumed once by the caller.
  tick(dt, input = {}) {
    const m = input.move || still,
      p = this.hero
    this.shake = Math.max(0, this.shake - dt * 26)
    if (this.phase === 'ready') {
      if (!m.x && !m.y && !input.press && !input.evade) return
      this.phase = 'play'
    }
    if (this.phase === 'fall' || this.phase === 'clear') {
      if ((this.clock -= dt) > 0) return
      if (this.phase === 'fall') this.phase = 'lost'
      else if (this.world.index === this.world.count - 1) this.phase = 'won'
      else {
        this.phase = 'choose'
        this.offers = Item.offer(p, this.world.rng)
      }
      return
    }
    if (this.phase !== 'play') return
    this.stats.seconds += dt
    if (input.press) {
      this.shotInput = 0.56
      this.pendingAim = input.aim ? point(input.aim) : null
    }
    if (p.blade.mode !== 'hand' && (!input.hold || input.press)) p.blade.released = true
    if (input.evade) this.swapInput = 0.16
    if (this.hitStop > 0) {
      this.hitStop -= dt
      return
    }
    if (this.slow > 0) {
      this.slow -= dt
      dt *= 0.42
    }
    this.time += dt
    this.world.elapsed += dt
    this.shotInput -= dt
    this.swapInput -= dt
    this.chain = Math.max(0, this.chain - dt)
    if (!this.chain) this.combo = 0
    const last = point(p)
    p.move(dt, m, input.aim || this.nearest(p))
    if (p.dash && p.has('pounce')) this.cut(last, p, 28, 6, 'dash', p.dashHit)
    if (this.swapInput > 0 && p.blade.mode === 'pinned') this.evade(input)
    this.weapon(dt, input)
    if (this.swapInput > 0) this.evade(input)
    for (const e of this.foes) e.advance(this, dt)
    this.deconflict(dt)
    this.hazards(dt)
    if (this.phase !== 'play') return
    const kingSlain = this.foes.some((e) => e.kind === 'king' && !e.hp)
    this.foes = this.foes.filter((e) => e.hp > 0)
    if (kingSlain || (!this.foes.length && this.world.lastWave)) {
      this.foes = []
      this.finishRoom()
    } else if (
      !this.world.lastWave &&
      (!this.foes.length || (this.foes.length === 1 && this.world.elapsed > 10))
    ) {
      this.wave()
    }
  }
}
