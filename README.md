# Emberfall · 返刃

This standalone action game revisits the black cat knight from Emberfall. It is a separate project. Its six arenas run in real time with a fixed simulation step of 1/120 s. Three difficulty settings change enemy timing, starting health and some encounters. The interface starts in Chinese. Use EN on the title screen to switch languages.

## Play or develop

The offline edition opens directly in a modern desktop browser. For this modular source distribution, use Node.js 24 or newer.

```sh
npm ci
npm test
npm run lint
npm start
```

Visit http://127.0.0.1:4186/ in a browser. The web root is dist/. No third-party runtime libraries or CDN requests are needed. To rebuild the single-file edition, run `node offline.mjs` at the project root. The result is written to the offline directory. The bundler is specific to this project's modules.

## Controls

| Action | Keyboard or mouse | Touch |
| --- | --- | --- |
| Move | WASD, arrows | Left stick |
| Throw and plant | Aim and hold left click, or hold J to auto aim | Hold Throw. Drag at the start to aim |
| Recall | Release the button. Wait for gold for a stronger return | Release Throw |
| Swap with a sword that is out | Space or right click | Swap |
| Dash when holding the sword | Space or right click | Dash |
| Pick a relic | 1, 2, 3 or click | Tap |
| Pause | Escape or P | Pause button |
| Guide | ? or the pause menu | Pause menu |
| Audio, fullscreen | M, F where available | Top controls |

Each room waits for movement or an attack. A swap cuts every enemy along the line. Lethal swaps and reflected projectiles immediately restore mobility. A return that hits several targets, a successful parry, a swap kill, destroying a shield or making hazards kill enemies adds charge. Five charges trigger five seconds of Overdrive.

1. On Moonrise, line up two bats on the first throw. Learn to reflect incoming fire.
2. In Powder Court, bait a charge into other enemies or barrels. Kegs hurt both sides.
3. Break the Starwell eyes' shields with charged returns, swaps or reflected shots.
4. In Echo Hall every recall creates a purple afterimage. It cuts the original path again and can hit both sides.
5. In Furnace Gate, leave the sword somewhere safe and use it to escape chain explosions.
6. At the Ash Throne, intercept the royal blade. The king can be stunned with his own weapon.

Choose one relic after each of the first five rooms. The red pact trades a heart of maximum health for power. A death lets you retry the current room with your existing build. Room points and counters roll back. Only high scores, language, sound and difficulty are stored between browser sessions.

## Code and tests

- Game owns the simulation, checkpoints, scoring and weapon collisions. Player manages movement, charges and the single sword. World and Location define the six arenas, seeded variations and wave iterators.
- Hazard implements enemy state transitions. Item defines the relic pool and persistent modifiers. The math module implements geometry and the seeded random generator.
- Painter draws the HTML canvas, while main manages the DOM menus and HUD. Controls converts keyboard and pointer events into input states. Sound uses Web Audio for synthesis and original sequencing. The text lives in words.js.
- The Vitest suite covers collision geometry, item offers, AI, sword interactions, room transitions, failure, recovery and simulated full runs at each difficulty. The control and audio tests use mocks. The scripted players in tests are never loaded by the game.
- The background paintings and sprite atlases were created for Emberfall using OpenAI image generation. The wordmark is an original SVG. The local Cinzel and IBM Plex Sans fonts include their license notices in dist/art.

AI tools assisted with development and preparation of the walkthrough.
