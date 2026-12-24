// render.js — painting Sable Coast.
// The static island (terrain, roads, shore foam) is pre-rendered once to an
// off-screen canvas; each frame draws the visible slice, then every living
// thing sorted by depth so trees, houses and people overlap believably.

import { WORLD_W, WORLD_H, ROADS, LANDMARKS, elevation, biomeAt, SEA_LEVEL } from './world.js';
import { hash2, clamp, lerp } from './random.js';

const TILE = 20;
const TERRAIN_SCALE = 0.5;

const BIOME_COLORS = {
  water: [58, 124, 168], sand: [232, 205, 150], grass: [106, 168, 92],
  meadow: [140, 196, 96], forest: [74, 140, 84], desert: [222, 166, 104],
  rock: [138, 130, 128], snow: [240, 244, 248],
};

function shade(rgb, f) {
  return `rgb(${clamp(rgb[0] * f, 0, 255) | 0},${clamp(rgb[1] * f, 0, 255) | 0},${clamp(rgb[2] * f, 0, 255) | 0})`;
}

export function paintTerrain() {
  const c = document.createElement('canvas');
  c.width = WORLD_W * TERRAIN_SCALE;
  c.height = WORLD_H * TERRAIN_SCALE;
  const g = c.getContext('2d');
  g.scale(TERRAIN_SCALE, TERRAIN_SCALE);
  for (let y = 0; y < WORLD_H; y += TILE) {
    for (let x = 0; x < WORLD_W; x += TILE) {
      const cx = x + TILE / 2, cy = y + TILE / 2;
      const b = biomeAt(cx, cy);
      const e = elevation(cx, cy);
      const jitter = 0.965 + hash2(x / TILE, y / TILE, 5) * 0.07;
      let f = jitter;
      if (b === 'water') f = 0.72 + clamp((SEA_LEVEL - e) * 1.6, 0, 0.5);
      else f = jitter * (0.86 + clamp(e - SEA_LEVEL, 0, 0.8) * 0.35);
      g.fillStyle = shade(BIOME_COLORS[b], f);
      g.fillRect(x - 1, y - 1, TILE + 2, TILE + 2);
      // Slope shading: darker where the land falls away to the south-east.
      const slope = elevation(cx + TILE, cy + TILE) - e;
      if (b !== 'water' && slope < -0.02) {
        g.fillStyle = 'rgba(40,50,30,0.16)';
        g.fillRect(x - 1, y - 1, TILE + 2, TILE + 2);
      }
      if (b === 'sand' && elevation(cx, cy + TILE) < SEA_LEVEL) {
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.fillRect(x - 1, y + TILE - 5, TILE + 2, 4);
      }
    }
  }
  // Roads: a pale dirt ribbon with a darker worn centre.
  for (const pass of [{ w: 34, col: '#c9b183' }, { w: 24, col: '#bfa678' }]) {
    g.strokeStyle = pass.col;
    g.lineWidth = pass.w;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const road of ROADS) {
      g.beginPath();
      road.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
  }
  g.strokeStyle = 'rgba(255,250,235,0.5)';
  g.lineWidth = 3;
  g.setLineDash([16, 20]);
  for (const road of ROADS) {
    g.beginPath();
    road.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  g.setLineDash([]);
  // Town square paving.
  g.fillStyle = '#c9b79a';
  g.beginPath();
  g.ellipse(760, 920, 120, 84, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(120,100,70,0.45)';
  g.lineWidth = 4;
  g.stroke();
  return c;
}

export function drawTerrainSlice(g, terrain, cam, viewW, viewH) {
  g.drawImage(
    terrain,
    cam.x * TERRAIN_SCALE, cam.y * TERRAIN_SCALE, viewW * TERRAIN_SCALE, viewH * TERRAIN_SCALE,
    0, 0, viewW, viewH,
  );
}

// Animated sparkle + drifting foam on visible water, cheap and lively.
export function drawWaterLife(g, cam, viewW, viewH, time) {
  g.save();
  for (let i = 0; i < 90; i++) {
    const wx = cam.x + hash2(i, 77, 3) * viewW;
    const wy = cam.y + hash2(i, 78, 3) * viewH;
    if (elevation(wx, wy) >= SEA_LEVEL) continue;
    const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.7);
    g.fillStyle = `rgba(255,255,255,${0.10 + tw * 0.22})`;
    g.beginPath();
    g.ellipse(wx - cam.x, wy - cam.y, 9 + tw * 8, 2.4, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function shadow(g, x, y, rx, ry) {
  g.fillStyle = 'rgba(30,40,25,0.28)';
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

export function drawTree(g, t, time) {
  const sway = Math.sin(time * 1.3 + t.x * 0.05) * 2;
  shadow(g, t.x + 8, t.y + 4, 20 * t.s, 7 * t.s);
  g.fillStyle = '#6d4a2f';
  g.fillRect(t.x - 3 * t.s, t.y - 16 * t.s, 6 * t.s, 18 * t.s);
  if (t.pine) {
    const greens = ['#2e6b46', '#357a50', '#3f8a5c'];
    greens.forEach((col, i) => {
      const w = (30 - i * 7) * t.s;
      const top = t.y - (34 + i * 20) * t.s;
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(t.x + sway * (i + 1) * 0.4, top);
      g.lineTo(t.x - w / 2, top + 26 * t.s);
      g.lineTo(t.x + w / 2, top + 26 * t.s);
      g.closePath();
      g.fill();
    });
  } else {
    const blobs = [[0, -34, 20], [-14, -24, 14], [14, -24, 15], [0, -20, 16]];
    for (const [dx, dy, r] of blobs) {
      g.fillStyle = dy < -30 ? '#4d9a52' : '#3f8a48';
      g.beginPath();
      g.arc(t.x + dx * t.s + sway, t.y + dy * t.s, r * t.s, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(255,220,120,0.8)';
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(t.x + (hash2(i, t.x | 0, 9) - 0.5) * 30 * t.s, t.y - (18 + hash2(i, t.y | 0, 9) * 22) * t.s, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
}

export function drawRock(g, r) {
  shadow(g, r.x + 5, r.y + 3, 16 * r.s, 6 * r.s);
  g.fillStyle = '#8d8a90';
  g.beginPath();
  g.moveTo(r.x - 15 * r.s, r.y);
  g.lineTo(r.x - 7 * r.s, r.y - 17 * r.s);
  g.lineTo(r.x + 6 * r.s, r.y - 21 * r.s);
  g.lineTo(r.x + 15 * r.s, r.y - 6 * r.s);
  g.lineTo(r.x + 13 * r.s, r.y);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.moveTo(r.x - 7 * r.s, r.y - 17 * r.s);
  g.lineTo(r.x + 6 * r.s, r.y - 21 * r.s);
  g.lineTo(r.x + 2 * r.s, r.y - 8 * r.s);
  g.closePath();
  g.fill();
}

export function drawCactus(g, c) {
  shadow(g, c.x + 6, c.y + 3, 13 * c.s, 5 * c.s);
  g.strokeStyle = '#3e8a5a';
  g.lineWidth = 9 * c.s;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(c.x, c.y);
  g.lineTo(c.x, c.y - 34 * c.s);
  g.moveTo(c.x, c.y - 20 * c.s);
  g.lineTo(c.x - 13 * c.s, c.y - 20 * c.s);
  g.lineTo(c.x - 13 * c.s, c.y - 30 * c.s);
  g.moveTo(c.x, c.y - 14 * c.s);
  g.lineTo(c.x + 13 * c.s, c.y - 14 * c.s);
  g.lineTo(c.x + 13 * c.s, c.y - 26 * c.s);
  g.stroke();
  g.fillStyle = '#e86a92';
  g.beginPath();
  g.arc(c.x, c.y - 38 * c.s, 4 * c.s, 0, Math.PI * 2);
  g.fill();
}

export function drawHouse(g, h, time) {
  const { x, y, w, h: hh } = h;
  shadow(g, x + w * 0.35, y + hh * 0.55, w * 0.62, 12);
  g.fillStyle = '#f2e4c8';
  g.fillRect(x - w / 2, y - hh / 2, w, hh);
  g.fillStyle = 'rgba(0,0,0,0.08)';
  g.fillRect(x + w / 2 - 8, y - hh / 2, 8, hh);
  // Roof with a ridge and a chimney.
  g.fillStyle = h.roof;
  g.beginPath();
  g.moveTo(x - w / 2 - 7, y - hh / 2);
  g.lineTo(x, y - hh / 2 - 30);
  g.lineTo(x + w / 2 + 7, y - hh / 2);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.moveTo(x, y - hh / 2 - 30);
  g.lineTo(x + w / 2 + 7, y - hh / 2);
  g.lineTo(x, y - hh / 2);
  g.closePath();
  g.fill();
  g.fillStyle = '#9a6a55';
  g.fillRect(x + w * 0.22, y - hh / 2 - 26, 9, 18);
  const puff = (time * 0.5 + h.seed) % 1;
  g.fillStyle = `rgba(255,255,255,${0.5 * (1 - puff)})`;
  g.beginPath();
  g.arc(x + w * 0.22 + 5 + puff * 12, y - hh / 2 - 32 - puff * 26, 4 + puff * 7, 0, Math.PI * 2);
  g.fill();
  // Door and glowing windows.
  g.fillStyle = '#7a4a2c';
  g.fillRect(x - 7, y + hh / 2 - 24, 14, 24);
  g.fillStyle = '#ffd873';
  g.fillRect(x - w / 2 + 8, y - 6, 12, 12);
  g.fillRect(x + w / 2 - 20, y - 6, 12, 12);
  g.strokeStyle = 'rgba(90,60,30,0.6)';
  g.lineWidth = 2;
  g.strokeRect(x - w / 2 + 8, y - 6, 12, 12);
  g.strokeRect(x + w / 2 - 20, y - 6, 12, 12);
}

export function drawLamp(g, l, dusk) {
  g.strokeStyle = '#4a4238';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(l.x, l.y);
  g.lineTo(l.x, l.y - 30);
  g.stroke();
  if (dusk > 0.15) {
    const grad = g.createRadialGradient(l.x, l.y - 34, 2, l.x, l.y - 34, 46);
    grad.addColorStop(0, `rgba(255,205,110,${0.55 * dusk})`);
    grad.addColorStop(1, 'rgba(255,205,110,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(l.x, l.y - 34, 46, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#ffdf9a';
  g.beginPath();
  g.arc(l.x, l.y - 34, 4.5, 0, Math.PI * 2);
  g.fill();
}

// The big named places, each drawn tall enough to pull the eye across the map.
export function drawLandmark(g, lm, time, dusk) {
  const { x, y } = lm;
  if (lm.kind === 'lighthouse') {
    shadow(g, x + 16, y + 6, 34, 11);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? '#e8e2d4' : '#c94f43';
      const wTop = 34 - i * 3, wBot = 37 - i * 3;
      const yTop = y - 26 - i * 30;
      g.beginPath();
      g.moveTo(x - wBot / 2, yTop + 30);
      g.lineTo(x - wTop / 2, yTop);
      g.lineTo(x + wTop / 2, yTop);
      g.lineTo(x + wBot / 2, yTop + 30);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#3c4454';
    g.fillRect(x - 15, y - 192, 30, 18);
    g.fillStyle = '#ffe9a3';
    g.fillRect(x - 9, y - 188, 18, 12);
    g.beginPath();
    g.moveTo(x - 19, y - 192);
    g.lineTo(x, y - 216);
    g.lineTo(x + 19, y - 192);
    g.closePath();
    g.fillStyle = '#c94f43';
    g.fill();
    // Rotating beam, strongest at dusk.
    const ang = time * 0.5;
    const beam = g.createLinearGradient(x, y - 182, x + Math.cos(ang) * 340, y - 182 + Math.sin(ang) * 120);
    beam.addColorStop(0, `rgba(255,240,170,${0.30 + dusk * 0.4})`);
    beam.addColorStop(1, 'rgba(255,240,170,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x, y - 182);
    g.lineTo(x + Math.cos(ang - 0.09) * 340, y - 182 + Math.sin(ang - 0.09) * 130);
    g.lineTo(x + Math.cos(ang + 0.09) * 340, y - 182 + Math.sin(ang + 0.09) * 130);
    g.closePath();
    g.fill();
  } else if (lm.kind === 'windmill') {
    shadow(g, x + 20, y + 8, 44, 13);
    g.fillStyle = '#e9dcc0';
    g.beginPath();
    g.moveTo(x - 30, y + 10);
    g.lineTo(x - 16, y - 110);
    g.lineTo(x + 16, y - 110);
    g.lineTo(x + 30, y + 10);
    g.closePath();
    g.fill();
    g.fillStyle = '#a34a3c';
    g.beginPath();
    g.moveTo(x - 24, y - 108);
    g.lineTo(x, y - 142);
    g.lineTo(x + 24, y - 108);
    g.closePath();
    g.fill();
    g.fillStyle = '#7a4a2c';
    g.fillRect(x - 8, y - 26, 16, 36);
    g.fillStyle = '#ffd873';
    g.fillRect(x - 6, y - 84, 12, 14);
    const rot = time * 0.55;
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2;
      const ex = x + Math.cos(a) * 78, ey = y - 118 + Math.sin(a) * 78;
      g.strokeStyle = '#8a6a45';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x, y - 118);
      g.lineTo(ex, ey);
      g.stroke();
      g.fillStyle = 'rgba(245,238,220,0.92)';
      g.save();
      g.translate(ex, ey);
      g.rotate(a + Math.PI / 2);
      g.fillRect(-4, -30, 20, 34);
      g.restore();
    }
    g.fillStyle = '#5d4630';
    g.beginPath();
    g.arc(x, y - 118, 7, 0, Math.PI * 2);
    g.fill();
  } else if (lm.kind === 'observatory') {
    shadow(g, x + 24, y + 8, 62, 16);
    g.fillStyle = '#d8c9a8';
    g.fillRect(x - 52, y - 46, 104, 52);
    g.fillStyle = '#b8a888';
    g.fillRect(x - 52, y - 46, 104, 10);
    g.fillStyle = '#8fa8b8';
    g.beginPath();
    g.arc(x, y - 46, 44, Math.PI, 0);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.arc(x - 14, y - 62, 26, Math.PI * 0.9, Math.PI * 1.7);
    g.lineTo(x - 14, y - 62);
    g.fill();
    // Telescope poking through the dome slit.
    g.save();
    g.translate(x + 6, y - 78);
    g.rotate(-0.6);
    g.fillStyle = '#54606e';
    g.fillRect(0, -7, 62, 14);
    g.fillStyle = '#39424e';
    g.fillRect(52, -9, 12, 18);
    g.restore();
    g.fillStyle = '#ffd873';
    [-34, 0, 34].forEach((dx) => g.fillRect(x + dx - 6, y - 28, 12, 14));
  } else if (lm.kind === 'peak') {
    // Summit flag and cairn on the snow.
    shadow(g, x + 8, y + 4, 26, 8);
    g.fillStyle = '#9a958e';
    [[0, 0, 20], [0, -14, 15], [0, -26, 10]].forEach(([dx, dy, w]) => {
      g.beginPath();
      g.ellipse(x + dx, y + dy, w, w * 0.45, 0, 0, Math.PI * 2);
      g.fill();
    });
    g.strokeStyle = '#5d4630';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x, y - 30);
    g.lineTo(x, y - 92);
    g.stroke();
    const wave = Math.sin(time * 6) * 4;
    g.fillStyle = '#e2543e';
    g.beginPath();
    g.moveTo(x, y - 92);
    g.lineTo(x + 42, y - 84 + wave);
    g.lineTo(x, y - 72);
    g.closePath();
    g.fill();
  } else if (lm.kind === 'waterfall') {
    // Cliff, falling water, mist and a plunge pool.
    g.fillStyle = '#7d7a80';
    g.beginPath();
    g.moveTo(x - 90, y + 30);
    g.lineTo(x - 70, y - 90);
    g.lineTo(x + 70, y - 90);
    g.lineTo(x + 90, y + 30);
    g.closePath();
    g.fill();
    g.fillStyle = '#5f8f5a';
    g.beginPath();
    g.ellipse(x, y - 92, 78, 16, 0, 0, Math.PI * 2);
    g.fill();
    const grad = g.createLinearGradient(0, y - 90, 0, y + 34);
    grad.addColorStop(0, '#bfe6f5');
    grad.addColorStop(1, '#6fb6d8');
    g.fillStyle = grad;
    g.fillRect(x - 24, y - 90, 48, 124);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const fx = x - 18 + i * 9;
      const off = (time * 160 + i * 37) % 124;
      g.beginPath();
      g.moveTo(fx, y - 90 + off);
      g.lineTo(fx, y - 64 + off);
      g.stroke();
    }
    g.fillStyle = 'rgba(190,228,245,0.9)';
    g.beginPath();
    g.ellipse(x, y + 40, 74, 20, 0, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 6; i++) {
      const p = (time * 0.7 + i / 6) % 1;
      g.fillStyle = `rgba(255,255,255,${0.45 * (1 - p)})`;
      g.beginPath();
      g.arc(x + (hash2(i, 4, 2) - 0.5) * 70, y + 30 - p * 34, 8 + p * 16, 0, Math.PI * 2);
      g.fill();
    }
  } else if (lm.kind === 'harbor') {
    // Pier, crates and two bobbing sailboats.
    g.fillStyle = '#8a6a45';
    g.fillRect(x - 150, y - 12, 170, 24);
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 8; i++) g.fillRect(x - 150 + i * 22, y - 12, 3, 24);
    [[-40, -34], [-8, -30], [26, -36]].forEach(([dx, dy], i) => {
      g.fillStyle = ['#b5824e', '#a8743f', '#c08d55'][i];
      g.fillRect(x + dx, y + dy, 26, 26);
      g.strokeStyle = 'rgba(70,45,20,0.6)';
      g.lineWidth = 2;
      g.strokeRect(x + dx, y + dy, 26, 26);
    });
    [[-120, -64, 1], [-86, 58, -1]].forEach(([dx, dy, flip], i) => {
      const bob = Math.sin(time * 1.6 + i * 2) * 3;
      const bx = x + dx, by = y + dy + bob;
      g.fillStyle = i ? '#4f7d8c' : '#c94f43';
      g.beginPath();
      g.moveTo(bx - 34, by);
      g.lineTo(bx + 34, by);
      g.lineTo(bx + 22, by + 14);
      g.lineTo(bx - 22, by + 14);
      g.closePath();
      g.fill();
      g.strokeStyle = '#5d4630';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx, by - 52);
      g.stroke();
      g.fillStyle = 'rgba(250,246,235,0.95)';
      g.beginPath();
      g.moveTo(bx + 2 * flip, by - 50);
      g.lineTo(bx + 2 * flip, by - 6);
      g.lineTo(bx + 30 * flip, by - 6);
      g.closePath();
      g.fill();
    });
  } else if (lm.kind === 'camp') {
    [[-52, 6], [0, -16], [54, 8]].forEach(([dx, dy], i) => {
      shadow(g, x + dx + 8, y + dy + 4, 34, 9);
      g.fillStyle = ['#c96f4a', '#d9a05b', '#b5523c'][i];
      g.beginPath();
      g.moveTo(x + dx - 36, y + dy + 14);
      g.lineTo(x + dx, y + dy - 40);
      g.lineTo(x + dx + 36, y + dy + 14);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(60,30,15,0.75)';
      g.beginPath();
      g.moveTo(x + dx - 10, y + dy + 14);
      g.lineTo(x + dx, y + dy - 12);
      g.lineTo(x + dx + 10, y + dy + 14);
      g.closePath();
      g.fill();
    });
    // Campfire.
    const fl = 1 + Math.sin(time * 11) * 0.18;
    g.fillStyle = '#6d4a2f';
    g.fillRect(x - 14, y + 34, 28, 6);
    g.fillStyle = '#f08a3c';
    g.beginPath();
    g.ellipse(x, y + 26, 10 * fl, 16 * fl, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffd873';
    g.beginPath();
    g.ellipse(x, y + 30, 5 * fl, 9 * fl, 0, 0, Math.PI * 2);
    g.fill();
  } else if (lm.kind === 'grove') {
    // A ring of old stones around one huge tree.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      drawRock(g, { x: x + Math.cos(a) * 74, y: y + Math.sin(a) * 40 + 16, s: 0.9 });
    }
    drawTree(g, { x, y: y + 6, s: 2.3, pine: false }, time);
  } else if (lm.kind === 'town') {
    // Market stalls + fountain on the square.
    g.fillStyle = '#a8c8dc';
    g.beginPath();
    g.ellipse(x, y + 6, 34, 15, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#8a7a5f';
    g.lineWidth = 5;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(x, y - 16);
      g.quadraticCurveTo(x + i * 20, y - 44 - Math.sin(time * 5 + i) * 3, x + i * 26, y + 2);
      g.stroke();
    }
    [[-88, -30, '#c94f43'], [88, -30, '#4f7d8c'], [-88, 44, '#d9a05b'], [88, 44, '#7d5a8c']].forEach(([dx, dy, col]) => {
      shadow(g, x + dx + 6, y + dy + 16, 34, 8);
      g.fillStyle = '#8a6a45';
      g.fillRect(x + dx - 30, y + dy, 60, 16);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x + dx - 38, y + dy);
      g.lineTo(x + dx, y + dy - 30);
      g.lineTo(x + dx + 38, y + dy);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let s = -2; s <= 2; s++) g.fillRect(x + dx + s * 14 - 3, y + dy - 22 + Math.abs(s) * 5, 6, 12);
    });
  } else if (lm.kind === 'lake') {
    // Wooden jetty reaching into Mirror Lake.
    g.fillStyle = '#8a6a45';
    g.fillRect(x - 70, y - 8, 130, 16);
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 6; i++) g.fillRect(x - 70 + i * 22, y - 8, 3, 16);
    g.fillStyle = '#c94f43';
    g.beginPath();
    g.moveTo(x + 66, y + 26);
    g.lineTo(x + 118, y + 26);
    g.lineTo(x + 106, y + 38);
    g.lineTo(x + 78, y + 38);
    g.closePath();
    g.fill();
  }
}

export function drawCoin(g, coin, time) {
  const bob = Math.sin(time * 3 + coin.phase) * 3;
  const squash = Math.abs(Math.cos(time * 2.4 + coin.phase));
  shadow(g, coin.x, coin.y + 8, 8, 3);
  g.fillStyle = '#f6c945';
  g.beginPath();
  g.ellipse(coin.x, coin.y - 6 + bob, 4 + squash * 6, 10, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#c9931d';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#fff0b0';
  g.beginPath();
  g.ellipse(coin.x - 2, coin.y - 10 + bob, 2.5, 4, 0, 0, Math.PI * 2);
  g.fill();
}

// A little person with a walking swing; used for the courier and villagers.
export function drawPerson(g, p, time) {
  const moving = p.speed > 4;
  const swing = moving ? Math.sin(time * (p.running ? 13 : 9) + (p.phase || 0)) : 0;
  const bob = moving ? Math.abs(Math.cos(time * (p.running ? 13 : 9) + (p.phase || 0))) * 3 : Math.sin(time * 2 + (p.phase || 0)) * 0.8;
  const x = p.x, y = p.y - bob;
  shadow(g, p.x, p.y + 3, 13, 5);
  if (p.swimming) {
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(p.x, p.y + 2, 20 + Math.sin(time * 4) * 3, 8, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = p.skin;
    g.beginPath();
    g.arc(x, y - 8, 9, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.hat;
    g.beginPath();
    g.ellipse(x, y - 13, 12, 5, 0, 0, Math.PI * 2);
    g.fill();
    return;
  }
  // Legs, body, arms, head, hat — facing shown by a nose-side offset.
  g.strokeStyle = p.pants;
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 4, y - 14);
  g.lineTo(x - 4 + swing * 7, y);
  g.moveTo(x + 4, y - 14);
  g.lineTo(x + 4 - swing * 7, y);
  g.stroke();
  g.fillStyle = p.shirt;
  g.beginPath();
  g.roundRect(x - 10, y - 34, 20, 22, 7);
  g.fill();
  if (p.pack) {
    g.fillStyle = '#b5523c';
    g.beginPath();
    g.roundRect(x - 8 - p.face * 4, y - 36, 16, 18, 5);
    g.fill();
    g.fillStyle = '#ffd873';
    g.fillRect(x - 8 - p.face * 4, y - 36, 16, 5);
  }
  g.strokeStyle = p.skin;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x - 10, y - 30);
  g.lineTo(x - 14 - swing * 6, y - 16);
  g.moveTo(x + 10, y - 30);
  g.lineTo(x + 14 + swing * 6, y - 16);
  g.stroke();
  g.fillStyle = p.skin;
  g.beginPath();
  g.arc(x + p.face * 2, y - 43, 9.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = p.hat;
  g.beginPath();
  g.ellipse(x + p.face * 2, y - 49, 13, 5.5, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(x + p.face * 2, y - 50, 8, Math.PI, 0);
  g.fill();
  g.fillStyle = '#2c2c34';
  g.beginPath();
  g.arc(x + p.face * 6, y - 43, 1.7, 0, Math.PI * 2);
  g.fill();
}

// The courier buggy: chunky wheels, canvas top, parcel crate on the back.
export function drawBuggy(g, v, time) {
  g.save();
  g.translate(v.x, v.y);
  g.rotate(v.angle);
  shadow(g, 4, 8, 46, 20);
  const bounce = Math.abs(v.speed) > 10 ? Math.sin(time * 26) * 1.2 : 0;
  g.translate(0, bounce);
  // Wheels with spinning spokes.
  for (const [wx, wy] of [[-26, -20], [26, -20], [-26, 20], [26, 20]]) {
    g.fillStyle = '#2c2c34';
    g.beginPath();
    g.arc(wx, wy, 11, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#cfd4da';
    g.lineWidth = 3;
    const spin = v.wheelSpin;
    g.beginPath();
    g.moveTo(wx + Math.cos(spin) * 8, wy + Math.sin(spin) * 8);
    g.lineTo(wx - Math.cos(spin) * 8, wy - Math.sin(spin) * 8);
    g.moveTo(wx + Math.cos(spin + 1.57) * 8, wy + Math.sin(spin + 1.57) * 8);
    g.lineTo(wx - Math.cos(spin + 1.57) * 8, wy - Math.sin(spin + 1.57) * 8);
    g.stroke();
  }
  // Body.
  g.fillStyle = '#d96f3c';
  g.beginPath();
  g.roundRect(-42, -22, 84, 44, 12);
  g.fill();
  g.fillStyle = '#c25a2c';
  g.beginPath();
  g.roundRect(-42, 8, 84, 14, 7);
  g.fill();
  // Cabin + windshield.
  g.fillStyle = '#f2e4c8';
  g.beginPath();
  g.roundRect(-14, -19, 34, 38, 9);
  g.fill();
  g.fillStyle = '#9fd0e8';
  g.beginPath();
  g.roundRect(8, -15, 12, 30, 5);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.fillRect(11, -13, 4, 26);
  // Parcel crate + headlights.
  g.fillStyle = '#b5824e';
  g.fillRect(-40, -15, 22, 30);
  g.strokeStyle = 'rgba(70,45,20,0.7)';
  g.lineWidth = 2;
  g.strokeRect(-40, -15, 22, 30);
  g.beginPath();
  g.moveTo(-40, 0);
  g.lineTo(-18, 0);
  g.stroke();
  g.fillStyle = '#ffe9a3';
  g.beginPath();
  g.arc(42, -14, 5, 0, Math.PI * 2);
  g.arc(42, 14, 5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawDeer(g, d, time) {
  const hop = d.speed > 4 ? Math.abs(Math.sin(time * 7 + d.phase)) * 5 : 0;
  const x = d.x, y = d.y - hop;
  shadow(g, d.x, d.y + 3, 18, 6);
  g.fillStyle = '#b5825a';
  g.beginPath();
  g.ellipse(x, y - 18, 20, 11, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f5ead8';
  [[-8, -22], [2, -16], [9, -24]].forEach(([dx, dy]) => {
    g.beginPath();
    g.arc(x + dx, y + dy, 2.6, 0, Math.PI * 2);
    g.fill();
  });
  g.strokeStyle = '#9a6a45';
  g.lineWidth = 4;
  g.lineCap = 'round';
  const legSwing = d.speed > 4 ? Math.sin(time * 9 + d.phase) * 6 : 0;
  g.beginPath();
  g.moveTo(x - 13, y - 12); g.lineTo(x - 13 + legSwing, y);
  g.moveTo(x + 13, y - 12); g.lineTo(x + 13 - legSwing, y);
  g.stroke();
  const hx = x + d.face * 22, hy = y - 34;
  g.strokeStyle = '#b5825a';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(x + d.face * 14, y - 22);
  g.lineTo(hx, hy + 6);
  g.stroke();
  g.fillStyle = '#c08d63';
  g.beginPath();
  g.ellipse(hx + d.face * 4, hy, 9, 6.5, d.face * 0.3, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#8a6a45';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(hx, hy - 5);
  g.lineTo(hx - 4, hy - 18);
  g.moveTo(hx - 2, hy - 12);
  g.lineTo(hx - 9, hy - 16);
  g.moveTo(hx + 4, hy - 5);
  g.lineTo(hx + 6, hy - 18);
  g.moveTo(hx + 5, hy - 12);
  g.lineTo(hx + 12, hy - 15);
  g.stroke();
  g.fillStyle = '#2c2c34';
  g.beginPath();
  g.arc(hx + d.face * 7, hy - 1, 1.8, 0, Math.PI * 2);
  g.fill();
}

export function drawBird(g, b, time) {
  const flap = Math.sin(time * 10 + b.phase) * 6;
  g.strokeStyle = 'rgba(50,60,80,0.85)';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(b.x - 11, b.y - flap);
  g.quadraticCurveTo(b.x - 4, b.y + 2, b.x, b.y);
  g.quadraticCurveTo(b.x + 4, b.y + 2, b.x + 11, b.y - flap);
  g.stroke();
}

export { lerp };
