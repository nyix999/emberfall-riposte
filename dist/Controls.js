import { W, H, offset } from './math.js'
const keyMap = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD']
}
const casting = ['KeyJ', 'KeyZ']
const evadeKeys = ['Space', 'ShiftLeft', 'ShiftRight', 'KeyK', 'KeyX']
const accepted = [...Object.values(keyMap).flat(), ...casting, ...evadeKeys]

export class Controls {
  constructor(canvas, active, command) {
    this.canvas = canvas
    this.active = active
    this.command = command
    this.stick = document.getElementById('joystick')
    this.knob = document.getElementById('knob')
    this.shoot = document.getElementById('throw')
    this.evade = document.getElementById('shift')
    this.pointers = new Map()
    this.clear()
    window.addEventListener('keydown', (e) => this.key(e))
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    for (const el of [canvas, this.stick, this.shoot, this.evade]) {
      el.addEventListener('pointerdown', (e) => this.start(el, e))
      el.addEventListener('pointermove', (e) => this.move(el, e))
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        el.addEventListener(name, (e) => this.end(e))
      }
      el.addEventListener('contextmenu', (e) => e.preventDefault())
    }
    canvas.addEventListener('pointerleave', () => {
      if (!this.pointers.size) this.cursor = null
    })
    // Browsers treat a left/right mouse chord as one pointer. Handle the second button too.
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 2 && this.active()) this.evadeEdge = true
    })
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0)
        for (const [id, t] of this.pointers) {
          if (t.el === canvas && t.mouse) this.pointers.delete(id)
        }
    })
  }
  clear() {
    this.keys = new Set()
    this.pointers.clear()
    this.pending = 0
    this.lastAim = null
    this.evadeEdge = this.fireEdge = false
    this.cursor = this.vector = this.fingerAim = null
    this.center()
    this.shoot.classList.remove('active')
    this.evade.classList.remove('active')
  }
  center() {
    this.vector = null
    this.knob.getAnimations().forEach((a) => a.cancel())
  }
  key(e) {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    const k = e.code
    if (this.active() && accepted.includes(k)) {
      e.preventDefault()
      if (e.repeat) return
      this.keys.add(k)
      if (casting.includes(k)) {
        this.fireEdge = true
        this.cursor = null
      }
      if (evadeKeys.includes(k)) this.evadeEdge = true
    } else if (!e.repeat) this.command(e)
  }
  start(el, e) {
    if (!this.active()) return
    if (el !== this.canvas || e.pointerType !== 'mouse') e.preventDefault()
    if (el === this.canvas && e.button === 2) {
      this.evadeEdge = true
      return
    }
    if (e.button !== 0) return
    el.setPointerCapture(e.pointerId)
    const mouse = e.pointerType === 'mouse'
    this.pointers.set(e.pointerId, { el, mouse, x: e.clientX, y: e.clientY })
    if (el === this.evade) this.evadeEdge = true
    if (el === this.shoot) this.pending = performance.now() + 135
    if (el === this.canvas) this.fireEdge = true
    if (el !== this.canvas) {
      this.cursor = null
      el.classList.add('active')
    }
    this.move(el, e)
  }
  move(el, e) {
    if (!this.active()) return
    const pointer = this.pointers.get(e.pointerId)
    const rect = el.getBoundingClientRect()
    if (el === this.canvas) {
      if (e.pointerType === 'mouse' || pointer)
        this.cursor = {
          x: ((e.clientX - rect.left) * W) / rect.width,
          y: ((e.clientY - rect.top) * H) / rect.height
        }
    } else if (pointer && el === this.stick) {
      const x = e.clientX - rect.left - rect.width / 2,
        y = e.clientY - rect.top - rect.height / 2
      const d = Math.hypot(x, y),
        limit = Math.max(d, rect.width * 0.28)
      this.vector = d < 5 ? null : { x: x / limit, y: y / limit }
      const transform = 'translate(' + (x / limit) * 63 + '%,' + (y / limit) * 63 + '%)'
      this.knob.getAnimations().forEach((a) => a.cancel())
      this.knob.animate([{ transform }, { transform }], { duration: 1, fill: 'forwards' })
    } else if (pointer && el === this.shoot) {
      const x = e.clientX - pointer.x,
        y = e.clientY - pointer.y
      this.fingerAim = Math.hypot(x, y) > 15 ? Math.atan2(y, x) : null
    }
  }
  end(e) {
    const p = this.pointers.get(e.pointerId)
    if (!p) return
    this.pointers.delete(e.pointerId)
    p.el.classList.remove('active')
    if (p.el === this.stick) this.center()
    if (p.el === this.shoot) {
      if (this.pending) {
        this.fireEdge = true
        this.lastAim = this.fingerAim
        this.pending = 0
      }
      this.fingerAim = null
    }
    if (!p.mouse && p.el === this.canvas) this.cursor = null
  }
  sample(hero) {
    const down = (names) => Number(names.some((k) => this.keys.has(k)))
    const move = this.vector || {
      x: down(keyMap.right) - down(keyMap.left),
      y: down(keyMap.down) - down(keyMap.up)
    }
    const hold =
      !!down(casting) || [...this.pointers.values()].some((p) => p.el === this.shoot || p.el === this.canvas)
    if (this.pending && (performance.now() >= this.pending || this.fingerAim !== null)) {
      this.fireEdge = true
      this.pending = 0
    }
    const a = this.fingerAim ?? this.lastAim
    const aim = a !== null ? offset(hero, a, 481) : this.cursor
    this.lastAim = null
    const input = { move, aim, hold, press: this.fireEdge, evade: this.evadeEdge }
    this.fireEdge = this.evadeEdge = false
    return input
  }
}
