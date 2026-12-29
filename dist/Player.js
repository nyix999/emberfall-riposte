import { angle, dist, keep, offset, point } from './math.js'
export class Player {
  constructor(difficulty = 1) {
    this.hp = this.max = [9, 6, 4][difficulty]
    this.relics = new Set()
    this.meter = 0
    this.reset({ x: 240, y: 350 })
  }
  has(id) {
    return this.relics.has(id)
  }
  reset(at) {
    Object.assign(this, point(at), {
      face: 1,
      speed: 0,
      aim: 0,
      run: 0,
      inv: 0,
      flash: 0,
      warp: 0,
      lock: 0,
      dash: 0,
      boost: 0,
      guard: this.has('ward'),
      wardTime: 0
    })
    this.blade = { ...point(at), mode: 'hand', age: 0, trail: [] }
  }
  get hot() {
    return this.boost > 0
  }
  get full() {
    return this.hot || this.blade.age >= (this.has('frost') ? 0.32 : 0.62)
  }
  move(dt, axes, aim) {
    for (const k of ['inv', 'flash', 'warp', 'lock', 'dash', 'boost', 'wardTime'])
      this[k] = Math.max(0, this[k] - dt)
    if (this.has('ward') && !this.wardTime) this.guard = true
    const length = Math.hypot(axes.x, axes.y)
    const a = this.dash ? this.dashAngle : Math.atan2(axes.y, axes.x)
    this.travel = a
    this.speed = this.dash ? 1110 : (this.hot ? 326 : 266) * Math.min(1, length)
    if (this.speed) {
      Object.assign(this, keep(offset(this, a, this.speed * dt)))
      this.run += this.speed * dt
      if (Math.abs(Math.cos(a)) > 0.22) this.face = Math.sign(Math.cos(a))
    }
    if (aim) {
      this.aim = angle(this, aim)
      if (!length && Math.abs(aim.x - this.x) > 10) this.face = Math.sign(aim.x - this.x)
    } else if (length) this.aim = a
  }
  launch(target) {
    if (this.lock || this.blade.mode !== 'hand') return false
    this.blade = {
      ...point(this),
      mode: 'out',
      goal: point(target),
      age: 0,
      hit: new Set(),
      trail: [],
      success: 0
    }
    this.face = target.x >= this.x ? 1 : -1
    return true
  }
  // Switching ends leaves the blade behind. The return path keeps following the cat.
  exchange() {
    const b = this.blade
    if (this.warp > 0 || !['out', 'pinned'].includes(b.mode) || dist(this, b) < 48) return false
    const old = point(this)
    Object.assign(this, point(b))
    Object.assign(b, old, { mode: 'pinned', trail: [] })
    this.inv = Math.max(this.inv, 0.26)
    this.warp = this.hot ? 0.19 : this.has('infinite') ? 0.48 : 1.25
    this.dash = 0
    return true
  }
  dodge(a) {
    if (this.warp > 0 || this.dash) return false
    this.dashAngle = a
    this.dash = 0.14
    this.inv = Math.max(this.inv, 0.25)
    this.warp = this.hot ? 0.24 : 0.79
    this.dashHit = new Set()
    return true
  }
  charge(points) {
    if (this.hot) return false
    this.meter += points
    if (this.meter < 5) return false
    this.meter = 0
    this.boost = 5
    this.warp = 0
    return true
  }
}
