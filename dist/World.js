import { dice, dist, keep } from './math.js'

// A formation is a group of [kind, x, y] triples. A new one enters after
// a clear, or when the last survivor has held the room for several seconds.
const rooms = [
  [
    'bridge',
    'rampart',
    [240, 350],
    [],
    [
      [
        ['bat', 536, 350],
        ['bat', 710, 350]
      ],
      [
        ['mage', 933, 316],
        ['bat', 669, 186],
        ['bat', 708, 502]
      ],
      [
        ['mage', 188, 201],
        ['mage', 923, 472],
        ['bat', 457, 489],
        ['bat', 815, 205]
      ]
    ]
  ],
  [
    'bridge',
    'powder',
    [411, 350],
    [
      [200, 349],
      [321, 189],
      [839, 480]
    ],
    [
      [
        ['bull', 930, 350],
        ['mage', 133, 350],
        ['bat', 751, 183]
      ],
      [
        ['bull', 164, 490],
        ['bat', 229, 160],
        ['mage', 853, 220],
        ['bat', 989, 421]
      ],
      [
        ['bull', 879, 205],
        ['bull', 252, 497],
        ['mage', 517, 159]
      ]
    ]
  ],
  [
    'well',
    'cistern',
    [555, 380],
    [
      [253, 233],
      [890, 480]
    ],
    [
      [
        ['eye', 543, 167],
        ['mage', 982, 343],
        ['mage', 145, 323],
        ['bat', 790, 206]
      ],
      [
        ['eye', 151, 201],
        ['eye', 924, 503],
        ['bat', 272, 518],
        ['bat', 427, 194],
        ['bat', 945, 200]
      ],
      [
        ['eye', 852, 210],
        ['mage', 208, 462],
        ['bull', 944, 472],
        ['bat', 272, 212]
      ]
    ]
  ],
  [
    'well',
    'mirrors',
    [564, 365],
    [
      [436, 237],
      [695, 472]
    ],
    [
      [
        ['mage', 171, 180],
        ['mage', 950, 180],
        ['mage', 171, 504],
        ['mage', 950, 504]
      ],
      [
        ['bull', 144, 180],
        ['bull', 959, 480],
        ['eye', 914, 161],
        ['eye', 169, 482]
      ],
      [
        ['mage', 157, 316],
        ['eye', 512, 522],
        ['mage', 972, 356],
        ['bull', 564, 152],
        ['bat', 803, 205],
        ['bat', 302, 439]
      ]
    ]
  ],
  [
    'throne',
    'forge',
    [288, 355],
    [
      [519, 351],
      [682, 351],
      [274, 191],
      [885, 490]
    ],
    [
      [
        ['bull', 912, 353],
        ['eye', 923, 193],
        ['mage', 832, 488],
        ['bat', 462, 204],
        ['bat', 421, 508]
      ],
      [
        ['bull', 199, 495],
        ['bull', 823, 192],
        ['mage', 149, 187],
        ['mage', 995, 478],
        ['bat', 674, 514]
      ],
      [
        ['eye', 901, 343],
        ['eye', 189, 361],
        ['bull', 558, 161],
        ['mage', 339, 512],
        ['mage', 831, 502],
        ['bat', 640, 415]
      ]
    ]
  ],
  ['throne', 'king', [556, 495], [], [[['king', 558, 213]]]]
]
export class Location {
  constructor(index) {
    const [map, name, start, casks, waves] = rooms[index]
    this.map = map
    this.name = name
    this.start = { x: start[0], y: start[1] }
    this.casks = casks.map(([x, y]) => ({ x, y, r: 21, fuse: 0 }))
    this.waves = waves
  }

  *formation(n, hero, random, hard) {
    let i = 0
    for (const [kind, x, y] of this.waves[n]) {
      const p = { x, y }
      if (this.name !== 'king' && this.name !== 'powder' && n > 0) {
        p.x += random() * 60 - 30
        p.y += random() * 50 - 25
      }
      if (dist(hero, p) < 166 && kind !== 'king') {
        p.x = hero.x < 560 ? 910 : 202
        p.y = 155 + random() * 370
      }
      yield { kind, at: keep(p, 14), delay: i++ * 0.105 }
    }
    if (hard && this.name !== 'king' && n > 0) {
      yield { kind: n === 2 ? 'eye' : 'mage', at: { x: hero.x < 560 ? 957 : 160, y: 343 }, delay: 0.6 }
    }
  }
}

export class World {
  constructor(seed) {
    this.seed = seed
    this.rng = dice(seed)
    this.index = -1
    this.count = rooms.length
  }
  enter(index) {
    this.index = index
    this.place = new Location(index)
    this.wave = -1
    this.elapsed = 0
    return this.place
  }
  nextWave(hero, hard) {
    this.elapsed = 0
    return this.place.formation(++this.wave, hero, this.rng, hard)
  }
  get lastWave() {
    return this.wave + 1 === this.place.waves.length
  }
}
