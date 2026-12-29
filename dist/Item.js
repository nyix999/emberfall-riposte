// The third choice in the forge is a blood pact. It takes one heart of capacity.
export const regular = ['echo', 'frost', 'vortex', 'comet', 'pounce', 'ward', 'bloom', 'spark']
export const pacts = ['storm', 'razor', 'infinite', 'venom', 'reaper']
export class Item {
  constructor(id) {
    this.id = id
  }
  get pact() {
    return pacts.includes(this.id)
  }
  bind(hero) {
    if (hero.relics.has(this.id) || (this.pact && hero.max <= 1)) return false
    hero.relics.add(this.id)
    if (this.pact) hero.max--
    if (this.id === 'bloom') hero.max += 2
    hero.hp = Math.min(hero.max, hero.hp + (this.id === 'bloom' ? 3 : 1))
    return true
  }
  static offer(hero, rng) {
    const pick = (pool) => {
      const ids = pool.filter((id) => !hero.relics.has(id))
      return ids[Math.floor(rng() * ids.length)]
    }
    const a = pick(regular),
      b = pick(regular.filter((x) => x !== a))
    const c = hero.max > 1 ? pick(pacts) : pick(regular.filter((x) => x !== a && x !== b))
    return [a, b, c].map((id) => new Item(id))
  }
}
