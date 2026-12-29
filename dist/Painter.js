import { W, H, TAU, angle, point, dist, ray, offset, clamp } from './math.js'
const ice = '#6ffdf5',
  gold = '#ffce52',
  rose = '#ff4263',
  pearl = '#fff6ce'
const rects = {
  cat: [32, 42, 255, 250],
  run1: [326, 47, 278, 243],
  run2: [640, 68, 266, 224],
  run3: [951, 47, 271, 245],
  up: [53, 338, 223, 265],
  down: [340, 338, 249, 265],
  dash: [633, 373, 278, 215],
  sleep: [945, 357, 283, 246],
  bull: [23, 629, 272, 284],
  bow: [340, 657, 268, 244],
  eye: [642, 648, 271, 251],
  barrel: [989, 656, 211, 251],
  flap: [5, 1022, 308, 163],
  cast: [348, 916, 247, 326],
  lord: [620, 909, 303, 326],
  rage: [934, 923, 306, 311],
  bat: [323, 83, 307, 182, 1],
  mage: [638, 21, 269, 304, 1],
  king: [912, 0, 327, 325, 1],
  sword: [32, 649, 276, 271, 1]
}
export async function artwork() {
  const entries = Object.entries({
    keep: 'art/keep.png',
    bridge: 'art/bridge.png',
    well: 'art/well.png',
    throne: 'art/throne.png',
    cat: 'art/cast.png',
    first: 'art/sprites.png'
  })
  const art = {}
  await Promise.all(
    entries.map(
      ([key, url]) =>
        new Promise((resolve) => {
          const img = new Image()
          img.onload = () => {
            art[key] = img
            resolve()
          }
          img.onerror = resolve
          img.src = url
        })
    )
  )
  // Cache normal and white silhouettes; no full-frame filters inside the draw loop.
  const sprites = {}
  for (const [id, [x, y, w, h, old]] of Object.entries(rects)) {
    const src = old ? art.first : art.cat
    const bmp = document.createElement('canvas')
    bmp.width = 176
    bmp.height = Math.round((h / w) * 176)
    const ctx = bmp.getContext('2d')
    if (src) ctx.drawImage(src, x, y, w, h, 0, 0, bmp.width, bmp.height)
    sprites[id] = bmp
    const mask = document.createElement('canvas')
    mask.width = bmp.width
    mask.height = bmp.height
    const mc = mask.getContext('2d')
    mc.drawImage(bmp, 0, 0)
    mc.globalCompositeOperation = 'source-in'
    mc.fillStyle = '#fffaea'
    mc.fillRect(0, 0, bmp.width, bmp.height)
    sprites[id + 'White'] = mask
  }
  return { art, sprites, loaded: entries.every(([k]) => art[k]) }
}

export class Painter {
  constructor(canvas, assets, word) {
    this.canvas = canvas
    this.c = canvas.getContext('2d', { alpha: false })
    this.art = assets.art
    this.tex = assets.sprites
    this.word = word
    this.t = 0
    this.fx = []
    this.bits = []
    this.trail = []
    this.lastLabel = {}
    this.light = new Map()
    this.resize()
  }
  resize() {
    const w = this.canvas.clientWidth || W
    const factor = w * window.devicePixelRatio > 1200 ? 1.5 : 1
    this.canvas.width = W * factor
    this.canvas.height = H * factor
    this.c.setTransform(factor, 0, 0, factor, 0, 0)
    this.c.imageSmoothingEnabled = true
  }
  reset() {
    this.fx.length = this.bits.length = this.trail.length = 0
    this.lastLabel = {}
  }
  line(a, b, col, width = 2) {
    const c = this.c
    c.strokeStyle = col
    c.lineWidth = width
    c.beginPath()
    c.moveTo(a.x, a.y)
    c.lineTo(b.x, b.y)
    c.stroke()
  }
  circle(p, r, col, width = 0, part = 1) {
    const c = this.c
    c.beginPath()
    c.arc(p.x, p.y, Math.max(0, r), -TAU / 4, (part - 0.25) * TAU)
    if (width) {
      c.lineWidth = width
      c.strokeStyle = col
      c.stroke()
    } else {
      c.fillStyle = col
      c.fill()
    }
  }
  glow(p, r, col, strength = 1) {
    const c = this.c
    if (!this.light.has(col)) {
      const img = document.createElement('canvas')
      img.width = img.height = 160
      const ctx = img.getContext('2d'),
        gr = ctx.createRadialGradient(80, 80, 0, 80, 80, 80)
      gr.addColorStop(0, col)
      gr.addColorStop(0.35, col + '88')
      gr.addColorStop(1, col + '00')
      ctx.fillStyle = gr
      ctx.fillRect(0, 0, 160, 160)
      this.light.set(col, img)
    }
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha *= strength
    c.drawImage(this.light.get(col), p.x - r, p.y - r, r * 2, r * 2)
    c.restore()
  }
  text(p, s, col = pearl, sz = 17) {
    const c = this.c
    c.font = 'bold ' + sz + 'px Plex, system-ui, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.strokeStyle = '#080c1de0'
    c.lineWidth = 4
    c.strokeText(s, p.x, p.y)
    c.fillStyle = col
    c.fillText(s, p.x, p.y)
  }
  sprite(id, p, w, face = 1, flash = 0, rot = 0) {
    const src = this.tex[id],
      h = (w * src.height) / src.width,
      c = this.c
    c.save()
    c.translate(Math.round(p.x), Math.round(p.y))
    if (rot) c.rotate(rot)
    if (face === -1) c.scale(-1, 1)
    c.drawImage(src, -w / 2, -h / 2, w, h)
    if (flash) {
      c.globalAlpha *= flash
      c.drawImage(this.tex[id + 'White'], -w / 2, -h / 2, w, h)
    }
    c.restore()
  }
  shadow(at, w, dy = 20) {
    const c = this.c
    c.fillStyle = '#06061596'
    c.beginPath()
    c.ellipse(at.x, at.y + dy, w * 0.44, w * 0.135, 0, 0, TAU)
    c.fill()
  }
  sparkle(p, count, col, v = 180) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU,
        step = v * (0.24 + Math.random())
      const t = 0.17 + Math.random() * 0.32
      this.bits.push({
        ...point(p),
        vx: Math.cos(a) * step,
        vy: Math.sin(a) * step,
        life: t,
        t,
        size: 2 + Math.random() * 4,
        col: i % 5 ? col : '#fffde0'
      })
    }
  }
  effect(e) {
    const kind = e.type
    const colors = {
      replay: '#c88bff',
      pain: rose,
      hit: e.source === 'out' ? ice : gold,
      reflect: ice,
      shield: ice,
      boom: e.danger ? '#ff6128' : gold,
      swap: ice,
      arc: ice,
      pillar: rose,
      crash: gold,
      shatter: ice,
      kill: e.boss ? gold : '#fc9477',
      charged: gold,
      heal: '#60ffc6'
    }
    const col = colors[kind] || gold
    const count = {
      hit: 7,
      kill: e.boss ? 85 : 19,
      boom: 39,
      cast: 4,
      catch: 4,
      charged: 7,
      swap: 24,
      crash: 21,
      shatter: 19,
      reflect: 18,
      pain: 18,
      boost: 27,
      heal: 11,
      shield: 19,
      block: 4,
      reset: 11,
      roar: 50
    }[kind]
    if (count) this.sparkle(e, count, col, kind === 'boom' ? 360 : 213)
    const life = {
      replay: 0.32,
      hit: 0.38,
      boom: 0.41,
      kill: 0.25,
      swap: 0.28,
      reflect: 0.22,
      pillar: 0.28,
      arc: 0.16,
      crash: 0.32,
      roar: 0.6,
      boost: 0.39,
      shatter: 0.27
    }[kind]
    if (life) this.fx.push({ ...e, t: life, life, col })
    if (e.label && this.t - (this.lastLabel[e.label] ?? -2) > 0.57) {
      this.lastLabel[e.label] = this.t
      this.fx.push({ ...e, type: 'label', t: 0.76, life: 0.76, col: e.label === 'rage' ? rose : col })
    }
  }
  effects(dt) {
    const c = this.c
    for (const fx of this.fx) {
      const s = 1 - fx.t / fx.life,
        f = 1 - s
      c.save()
      c.globalAlpha = Math.min(1, 2 * f)
      if (fx.type === 'hit') {
        this.text(
          { x: fx.x + (fx.source === 'out' ? -16 : 17), y: fx.y - 20 - Math.sqrt(s) * 35 },
          String(fx.n),
          fx.col,
          fx.n > 6 ? 21 : 16
        )
      } else if (fx.type === 'label') {
        this.text({ x: clamp(fx.x, 86, W - 86), y: fx.y - 48 - 31 * s }, this.word(fx.label), fx.col, 18)
      } else if (fx.end) {
        this.line(fx, fx.end, fx.col + '30', 65 * f)
        this.line(fx, fx.end, fx.col + 'a9', 22 * f)
        this.line(fx, fx.end, '#fffde1', 6 * f)
        this.glow(fx.end, 75, fx.col, f)
      } else {
        const r = (fx.r || 54) * (1 - f * f)
        this.glow(fx, r, fx.col, 0.82 * f)
        this.circle(fx, r, fx.col, 4 * f)
        this.circle(fx, r * 0.7, pearl, 2 * f)
      }
      c.restore()
      fx.t -= dt
    }
    this.fx = this.fx.filter((e) => e.t > 0)
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (const p of this.bits) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += dt * 210
      const s = (p.size * p.t) / p.life
      c.fillStyle = p.col
      c.fillRect(Math.round(p.x), Math.round(p.y), s, s)
      p.t -= dt
    }
    c.restore()
    this.bits = this.bits.filter((b) => b.t > 0).slice(-320)
  }
  warning(at, r, k) {
    this.circle(at, r, '#ff17482a')
    this.circle(at, r, '#ff527e', 2)
    this.circle(at, r * Math.max(0, k), '#ff834699', 3)
    this.circle(at, 7, rose, 2)
  }
  telegraphs(g) {
    const c = this.c
    for (const z of g.zones) {
      const k = 1 - z.t / z.delay
      if (z.end) {
        this.line(z, z.end, '#ff356746', z.r * 2)
        this.line(z, z.end, '#ff4768', 2 + k * 8)
      } else this.warning(z, z.r, k)
    }
    for (const e of g.foes) {
      if (e.state === 'spawn') {
        this.circle(e, e.r + 15, '#cc9cff', 3, e.progress)
        this.glow(e, 72, '#794dff', 0.55)
      }
      if (e.state === 'leap') this.warning(e.landing, 105, e.progress)
      if (e.state !== 'wind') continue
      if (e.move === 'rush' || e.move === 'shoot' || e.move === 'royal') {
        const heavy = e.move === 'rush' && e.kind !== 'bat'
        const end = e.move === 'royal' ? ray(e, angle(e, g.hero)) : e.dest
        this.line(e, end, '#ff315b3e', heavy ? 68 : 17)
        c.setLineDash([11, 8])
        c.lineDashOffset = -this.t * 66
        this.line(e, end, '#ff6478', heavy ? 4 : 2)
        c.setLineDash([])
        if (heavy || e.move === 'royal') {
          const normal = angle(e, end) + Math.PI / 2
          const w = heavy ? 34 : 10
          for (const sign of [-1, 1])
            this.line(offset(e, normal, w * sign), offset(end, normal, w * sign), '#ff6d70b0', 2)
        }
      }
      this.circle(e, e.r + 13, rose, 3, e.progress)
    }
    for (const q of g.orbs)
      if (q.royal && !q.ally) {
        this.line(q, q.owner, '#ff2a4a88', 3)
      }
    for (const k of g.world.place.casks) if (k.fuse) this.warning(k, 138, 1 - k.fuse / 0.44)
    for (const e of g.echoes) this.line(e, e.end, '#9affff8c', 4)
    for (const r of g.mirrors) {
      const k = 1 - r.t / r.max
      this.line(r, r.end, '#ad45fa3a', 54)
      this.line(r, r.end, '#cf74ff9c', 3)
      this.line(r.end, offset(r.end, angle(r.end, r), dist(r, r.end) * k), '#f9b5ff', 6)
      c.save()
      c.globalAlpha = 0.63
      this.glow(r.end, 54, '#b157ff', 1)
      this.sprite('cat', r.end, 55, r.face, 0.41)
      c.restore()
      this.circle(r.end, 34, '#ffabea', 3, k)
    }
  }
  enemy(e) {
    const t = this.t,
      c = this.c,
      k = e.kind
    const preparing = e.state === 'wind'
    const at = point(e)
    if (e.state === 'leap') return
    const aerial = ['bat', 'eye', 'mage'].includes(k)
    const w = { bat: 62, eye: 65, mage: 60, king: 119, bull: 85 }[k]
    this.shadow(at, w, aerial ? 24 : w * 0.36)
    if (aerial) at.y += Math.sin(t * 5 + e.id) * 4 - 6
    else at.y += Math.sin(t * 9 + e.id) * 1.6
    const id =
      k === 'bat'
        ? Math.sin(t * 21 + e.id) > 0
          ? 'flap'
          : 'bat'
        : k === 'bull'
          ? preparing || e.state === 'rush'
            ? 'bow'
            : 'bull'
          : k === 'mage'
            ? preparing
              ? 'cast'
              : 'mage'
            : k === 'king'
              ? e.enraged
                ? 'rage'
                : preparing
                  ? 'lord'
                  : 'king'
              : k
    if (k === 'king' || preparing) this.glow(at, w * 0.95, rose, preparing ? 0.54 : 0.28)
    if (e.chill) this.glow(at, w * 0.96, ice, 0.3)
    if (e.shell) {
      this.circle(at, 41, '#62e5ff38')
      this.circle(at, 42, ice, 2)
      for (let i = 0; i < 5; i++) this.circle(offset(at, t * 2 + (i * TAU) / 5, 42), 3, pearl)
    }
    c.save()
    if (e.state === 'spawn') c.globalAlpha = 0.24 + 0.64 * e.progress
    this.sprite(
      id,
      at,
      w,
      k === 'bull' ? -e.face : e.face,
      e.flash ? e.flash * 10 : 0,
      e.state === 'stun' ? 0.18 : 0
    )
    c.restore()
    if (e.mark) this.circle(at, 10, '#b0ff46', 3)
    if (e.state === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = (TAU * i) / 3 + t * 6
        this.circle({ x: at.x + Math.cos(a) * 20, y: at.y - w * 0.51 + Math.sin(a) * 5 }, 4, gold)
      }
    }
    if (k !== 'king' && e.hp < e.max) {
      const x = at.x - 20,
        y = at.y - w * 0.53 - 6
      c.fillStyle = '#09041c'
      c.fillRect(x - 2, y - 2, 44, 8)
      c.fillStyle = e.chill ? ice : '#ff6370'
      c.fillRect(x, y, (40 * e.hp) / e.max, 4)
    }
  }
  avatar(p, dead) {
    const bob = Math.sin(this.t * 4) * 1.8
    const at = { x: p.x, y: p.y + (p.speed ? Math.sin(p.run / 10) * 2 : bob) - 2 }
    this.shadow(p, 68, 25)
    this.glow(p, 65, p.hot ? gold : ice, p.hot ? 0.5 : 0.13)
    if (p.inv > 0 || p.hot) this.circle(p, 36, p.hot ? gold : ice, 1.7)
    const frame = dead
      ? 'sleep'
      : p.dash
        ? 'dash'
        : p.speed
          ? Math.abs(Math.cos(p.travel)) < 0.24
            ? Math.sin(p.travel) < 0
              ? 'up'
              : 'down'
            : ['run1', 'run2', 'run3', 'run2'][Math.floor(p.run / 24) % 4]
          : 'cat'
    if (p.dash || (p.hot && p.speed)) this.trail.push({ ...point(at), face: p.face, frame, t: this.t })
    const c = this.c
    c.save()
    this.trail = this.trail.filter((q) => this.t - q.t < 0.16).slice(-10)
    for (const q of this.trail) {
      c.globalAlpha = (1 - (this.t - q.t) / 0.16) * 0.25
      this.sprite(q.frame, q, 63, q.face, 0.34)
    }
    if (p.inv > 0.3) c.globalAlpha = Math.sin(this.t * 36) > 0.05 ? 0.55 : 1
    else c.globalAlpha = 1
    this.sprite(
      frame,
      at,
      frame === 'dash' ? 77 : frame === 'up' ? 47 : frame === 'down' ? 57 : 65,
      p.face,
      p.flash * 2.7
    )
    c.restore()
    if (!dead) {
      if (p.guard) {
        this.circle(p, 39, '#82ebff', 1.5)
        this.glow(offset(p, this.t * 2, 39), 17, ice)
      }
      if (p.blade.mode === 'hand' && !p.dash) {
        this.sprite(
          'sword',
          { x: at.x + p.face * 29, y: at.y + 10 },
          35,
          p.face,
          0,
          p.face * (0.1 + bob * 0.038)
        )
      }
      if (p.warp) {
        this.circle(p, 39, '#000a2094', 3)
        this.circle(p, 39, ice, 3, 1 - Math.min(1, p.warp / 1.25))
      }
      const y = at.y - 44
      c.fillStyle = p.hot ? gold : ice
      c.beginPath()
      c.moveTo(p.x - 6, y - 6)
      c.lineTo(p.x, y)
      c.lineTo(p.x + 6, y - 6)
      c.closePath()
      c.fill()
    }
  }
  cord(g, aim) {
    const p = g.hero,
      b = p.blade,
      c = this.c
    const ready = g.phase === 'ready'
    if (b.mode === 'hand') {
      const end = aim || g.nearest(p)
      if (end && !p.lock && (aim || ready)) {
        c.setLineDash([4, 9])
        c.lineDashOffset = -this.t * 22
        this.line(
          p,
          ray(p, angle(p, end), clamp(dist(p, end) + (aim ? 22 : 177), 165, 562)),
          ready ? '#ffefa3bc' : '#fff2c06e',
          2
        )
        c.setLineDash([])
      }
      return
    }
    const col = (b.mode === 'back' ? b.power : p.full) ? gold : ice
    if (b.mode !== 'back') {
      if (!p.warp) this.line(p, b, col + '25', 22)
      this.line(p, b, '#0011218a', 5)
      this.line(p, b, col, 2)
      c.setLineDash([6, 37])
      c.lineDashOffset = this.t * 81
      this.line(p, b, '#fffdee', 3)
      c.setLineDash([])
    }
    if (b.mode === 'pinned') {
      this.circle(b, 27, '#09102483')
      this.circle(b, 30, col, 3, Math.min(1, b.age / (p.has('frost') ? 0.32 : 0.62)))
      if (p.has('vortex')) this.circle(b, 150 + Math.cos(this.t * 6) * 40, '#53fff949', 2)
    }
    const last = b.trail.at(-1)
    if (!last || dist(b, last) > 3) b.trail.push({ ...point(b), t: this.t })
    b.trail = b.trail.filter((v) => this.t - v.t < 0.11)
    for (let i = 1; i < b.trail.length; i++) {
      const prev = b.trail[i - 1],
        next = b.trail[i]
      const factor = i / b.trail.length
      this.line(prev, next, col + '51', factor * (b.power ? 55 : 24))
      this.line(prev, next, col, factor * 8)
      this.line(prev, next, '#fffbe8', factor * 4)
    }
  }
  blade(p) {
    const b = p.blade
    if (b.mode === 'hand') return
    const col = (b.mode === 'back' ? b.power : p.full) ? gold : ice
    this.glow(b, 59, col, 0.78)
    const rot = b.mode === 'pinned' ? -0.68 + Math.sin(this.t * 5) * 0.09 : this.t * 23
    this.sprite('sword', b, 49, 1, 0, rot)
    if (col === gold) {
      this.circle(b, 6, '#fff4a6')
      this.glow(offset(b, this.t * 7, 25), 16, gold)
    }
  }
  orb(q) {
    const col = q.ally ? ice : rose
    if (q.royal) {
      this.glow(q, 83, col, 1)
      this.circle(q, 36, col, 2)
      this.sprite('sword', q, 68, 1, 0.16, this.t * 12)
      this.glow(q, 52, col, 0.89)
      this.line(offset(q, q.a + Math.PI, 59), q, col, 4)
      return
    }
    const tail = offset(q, q.a + Math.PI, 33)
    this.line(tail, q, col + '6b', 7)
    this.glow(q, 36, col, 0.88)
    this.circle(q, 11, col)
    this.circle(q, 7, q.ally ? '#cffeff' : '#ffaf60')
    this.circle(q, 4, '#fffce6')
  }
  draw(g, aim, dt) {
    this.t += dt
    const c = this.c,
      map = g.world.place.map,
      p = g.hero
    c.save()
    if (g.shake > 0) c.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake)
    c.fillStyle = '#121e35'
    c.fillRect(-6, -6, W + 12, H + 12)
    if (this.art[map]) c.drawImage(this.art[map], -3, -3, W + 6, H + 6)
    for (let i = 0; i < 41; i++) {
      const y = H - ((i * 90.54 + this.t * (16 + (i % 7))) % H)
      const x = (i * 83.17 + Math.sin(i + this.t * 0.7) * 18) % W
      const fire = map === 'throne'
      c.fillStyle = fire ? '#ffac51a3' : map === 'well' ? '#77fbde94' : '#ffda7e84'
      c.fillRect(x, y, (i % 3) + 1, (i % 3) + 1)
    }
    this.telegraphs(g)
    if (g.phase !== 'fall') this.cord(g, aim)
    for (const k of g.world.place.casks) {
      this.shadow(k, 48)
      this.sprite('barrel', k, 43, 1, k.fuse && Math.sin(65 * this.t) > 0 ? 0.57 : 0)
      this.glow({ x: k.x + 10, y: k.y - 24 }, 23, '#ff8327', 0.5)
    }
    for (const e of g.foes) this.enemy(e)
    this.avatar(p, ['fall', 'lost'].includes(g.phase))
    for (const q of g.orbs) this.orb(q)
    if (g.phase !== 'fall') this.blade(p)
    this.effects(dt)
    if (aim && g.phase !== 'clear') {
      this.circle(aim, 12, '#061128aa', 4)
      this.circle(aim, 12, pearl, 1.8)
      for (let i = 0; i < 4; i++)
        this.line(offset(aim, (i * TAU) / 4, 9), offset(aim, (i * TAU) / 4, 18), pearl, 2.4)
      this.circle(aim, 2, pearl)
    }
    c.restore()
    if (p.flash > 0) {
      c.strokeStyle = 'rgba(255,60,66,' + p.flash * 2 + ')'
      c.lineWidth = 22
      c.strokeRect(0, 0, W, H)
    }
  }
}
