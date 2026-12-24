// world.js — the island of Sable Coast: shape, biomes, roads, landmarks.
// Everything here is pure data derived from the seed; rendering lives in
// render.js and gameplay in main.js, so the map and the minimap always
// read the same truth.

import { makeRng, fbm, noise2, clamp, dist } from './random.js';

export const WORLD_W = 2600;
export const WORLD_H = 1900;
export const SEED = 20261224;

// Named places. `kind` drives the landmark drawing in render.js.
export const LANDMARKS = [
  { id: 'lighthouse', name: 'Gullspire Lighthouse', x: 300, y: 600, kind: 'lighthouse' },
  { id: 'harbor', name: 'Emberwick Harbor', x: 470, y: 1010, kind: 'harbor' },
  { id: 'town', name: 'Emberwick Town', x: 760, y: 920, kind: 'town' },
  { id: 'peak', name: 'Mount Vesper', x: 1330, y: 330, kind: 'peak' },
  { id: 'observatory', name: 'Halden Observatory', x: 2160, y: 600, kind: 'observatory' },
  { id: 'mesa', name: 'Red Mesa Camp', x: 1980, y: 880, kind: 'camp' },
  { id: 'lake', name: 'Mirror Lake', x: 1830, y: 1300, kind: 'lake' },
  { id: 'falls', name: 'Ternfall', x: 1560, y: 1560, kind: 'waterfall' },
  { id: 'windmill', name: 'Old Barley Windmill', x: 920, y: 1540, kind: 'windmill' },
  { id: 'grove', name: 'Whisper Grove', x: 1150, y: 1180, kind: 'grove' },
];

export const landmark = (id) => LANDMARKS.find((l) => l.id === id);

// Road network as polylines between places. The courier route line on the
// minimap follows these, so choosing the road or cutting cross-country is
// a real decision: roads are fast in the buggy, shortcuts are slow off-road.
export const ROADS = [
  [[470, 1010], [600, 960], [760, 920]],                                   // harbor -> town
  [[300, 660], [420, 800], [600, 960]],                                    // lighthouse -> town
  [[760, 920], [900, 760], [1080, 560], [1240, 420], [1330, 380]],         // town -> peak pass
  [[760, 920], [1050, 860], [1400, 820], [1720, 860], [1980, 880]],        // town -> mesa camp
  [[1980, 880], [2080, 740], [2160, 650]],                                 // camp -> observatory
  [[1980, 880], [1920, 1080], [1860, 1240]],                               // camp -> lake shore
  [[1830, 1360], [1700, 1480], [1580, 1540]],                              // lake -> falls
  [[1560, 1580], [1250, 1600], [960, 1560]],                               // falls -> windmill
  [[920, 1500], [850, 1220], [790, 1000]],                                 // windmill -> town
  [[1150, 1180], [1050, 1000], [850, 940]],                                // grove -> town
  [[1150, 1180], [1450, 1250], [1760, 1300]],                              // grove -> lake
];

// Elevation in [0,1]. A west coast falling into the sea, a high northern
// peak, an eastern mesa plateau and a lake basin in the south-east.
export function elevation(x, y) {
  let e = fbm(x, y, SEED) * 0.55;
  e += clamp((x - 60) / 520, 0, 1) * 0.30;                        // rise from the coast
  const peak = Math.max(0, 1 - dist(x, y, 1330, 330) / 520);
  e += peak * peak * 0.80;                                        // Mount Vesper
  const mesa = Math.max(0, 1 - dist(x, y, 2120, 700) / 620);
  e += mesa * mesa * 0.28;                                        // eastern plateau (rock, not snow)
  const lake = Math.max(0, 1 - dist(x, y, 1830, 1300) / 300);
  e -= lake * lake * 0.55;                                        // Mirror Lake basin
  const falls = Math.max(0, 1 - dist(x, y, 1560, 1560) / 260);
  e += falls * 0.18;
  return clamp(e, 0, 1.25);
}

export const SEA_LEVEL = 0.30;

export function biomeAt(x, y) {
  const e = elevation(x, y);
  if (e < SEA_LEVEL) return 'water';
  if (e < SEA_LEVEL + 0.035) return 'sand';
  if (e > 0.99) return 'snow';
  if (e > 0.82) return 'rock';
  const dry = noise2(x, y, 520, SEED + 31);
  if (x > 1650 && y < 1150 && dry > 0.38) return 'desert';
  if (y > 1080 && noise2(x, y, 380, SEED + 47) > 0.42) return 'forest';
  if (noise2(x, y, 300, SEED + 59) > 0.62) return 'meadow';
  return 'grass';
}

export function isWater(x, y) { return elevation(x, y) < SEA_LEVEL; }

// Distance from a point to the nearest road segment (for speed + drawing).
export function roadDistance(x, y) {
  let best = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, ay] = road[i];
      const [bx, by] = road[i + 1];
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1);
      const d = dist(x, y, ax + dx * t, ay + dy * t);
      if (d < best) best = d;
    }
  }
  return best;
}

export const onRoad = (x, y) => roadDistance(x, y) < 26;

// Scatter decoration + town buildings once, deterministically.
export function buildScenery() {
  const rng = makeRng(SEED);
  const trees = [], rocks = [], cacti = [], flowers = [], houses = [], lamps = [];
  for (let i = 0; i < 2600; i++) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    const b = biomeAt(x, y);
    if (onRoad(x, y)) continue;
    if (dist(x, y, 760, 920) < 275) continue;              // keep town + south road clear
    if (dist(x, y, 470, 1010) < 170) continue;             // keep the harbour clear
    if (b === 'forest' && rng() < 0.85) trees.push({ x, y, s: 0.8 + rng() * 0.7, pine: rng() < 0.55 });
    else if (b === 'grass' && rng() < 0.16) trees.push({ x, y, s: 0.7 + rng() * 0.6, pine: false });
    else if (b === 'meadow' && rng() < 0.5) flowers.push({ x, y, hue: rng() });
    else if (b === 'desert' && rng() < 0.30) cacti.push({ x, y, s: 0.7 + rng() * 0.6 });
    else if ((b === 'rock' || b === 'snow') && rng() < 0.4) rocks.push({ x, y, s: 0.6 + rng() * 1.1 });
    else if (b === 'sand' && rng() < 0.10) rocks.push({ x, y, s: 0.4 + rng() * 0.5 });
  }
  // Emberwick: two streets of cottages around the market square.
  const roofColors = ['#b5523c', '#a34a52', '#c46a3d', '#7d5a8c', '#4f7d8c', '#b5523c'];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      if (row === 1 && col === 2) continue;                 // market square
      const x = 600 + col * 82 + (rng() - 0.5) * 14;
      const y = 800 + row * 96 + (rng() - 0.5) * 12;
      houses.push({ x, y, w: 56 + rng() * 16, h: 44 + rng() * 12, roof: roofColors[(row * 5 + col) % roofColors.length], seed: rng() });
    }
  }
  for (const road of ROADS) {
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const steps = Math.floor(dist(ax, ay, bx, by) / 190);
      for (let s = 1; s <= steps; s++) {
        const t = s / (steps + 1);
        lamps.push({ x: ax + (bx - ax) * t + 30, y: ay + (by - ay) * t - 18 });
      }
    }
  }
  return { trees, rocks, cacti, flowers, houses, lamps };
}

// Golden coins hidden off the beaten track: rewarding the detour.
export function buildCoins() {
  const rng = makeRng(SEED + 99);
  const coins = [];
  let guard = 0;
  while (coins.length < 40 && guard++ < 4000) {
    const x = 120 + rng() * (WORLD_W - 240);
    const y = 120 + rng() * (WORLD_H - 240);
    if (isWater(x, y) || onRoad(x, y)) continue;
    coins.push({ x, y, taken: false, phase: rng() * Math.PI * 2 });
  }
  return coins;
}
