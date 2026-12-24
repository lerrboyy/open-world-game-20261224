# Sable Coast Courier

[![make.fun competition](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![make.fun rank](https://make.fun/badge/best-open-world-game-20261224-0000/lerrboyy/open-world-game-20261224/rank.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![make.fun reward](https://make.fun/badge/best-open-world-game-20261224-0000/lerrboyy/open-world-game-20261224/reward.svg)](https://make.fun/c/best-open-world-game-20261224-0000)

An open world delivery adventure on one hand-built island, entered in the
make.fun bounty
[Make the best open world game](https://make.fun/c/best-open-world-game-20261224-0000).
Plain HTML canvas and ES modules — no libraries, no build step, no network.

You are the only courier on Sable Coast. Ten deliveries cross the whole
island: Emberwick Harbor to Gullspire Lighthouse, the Old Barley Windmill
to Whisper Grove, up Mount Vesper's snowcap, across the Red Mesa to Halden
Observatory, down to Mirror Lake and Ternfall, and home again.

## The world

- One seeded island (2600×1900) with coast, harbour, town, meadow, forest,
  desert mesa, rocky plateau, snow peak, lake and waterfall biomes.
- Ten named landmarks joined by a road network. Roads are fast in the
  buggy; cross-country shortcuts are slow and drink fuel, so route choice
  is a real decision. A gold route line on the minimap points at the job.
- Walk, run (stamina), swim, or drive the courier buggy (enter/exit with
  E, fuel gauge, refuel at the harbour or mesa camp).
- A ten-job quest chain with named senders, a parcel on your back, coin
  rewards, and forty hidden coins rewarding detours off the road.
- Villagers wander the town and landmarks, deer startle and bound away,
  birds cross the sky, weather drifts between clear, petals and rain, and
  a seven-minute day cycle turns noon into golden hour and lamplit dusk —
  the lighthouse beam sweeps the coast after dark.
- Full island map (M) painted from the same biome data as the ground, so
  the map always matches the world. Compass, task banner, distance readout.
- Sound is synthesised live with WebAudio: footsteps, coin chimes, engine,
  delivery fanfares and a quiet pentatonic pad. No audio files.

## Controls

WASD / arrows move and steer · SHIFT run · E enter buggy, pick up and
deliver · M map · H handbook · P pause.

## Source layout

- `game/src/world.js` — island shape, biomes, roads, landmarks, scenery
- `game/src/render.js` — terrain pre-render and every drawn thing
- `game/src/main.js` — game state, movement, buggy, ambient life, loop
- `game/src/quests.js` — the ten-delivery job chain
- `game/src/hud.js` — minimap, banner, gauges, map and overlay screens
- `game/src/audio.js` — WebAudio synth
- `game/src/input.js` — keyboard and mouse state
- `game/src/random.js` — seeded RNG and value noise
- `main.ts` — hands the game in: copies `game/` + `screenshots/`, writes
  `dossier.json` via the vendored make.fun library

Run locally by serving `game/` with any static server, or check the entry
with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
