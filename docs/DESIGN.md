# Rift Pair: design notes

## Premise

Two maintenance robots, Blue and Orange, start at the bottom of an underground test facility and climb out, one floor per chamber. The story is told only through the environment:

- the HUD's floor and depth readout (Sublevel 9, −412 m … Surface, 0 m)
- the backdrop theme: `deep` (sodium lamps), `mid` (freight), `high` (ventilation, cooler light), `surface` (dawn sky, a distant city)
- notes scratched on the walls by **Unit 7**, a robot who climbed out before you. Walk near one and it appears under the screen

There is no narrator and no dialogue. Keep it that way: one short note per chamber at most.

## Portal modes

| Mode | Slots per player | Linking |
|---|---|---|
| `half` | 1 | Blue's portal ↔ Orange's portal (forces co-op) |
| `pair` | 2 | each player's two portals link |
| `chain` | 3 | relay: entering any portal exits from the **most recently placed** other portal in that player's network |

One rule, `exitFor()` in `src/sim.js`, covers all three. Firing advances the selected slot, so pressing fire repeatedly cycles through your portals. Holding switch for 0.6 s clears your own portals.

### Portal rules

- A portal covers 2 tiles of one face. Floors and ceilings need 2 clear cells in front, walls 1.
- Portals can't overlap another portal on the same plane, including your partner's.
- Velocity is rotated from the entry's inward normal to the exit normal. Same-facing pairs (floor to floor) reflect the normal component instead, so walking onto a floor portal keeps your direction.
- On exit the normal speed is raised to at least `MINOUT` (180) and the total is capped at `MAXV` (1500). A 0.05 s cooldown stops re-entry.

## Map format

Maps are arrays of strings, one character per 32 px tile (drawn at 16 px). Campaign rooms are 30×17; shared levels can be up to 40×24.

| Char | Meaning |
|---|---|
| `#` | panel, takes portals |
| `X` | metal, no portals |
| `1` / `2` | panel that takes only Blue's / Orange's portals |
| `G` | ground (grass on top), no portals |
| `.` | empty |
| `a` / `b` | Blue / Orange start (the cell the feet stand in) |
| `c` | weight (cube) |
| `B` | floor button (the cell above the floor) |
| `D` | door: closed until **every** button is pressed; a closing door pushes bodies out |
| `E` | exit: both robots must be in an exit cell at once |
| `^` | acid: robots respawn, weights reset |
| `~` | fizzler: wipes the portals of the robot that touches it, resets weights |

Campaign entries also carry `id`, `chapter`, `floor`, `depth`, `theme`, `unlock` (message when a new mode starts), `hint`, and `notes: [{x, y, text}]`.

### Share link format

`#play=<code>` or `#edit=<code>`, where `code` is `z` + base64url(deflate-raw(JSON)) with JSON `{v:1, n:name, h:hint, m:mode, t:theme, map:"rows\njoined"}`. A `j` prefix means uncompressed JSON for browsers without `CompressionStream`. Decoded levels are untrusted: `sanitizeLevel()` clamps sizes, replaces unknown tiles and caps text lengths, and the page only ever renders their text with `textContent`.

## Level design rules learned in playtesting

1. **If both robots need the same surface, give each their own.** Portals can't overlap, so one robot's loop can block the other's. Terminal Velocity has two pits for this reason.
2. **Every button must need a weight, not a robot.** A partner can stand on a button, so a door that only one robot has to pass through is no puzzle. Make the room behind the door unreachable by portal (metal floor) and doors can't be propped open.
3. **Give a way back.** If a missed jump strands the robots, make sure a floor portal plus a ceiling portal can return them (Freefall).
4. **Running off a ledge carries you far.** At full speed a robot lands about six tiles out from a four-tile-high shelf. Say so in the hint.

## Architecture

The simulation (`src/sim.js`) is DOM-free: `createGame(level)` returns a state object and `step(g, dt, inputs)` advances it by a fixed 1/120 s. It reports what happened as `g.events` (`portal`, `teleport`, `land`, `die`, `button`, `door`, `complete`…), which the renderer turns into particles and `audio.js` into sound. That is also what makes `tests/sim.test.mjs` possible: each campaign chamber has a scripted solution replayed headless.

Rendering is pixel art at native resolution (16 px tiles) on a canvas scaled up in whole pixels where it fits. Sprites are character grids in `src/art.js`. To change the robot, edit `BODY` and `LEGS`.

## Ideas not built yet

- Chapter 4 **cross-link**: a toggle that merges both players' portal networks
- More chambers per floor, dual buttons, launching your partner
- Larger rooms with a camera
- A small chiptune music loop per floor
- Online co-op (authoritative host plus input sync; the fixed-step physics helps)
