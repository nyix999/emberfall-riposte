import { it, expect, describe } from 'vitest'
import { Player } from '../dist/Player.js'
import { World, Location } from '../dist/World.js'
import { Item } from '../dist/Item.js'
import { dice, ray, fromLine, angle, dist } from '../dist/math.js'

describe('Player', () => {
  it('moves diagonally without gaining speed', () => {
    const p = new Player()
    const start = { x: p.x, y: p.y }
    p.move(0.1, { x: 1, y: 1 })
    expect(dist(start, p)).toBeCloseTo(26.6)
  })
  it('will not launch a second sword', () => {
    const p = new Player()
    expect(p.launch({ x: 440, y: 350 })).toBe(true)
    expect(p.launch({ x: 550, y: 350 })).toBe(false)
  })
  it('dashes with brief invincibility and shared cooldown', () => {
    const p = new Player()
    expect(p.dodge(0)).toBe(true)
    expect(p.inv).toBeGreaterThan(0)
    expect(p.dodge(0)).toBe(false)
    p.move(0.96, { x: 0, y: 0 })
    expect(p.inv).toBe(0)
  })
  it('lights overdrive for five seconds', () => {
    const p = new Player()
    p.charge(4)
    expect(p.hot).toBe(false)
    expect(p.charge(1)).toBe(true)
    expect(p.full).toBe(true)
    p.move(5, { x: 0, y: 0 })
    expect(p.hot).toBe(false)
  })
})
describe('World and Location', () => {
  it('generates reproducible waves of enemies', () => {
    const first = new World(23),
      second = new World(23)
    const p = new Player()
    first.enter(1)
    second.enter(1)
    for (let i = 0; i < 3; i++) expect([...first.nextWave(p, true)]).toEqual([...second.nextWave(p, true)])
    expect(first.lastWave).toBe(true)
  })
  it('resets the powder room independently of other runs', () => {
    const loc = new Location(1)
    loc.casks[0].fuse = 10
    expect(new Location(1).casks[0].fuse).toBe(0)
  })
  it('moves delayed spawns away from the current player', () => {
    const loc = new Location(3)
    const p = { x: 144, y: 180 }
    for (const e of loc.formation(1, p, dice(3), false)) expect(dist(e.at, p)).toBeGreaterThan(150)
  })
})
describe('Item', () => {
  it('prevents duplicate rewards even when all five pacts are taken', () => {
    const p = new Player(),
      r = dice(7)
    for (let i = 0; i < 5; i++) {
      const choices = Item.offer(p, r)
      expect(new Set(choices.map((x) => x.id)).size).toBe(3)
      expect(choices[2].bind(p)).toBe(true)
      expect(choices[2].bind(p)).toBe(false)
    }
    expect(p.max).toBe(1)
    expect(p.hp).toBe(1)
  })
  it('does not offer a fatal pact', () => {
    const p = new Player()
    p.max = 1
    expect(Item.offer(p, dice(7)).some((i) => i.pact)).toBe(false)
  })
  it('caps healing and activates the ward on room entry', () => {
    const p = new Player()
    new Item('bloom').bind(p)
    expect(p.hp).toBe(8)
    new Item('ward').bind(p)
    p.reset({ x: 500, y: 300 })
    expect(p.guard).toBe(true)
    p.guard = false
    p.wardTime = 1
    p.move(1, { x: 0, y: 0 })
    expect(p.guard).toBe(true)
  })
})
describe('collision geometry', () => {
  it('traces a finite segment, including a segment of length zero', () => {
    const a = { x: 0, y: 0 },
      b = { x: 10, y: 0 }
    expect(fromLine({ x: 3, y: 4 }, a, b)).toBe(4)
    expect(fromLine({ x: 3, y: 4 }, a, a)).toBe(5)
    expect(fromLine({ x: 13, y: 4 }, a, b)).toBe(5)
  })
  it('clamps throws at the wall without changing angle', () => {
    const a = { x: 240, y: 350 }
    const end = ray(a, 0.4)
    expect(angle(a, end)).toBeCloseTo(0.4)
    expect(end.y).toBe(567)
  })
})
