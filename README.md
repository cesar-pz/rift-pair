# Rift Pair

Two robots, linked portals, one way up.

Rift Pair is a small co-op portal puzzle platformer in pixel art. Two robots climb out of an underground test facility, one floor per chamber, by firing portals that keep their momentum. Each chapter unlocks more portals. Play with a friend on one keyboard, with gamepads, or solo by switching between the robots.

**Play it:** https://cesar-pz.github.io/rift-pair/

![Blue and Orange in the first chamber, with a portal on each side of the room](docs/screenshot.png)

## Features

- 6 chambers across four floors, from Sublevel 9 (−412 m) up to the surface
- Portal progression: a shared link (one portal each, linked to your partner), then your own pair, then a three-portal relay where the newest portal is always the exit
- Cubes, buttons, doors, acid and fizzler fields
- 1-player mode: control both robots and switch with Tab
- A **level editor** whose chambers are shared as plain links. The whole level lives in the URL, so there is no server and no account

## Controls

| | Blue | Orange |
|---|---|---|
| Move / jump | A D / W | ← → / ↑ |
| Aim | Q E or mouse | , . |
| Fire | F or left click | / |
| Switch portal (hold to clear yours) | R or right click | M |
| Pick up / drop a weight | S | ↓ |

Esc pauses, Backspace restarts. In 1-player mode, Tab switches robots. Gamepads: stick moves, A jumps, right stick aims, RT fires, LB switches (hold to clear), X grabs, B switches robot in 1-player mode.

## Sharing chambers

Open the [level editor](https://cesar-pz.github.io/rift-pair/#edit), paint a chamber, use **Test play** to check it can be solved, then **Copy play link**. Links look like `…/rift-pair/#play=z…`: the level is JSON, deflate-compressed and base64url-encoded into the hash (about 250 characters for a full room). `#edit=…` opens the same chamber in the editor.

## Running it locally

There is no build step. ES modules need to be served over HTTP, so from the repo root:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Tests

The simulation has no DOM dependencies, so the tests run in plain Node (18+). They replay a solution for every campaign chamber and guard against exploits found in playtesting:

```sh
npm test        # same as: node --test tests/
```

## Project layout

```
index.html        page shell, overlays, editor panel
css/style.css     cabinet, pixel buttons, layout
src/config.js     physics constants, portal modes, tile legend
src/sim.js        level parsing, portals, physics, hazards (no DOM)
src/levels.js     campaign chambers and the sandbox
src/art.js        palette, sprites as character grids, tile and backdrop painters
src/render.js     draws a game state at 16 px per tile, particles, transitions
src/input.js      keyboard, mouse, gamepads, 1-player switching
src/audio.js      synthesized sound effects (Web Audio, no files)
src/share.js      level <-> link encoding, validation
src/editor.js     level editor
src/main.js       routing, campaign flow, HUD, main loop
tests/            node:test suite
docs/DESIGN.md    design notes, level format, portal rules
```

## Contributing

New chambers are the most welcome contribution. Build one in the editor, then open an issue or pull request with its play link and the intended solution. Please add a replay to `tests/sim.test.mjs` for campaign chambers. See [docs/DESIGN.md](docs/DESIGN.md) for the map format and the level design rules learned so far.

## Credits

Made in the spirit of the browser puzzle games of the Flash era. All art, sound and levels are original. Rift Pair is not affiliated with any other game or company.

## License

[MIT](LICENSE)
