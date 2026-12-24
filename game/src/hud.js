// hud.js — minimap, task banner, gauges and overlay screens.
// The minimap is painted from the same biome data as the world, so the
// coastline, lake, mesa and snowcap on the map match the ground exactly.

import { WORLD_W, WORLD_H, ROADS, LANDMARKS, biomeAt } from './world.js';
import { clamp } from './random.js';

const MAP_W = 252;
const MAP_H = Math.round((MAP_W * WORLD_H) / WORLD_W);
const MAP_COLORS = {
  water: '#3a7ca8', sand: '#e8cd96', grass: '#6aa85c', meadow: '#8cc460',
  forest: '#4a8c54', desert: '#dea66a', rock: '#8a8280', snow: '#f0f4f8',
};

export function paintMinimapBase() {
  const c = document.createElement('canvas');
  c.width = MAP_W;
  c.height = MAP_H;
  const g = c.getContext('2d');
  const step = 34;
  for (let y = 0; y < WORLD_H; y += step) {
    for (let x = 0; x < WORLD_W; x += step) {
      g.fillStyle = MAP_COLORS[biomeAt(x + step / 2, y + step / 2)];
      g.fillRect((x / WORLD_W) * MAP_W, (y / WORLD_H) * MAP_H,
        (step / WORLD_W) * MAP_W + 1, (step / WORLD_H) * MAP_H + 1);
    }
  }
  g.strokeStyle = 'rgba(240,225,190,0.9)';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (const road of ROADS) {
    g.beginPath();
    road.forEach(([x, y], i) => {
      const px = (x / WORLD_W) * MAP_W, py = (y / WORLD_H) * MAP_H;
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    });
    g.stroke();
  }
  return c;
}

const toMap = (x, y) => [(x / WORLD_W) * MAP_W, (y / WORLD_H) * MAP_H];

function panel(g, x, y, w, h, r = 12) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = 'rgba(18,24,38,0.78)';
  g.fill();
  g.strokeStyle = 'rgba(255,235,190,0.35)';
  g.lineWidth = 1.5;
  g.stroke();
}

export function drawHud(g, state, minimapBase, time) {
  const W = g.canvas.width;
  // --- Minimap, top right ---
  const mx = W - MAP_W - 18, my = 16;
  panel(g, mx - 8, my - 8, MAP_W + 16, MAP_H + 16, 14);
  g.save();
  g.beginPath();
  g.roundRect(mx, my, MAP_W, MAP_H, 9);
  g.clip();
  g.drawImage(minimapBase, mx, my);
  // Route line to the current objective, following straight desire path.
  if (state.target) {
    const [px, py] = toMap(state.player.x, state.player.y);
    const [tx, ty] = toMap(state.target.x, state.target.y);
    g.strokeStyle = 'rgba(255,210,80,0.95)';
    g.lineWidth = 2.5;
    g.setLineDash([6, 5]);
    g.lineDashOffset = -time * 22;
    g.beginPath();
    g.moveTo(mx + px, my + py);
    g.lineTo(mx + tx, my + ty);
    g.stroke();
    g.setLineDash([]);
  }
  for (const lm of LANDMARKS) {
    const [lx, ly] = toMap(lm.x, lm.y);
    g.fillStyle = '#fff3d0';
    g.strokeStyle = 'rgba(60,45,20,0.8)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(mx + lx, my + ly, 3.2, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  if (state.target) {
    const [tx, ty] = toMap(state.target.x, state.target.y);
    const pulse = 6 + Math.sin(time * 5) * 2;
    g.strokeStyle = '#ffd250';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(mx + tx, my + ty, pulse, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#ffd250';
    g.beginPath();
    g.moveTo(mx + tx, my + ty - 16 - Math.sin(time * 5) * 2);
    g.lineTo(mx + tx - 6, my + ty - 26 - Math.sin(time * 5) * 2);
    g.lineTo(mx + tx + 6, my + ty - 26 - Math.sin(time * 5) * 2);
    g.closePath();
    g.fill();
  }
  const [px, py] = toMap(state.player.x, state.player.y);
  g.fillStyle = '#ff5a4a';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(mx + px, my + py, 5, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.restore();
  g.fillStyle = '#ffe9b8';
  g.font = 'bold 13px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('SABLE COAST', mx + MAP_W / 2, my + MAP_H + 2);

  // --- Task banner, top left ---
  panel(g, 16, 16, 430, 104);
  g.textAlign = 'left';
  g.fillStyle = '#ffd250';
  g.font = 'bold 14px Georgia, serif';
  g.fillText(state.questTitle, 34, 40);
  g.fillStyle = '#ffffff';
  g.font = '17px Georgia, serif';
  wrapText(g, state.objective, 34, 63, 396, 20, 2);
  if (state.target) {
    const d = Math.round(Math.hypot(state.target.x - state.player.x, state.target.y - state.player.y) / 10);
    g.fillStyle = '#bcd6f0';
    g.font = '14px Georgia, serif';
    g.fillText(`${state.target.name} · ${d} m`, 34, 108);
  }

  // --- Coins + clock, under the banner ---
  panel(g, 16, 130, 210, 40);
  g.fillStyle = '#f6c945';
  g.beginPath();
  g.arc(40, 150, 10, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#c9931d';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = 'bold 18px Georgia, serif';
  g.fillText(String(state.coins), 58, 157);
  g.fillStyle = '#bcd6f0';
  g.font = '15px Georgia, serif';
  g.fillText(state.clockText, 128, 157);

  // --- Stamina / fuel gauge, bottom left ---
  const gaugeLabel = state.inBuggy ? 'FUEL' : 'STAMINA';
  const gaugeVal = state.inBuggy ? state.fuel : state.stamina;
  panel(g, 16, g.canvas.height - 58, 230, 42);
  g.fillStyle = '#ffe9b8';
  g.font = 'bold 12px Georgia, serif';
  g.fillText(gaugeLabel, 30, g.canvas.height - 34);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.roundRect(96, g.canvas.height - 46, 132, 13, 6);
  g.fill();
  g.fillStyle = gaugeVal > 0.28 ? (state.inBuggy ? '#f08a3c' : '#7ed492') : '#ff5a4a';
  g.beginPath();
  g.roundRect(96, g.canvas.height - 46, 132 * clamp(gaugeVal, 0, 1), 13, 6);
  g.fill();
  if (state.inBuggy) {
    g.fillStyle = '#ffffff';
    g.font = 'bold 15px Georgia, serif';
    g.fillText(`${Math.round(Math.abs(state.buggySpeed) * 0.36)} km/h`, 30, g.canvas.height - 66);
  }

  // --- Compass, top centre ---
  const cx = W / 2;
  panel(g, cx - 90, 14, 180, 34, 17);
  g.textAlign = 'center';
  g.font = 'bold 14px Georgia, serif';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  dirs.forEach((d, i) => {
    const a = (i / 8) * Math.PI * 2;
    let rel = a - state.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.1) return;
    g.fillStyle = d === 'N' ? '#ff8a7a' : '#dfe9f5';
    g.fillText(d, cx + rel * 72, 37);
  });
  g.fillStyle = '#ffd250';
  g.beginPath();
  g.moveTo(cx, 44);
  g.lineTo(cx - 6, 52);
  g.lineTo(cx + 6, 52);
  g.closePath();
  g.fill();
  g.textAlign = 'left';

  // --- Speech / toast line, bottom centre ---
  if (state.message) {
    g.font = 'italic 17px Georgia, serif';
    const w = Math.min(760, g.measureText(state.message).width + 48);
    panel(g, (W - w) / 2, g.canvas.height - 104, w, 44);
    g.fillStyle = '#fff6dd';
    g.textAlign = 'center';
    g.fillText(state.message, W / 2, g.canvas.height - 76, w - 32);
    g.textAlign = 'left';
  }
  if (state.prompt) {
    g.font = 'bold 17px Georgia, serif';
    const w = g.measureText(state.prompt).width + 44;
    panel(g, (W - w) / 2, g.canvas.height - 152, w, 40);
    g.fillStyle = '#ffd250';
    g.textAlign = 'center';
    g.fillText(state.prompt, W / 2, g.canvas.height - 126);
    g.textAlign = 'left';
  }
}

function wrapText(g, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y + lines * lineH);
      lines += 1;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) g.fillText(line, x, y + lines * lineH);
}

export function drawStartScreen(g, time) {
  const W = g.canvas.width, H = g.canvas.height;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(24,34,58,0.25)');
  grad.addColorStop(1, 'rgba(16,20,34,0.72)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.font = 'bold 84px Georgia, serif';
  g.fillText('SABLE COAST', W / 2 + 3, 173);
  g.fillStyle = '#fff3d0';
  g.fillText('SABLE COAST', W / 2, 170);
  g.font = 'italic 26px Georgia, serif';
  g.fillStyle = '#ffd250';
  g.fillText('— courier of the whole island —', W / 2, 212);
  g.font = '19px Georgia, serif';
  g.fillStyle = '#eef3fa';
  const lines = [
    'One island, ten deliveries: harbour to lighthouse, snowcap to mesa,',
    'lake to waterfall. Walk, swim, or take the buggy — the road is fast,',
    'the shortcut is yours to risk. Coins hide off the beaten track.',
  ];
  lines.forEach((l, i) => g.fillText(l, W / 2, 268 + i * 28));
  const pulse = 0.75 + Math.sin(time * 3.2) * 0.25;
  g.font = 'bold 26px Georgia, serif';
  g.fillStyle = `rgba(255,210,80,${pulse})`;
  g.fillText('Press ENTER or click to start your round', W / 2, 420);
  g.font = '16px Georgia, serif';
  g.fillStyle = '#bcd6f0';
  g.fillText('WASD / arrows move · SHIFT run · E enter buggy & deliver · M map · H help · P pause', W / 2, 462);
  g.textAlign = 'left';
}

export function drawHelp(g) {
  const W = g.canvas.width, H = g.canvas.height;
  g.fillStyle = 'rgba(12,16,28,0.72)';
  g.fillRect(0, 0, W, H);
  panel(g, W / 2 - 320, H / 2 - 230, 640, 460, 18);
  g.textAlign = 'center';
  g.fillStyle = '#ffd250';
  g.font = 'bold 30px Georgia, serif';
  g.fillText('Courier\'s Handbook', W / 2, H / 2 - 178);
  g.textAlign = 'left';
  g.font = '18px Georgia, serif';
  g.fillStyle = '#eef3fa';
  const rows = [
    ['WASD / arrows', 'walk, swim, steer the buggy'],
    ['SHIFT', 'run (drains stamina)'],
    ['E', 'enter / leave buggy, pick up & deliver'],
    ['M', 'full island map'],
    ['H', 'this handbook'],
    ['P / ESC', 'pause'],
    ['', ''],
    ['Roads are fast in the buggy; cross-country is slow'],
    ['and drinks fuel. Refuel at Emberwick Harbor or the'],
    ['mesa camp. Follow the gold route line on the minimap,'],
    ['or ignore it — the island rewards wandering.'],
  ];
  rows.forEach(([a, b], i) => {
    const y = H / 2 - 128 + i * 32;
    g.fillStyle = '#ffd250';
    g.font = 'bold 18px Georgia, serif';
    g.fillText(a, W / 2 - 280, y);
    g.fillStyle = '#eef3fa';
    g.font = '18px Georgia, serif';
    g.fillText(b, W / 2 - 60, y);
  });
  g.textAlign = 'left';
}

export function drawBigMap(g, state, minimapBase, time) {
  const W = g.canvas.width, H = g.canvas.height;
  g.fillStyle = 'rgba(12,16,28,0.78)';
  g.fillRect(0, 0, W, H);
  const scale = Math.min((W - 160) / MAP_W, (H - 140) / MAP_H);
  const w = MAP_W * scale, h = MAP_H * scale;
  const x0 = (W - w) / 2, y0 = (H - h) / 2;
  panel(g, x0 - 14, y0 - 44, w + 28, h + 72, 16);
  g.fillStyle = '#ffe9b8';
  g.font = 'bold 24px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('SABLE COAST — every road, shore and summit', W / 2, y0 - 14);
  g.imageSmoothingEnabled = false;
  g.drawImage(minimapBase, x0, y0, w, h);
  g.imageSmoothingEnabled = true;
  const proj = (x, y) => [x0 + (x / WORLD_W) * w, y0 + (y / WORLD_H) * h];
  if (state.target) {
    const [px, py] = proj(state.player.x, state.player.y);
    const [tx, ty] = proj(state.target.x, state.target.y);
    g.strokeStyle = '#ffd250';
    g.lineWidth = 3;
    g.setLineDash([9, 7]);
    g.lineDashOffset = -time * 30;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(tx, ty);
    g.stroke();
    g.setLineDash([]);
  }
  g.font = 'bold 15px Georgia, serif';
  for (const lm of LANDMARKS) {
    const [lx, ly] = proj(lm.x, lm.y);
    g.fillStyle = '#fff3d0';
    g.strokeStyle = 'rgba(60,45,20,0.9)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(lx, ly, 4.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(14,20,34,0.85)';
    const label = lm.name;
    const tw = g.measureText(label).width;
    g.fillRect(lx + 8, ly - 10, tw + 10, 20);
    g.fillStyle = '#fff3d0';
    g.textAlign = 'left';
    g.fillText(label, lx + 13, ly + 5);
  }
  const [px, py] = proj(state.player.x, state.player.y);
  g.fillStyle = '#ff5a4a';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(px, py, 7, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#bcd6f0';
  g.font = '16px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('Press M to return to the road', W / 2, y0 + h + 22);
  g.textAlign = 'left';
}
