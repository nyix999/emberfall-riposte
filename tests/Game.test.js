import { describe, it, expect } from 'vitest'
import { Game } from '../dist/Game.js'
import { point, offset, fromLine, angle, dist } from '../dist/math.js'
const dt = 1 / 120
function frames(g, n, input = {}) {
  for (let i = 0; i < n; i++) g.tick(dt, input)
}
function throwSword(g) {
  g.tick(dt, { aim: { x: 711, y: 350 }, press: true, hold: true })
  frames(g, 80, { hold: true })
}
describe('single sword', () => {
  it('waits for a decision and holds a shot until release', () => {
    const g = new Game()
    frames(g, 480)
    expect(g.time).toBe(0)
    throwSword(g)
    expect(g.hero.blade.mode).toBe('pinned')
    expect(g.hero.full).toBe(true)
    expect(g.foes.map((e) => e.hp)).toEqual([2, 2])
    frames(g, 58)
    expect(g.stats.kills).toBe(2)
    expect(g.hero.blade.mode).toBe('hand')
    expect(g.world.wave).toBe(1)
  })
  it('swaps ends, cuts the full segment and refunds a lethal swap', () => {
    const g = new Game()
    throwSword(g)
    const anchor = point(g.hero.blade),
      hero = point(g.hero)
    g.tick(dt, { evade: true, hold: true })
    expect(point(g.hero)).toEqual(anchor)
    expect(point(g.hero.blade)).toEqual(hero)
    expect(g.hero.warp).toBe(0)
    expect(g.stats.swaps).toBe(2)
    expect(g.hero.inv).toBeGreaterThan(0)
  })
  it('never cancels a release when the next input arrives early', () => {
    const g = new Game()
    g.tick(dt, { press: true, hold: true })
    frames(g, 20)
    g.tick(dt, { press: true, hold: true })
    frames(g, 30, { hold: true })
    expect(g.hero.blade.mode).toBe('back')
  })
  it('can parry on a planted sword and never parries the same shot twice', () => {
    const g = new Game()
    throwSword(g)
    const q = g.shoot(g.foes[0], 0, 100)
    Object.assign(q, point(g.hero.blade))
    g.hero.warp = 0.7
    frames(g, 3, { hold: true })
    expect(q.ally).toBe(true)
    expect(g.stats.reflected).toBe(1)
    expect(g.hero.warp).toBe(0)
  })
  it('delays Echo Hall damage until the echo fires, then hits both sides', () => {
    const g = new Game()
    g.enter(3)
    g.tick(dt, { press: true, hold: true, aim: { x: 770, y: 365 } })
    frames(g, 64)
    expect(g.mirrors).toHaveLength(1)
    const e = g.foes[0]
    Object.assign(e, point(g.hero))
    g.hazards(1.3)
    expect(g.hero.hp).toBe(5)
    expect(e.hp).toBe(0)
    expect(g.mirrors).toHaveLength(0)
  })
  it('can evade a violet echo by stepping off its path', () => {
    const g = new Game()
    g.enter(3)
    g.tick(dt, { press: true, aim: { x: 770, y: 365 } })
    frames(g, 64)
    g.hero.y += 70
    g.hazards(1.3)
    expect(g.hero.hp).toBe(6)
  })
})
describe('Hazards and friendly fire', () => {
  it('bounces a royal blade back to stun its owner', () => {
    const g = new Game()
    g.enter(5)
    const e = g.foes[0]
    e.move = 'royal'
    e.attack(g)
    const q = g.orbs[0]
    expect(q.royal).toBe(true)
    q.y += 130
    g.reflect(q)
    for (let i = 0; i < 24; i++) g.hazards(dt)
    expect(e.state).toBe('stun')
    expect(e.hp).toBe(e.max - 38)
  })
  it('does not allow a wave of reflected bolts to skip crownfire', () => {
    const g = new Game()
    g.enter(5)
    const king = g.foes[0]
    g.hit(king, 500, 'back')
    expect(king.hp).toBe(king.max / 2)
    king.advance(g, dt)
    expect(king.enraged).toBe(true)
    expect(king.active).toBe(false)
    expect(g.foes).toHaveLength(3)
  })
  it('telegraphs the king’s drop location and sword lanes', () => {
    const g = new Game()
    g.enter(5)
    const king = g.foes[0]
    king.pattern = 3
    king.scheme(g, 0)
    expect(king.landing).toEqual(point(g.hero))
    king.scheme(g, 0)
    expect(g.zones.length).toBeGreaterThan(3)
  })
  it('does not spawn a nova on top of the king', () => {
    const g = new Game()
    g.enter(5)
    const king = g.foes[0]
    king.burst(g, 12)
    expect(g.orbs.every((q) => dist(q, king) > 64)).toBe(true)
  })
  it('rams a mage and hits a wall after missing the player', () => {
    const g = new Game()
    g.enter(1)
    const [b, m] = g.foes
    g.world.place.casks = []
    b.warn(g, 'rush', 0, Math.PI)
    g.hero.y = 480
    for (let i = 0; i < 155; i++) b.advance(g, dt)
    expect(b.state).toBe('stun')
    expect(m.hp).toBe(0)
    expect(g.stats.collateral).toBe(1)
  })
  it('detonates nearby barrels in sequence and allows only one hit during invulnerability', () => {
    const g = new Game()
    g.phase = 'play'
    const a = { x: 265, y: 350, fuse: 0.01 },
      b = { x: 330, y: 350, fuse: 0 }
    g.world.place.casks = [a, b]
    g.hazards(0.02)
    expect(b.fuse).toBeGreaterThan(0)
    g.hazards(0.14)
    expect(g.world.place.casks).toHaveLength(0)
    expect(g.hero.hp).toBe(5)
  })
  it('requires a strong hit on an eye shield', () => {
    const g = new Game()
    g.enter(2)
    const e = g.foes[0]
    g.hit(e, 5, 'back')
    expect(e.hp).toBe(e.max)
    g.hero.blade.power = true
    g.hit(e, 8, 'back')
    expect(e.shell).toBe(false)
    expect(e.hp).toBe(2)
  })
  it('restores a checkpoint without farming points', () => {
    const g = new Game()
    g.stats.score = 500
    g.enter(2)
    g.phase = 'play'
    g.stats.score += 300
    g.hero.hp = 1
    g.hurt('orb')
    frames(g, 90)
    expect(g.phase).toBe('lost')
    g.retry()
    expect(g.phase).toBe('ready')
    expect(g.stats.score).toBe(500)
    expect(g.hero.hp).toBe(6)
    expect(g.world.index).toBe(2)
  })
})
function bot(game, strategy, i) {
  const p = game.hero,
    b = p.blade
  const e = game.nearest(p)
  const input = { press: i % 25 === 0, hold: false }
  if (strategy === 'still') return input
  if (strategy === 'passive') return { move: { x: -1, y: 0 } }
  const a = i * 0.0103
  input.move = { x: Math.cos(a), y: Math.sin(a) }
  if (strategy === 'circle') return input
  const r = i * 0.0058
  input.move = { x: 560 + 331 * Math.cos(r) - p.x, y: 349 + 154 * Math.sin(r) - p.y }
  const isWarned = game.foes.some(
    (o) =>
      (((o.state === 'wind' && o.move === 'rush' && o.t < 0.21) || o.state === 'rush') &&
        fromLine(p, o, o.dest) < 60) ||
      (o.state === 'leap' && dist(p, o.landing) < 122 && o.t < 0.18)
  )
  const danger =
    game.orbs.some((o) => !o.ally && dist(o, p) < 70) ||
    game.zones.some((o) => o.t < 0.22 && (o.end ? fromLine(p, o, o.end) : dist(p, o)) < o.r + 4) ||
    isWarned
  input.press = b.mode === 'hand' && !p.lock
  if (e) input.aim = offset(e, angle(p, e), 54)
  input.hold = input.press || (b.age < 0.64 && b.mode !== 'hand')
  input.evade =
    !p.warp &&
    ((b.mode === 'pinned' && game.foes.some((o) => o.active && fromLine(o, p, b) < o.r + 35 && o.hp <= 7)) ||
      danger)
  return input
}
describe('end to end, real rules and ordinary aim/move/button inputs', () => {
  it.each([0, 1, 2])('completes six rooms on difficulty %i using charge and swaps', (level) => {
    const g = new Game(level, 1234)
    let rooms = 0
    for (let i = 0; i < 34000; i++) {
      g.tick(dt, bot(g, 'active', i))
      if (g.phase === 'choose') {
        rooms++
        const bloom = g.offers.findIndex((o) => o.id === 'bloom')
        g.choose(Math.max(0, bloom))
      }
      if (g.phase === 'won' || g.phase === 'lost') break
      g.events.length = 0
    }
    expect(rooms).toBe(5)
    expect(g.phase).toBe('won')
    expect(g.stats.swaps).toBeGreaterThan(5)
    expect(g.stats.reflected).toBeGreaterThan(0)
  })
  it('cannot coast through the game while standing still', () => {
    const g = new Game(1, 1234)
    for (let i = 0; i < 9000; i++) {
      g.tick(dt, bot(g, 'still', i))
      if (g.phase === 'choose') g.choose(0)
      if (g.phase === 'lost') break
    }
    expect(g.phase).toBe('lost')
  })
})
