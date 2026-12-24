// main.js — Sable Coast Courier: game state, movement and the frame loop.
// You are the island's only courier. Ten deliveries cross every biome;
// how you travel — foot, swim, buggy, road or shortcut — is up to you.

import { WORLD_W, WORLD_H, LANDMARKS, landmark, buildScenery, buildCoins, isWater, onRoad, elevation } from './world.js';
import { paintTerrain, drawTerrainSlice, drawWaterLife, drawTree, drawRock, drawCactus, drawHouse, drawLamp, drawLandmark, drawCoin, drawPerson, drawBuggy, drawDeer, drawBird } from './render.js';
import { paintMinimapBase, drawHud, drawStartScreen, drawHelp, drawBigMap } from './hud.js';
import { QuestLog } from './quests.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { makeRng, clamp, dist } from './random.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const VIEW_W = canvas.width;
const VIEW_H = canvas.height;
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const terrain = paintTerrain();
const minimapBase = paintMinimapBase();
const scenery = buildScenery();
const coins = buildCoins();
const quests = new QuestLog();
const input = new Input(canvas);
const sound = new SoundBank();
const rng = makeRng(4242);

const player = {
  x: 520, y: 980, vx: 0, vy: 0, speed: 0, face: 1, phase: 0,
  skin: '#e8b08a', shirt: '#2e7d8c', pants: '#4a4238', hat: '#d9a05b',
  running: false, swimming: false, pack: false,
};
const buggy = { x: 585, y: 1015, angle: -0.5, speed: 0, wheelSpin: 0, fuel: 1 };
let inBuggy = false;
let stamina = 1;
let coinCount = 0;
let mode = shot ? 'play' : 'start'; // start | play | help | map | pause
let dayT = 0.36;                    // 0..1 across a full day; starts mid-morning
let weather = 'clear';
let weatherTimer = 40;
let toast = '';
let toastUntil = 0;
let stepTimer = 0;
let wasSwimming = false;

// Villagers wandering Emberwick and the landmarks.
const villagerLooks = [
  { skin: '#c98a5e', shirt: '#b5523c', pants: '#3c4454', hat: '#e8e2d4' },
  { skin: '#e8b08a', shirt: '#7d5a8c', pants: '#4a4238', hat: '#c94f43' },
  { skin: '#8a5a3c', shirt: '#d9a05b', pants: '#2e5a6b', hat: '#4f7d8c' },
  { skin: '#f0c8a0', shirt: '#4d9a52', pants: '#5d4630', hat: '#f2e4c8' },
];
const villagers = [];
{
  const spots = [[760, 920], [700, 860], [830, 970], [470, 1010], [920, 1540], [1980, 880], [300, 660], [760, 920]];
  spots.forEach(([hx, hy], i) => {
    villagers.push({
      x: hx + (rng() - 0.5) * 90, y: hy + (rng() - 0.5) * 70,
      homeX: hx, homeY: hy, tx: hx, ty: hy, wait: rng() * 3,
      speed: 0, face: 1, phase: rng() * 6, ...villagerLooks[i % villagerLooks.length],
    });
  });
}
const deer = [];
for (let i = 0; i < 7; i++) {
  deer.push({
    x: 1000 + rng() * 900, y: 1150 + rng() * 550, tx: 0, ty: 0,
    speed: 0, face: 1, phase: rng() * 6, wait: rng() * 4,
  });
  deer[i].tx = deer[i].x; deer[i].ty = deer[i].y;
}
const birds = [];
for (let i = 0; i < 14; i++) {
  birds.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, vx: 26 + rng() * 30, vy: (rng() - 0.5) * 14, phase: rng() * 6 });
}

// Deterministic screenshot scenes: real gameplay states, posed by position.
function poseShot(name) {
  if (name === 'cover') {
    // Golden hour on the harbour road: courier + buggy in front, Emberwick
    // behind, Gullspire Lighthouse up the coast, route line to the delivery.
    player.x = 505; player.y = 1048; player.face = 1; player.pack = true;
    buggy.x = 605; buggy.y = 1078; buggy.angle = -0.28;
    quests.index = 1; quests.done = 1; quests.carrying = true;
    coinCount = 85; dayT = 0.72; weather = 'clear';
  } else if (name === 'map') {
    player.x = 1150; player.y = 1180; player.pack = true;
    quests.index = 3; quests.done = 3; quests.carrying = true;
    coinCount = 140; dayT = 0.4; mode = 'map';
  } else if (name === 'mesa') {
    player.x = 2064; player.y = 806; player.face = -1; player.pack = true;
    buggy.x = 1952; buggy.y = 920; buggy.angle = -0.7;
    quests.index = 6; quests.done = 6; quests.carrying = true;
    coinCount = 265; dayT = 0.62; weather = 'clear';
  } else if (name === 'route') {
    // On the south road by the windmill, route line leading onward.
    player.x = 862; player.y = 1492; player.face = 1; player.pack = true;
    buggy.x = 1010; buggy.y = 1562; buggy.angle = 3.0;
    quests.index = 2; quests.done = 2; quests.carrying = true;
    coinCount = 120; dayT = 0.3; weather = 'petals';
  }
}
if (shot) poseShot(shot);

const cam = { x: 0, y: 0 };
function updateCamera(dt) {
  const focus = inBuggy ? buggy : player;
  const lookX = clamp(focus.x - VIEW_W / 2 + (inBuggy ? Math.cos(buggy.angle) * 90 : player.vx * 0.35), 0, WORLD_W - VIEW_W);
  const lookY = clamp(focus.y - VIEW_H / 2 + (inBuggy ? Math.sin(buggy.angle) * 60 : player.vy * 0.35), 0, WORLD_H - VIEW_H);
  const k = shot ? 1 : Math.min(1, dt * 4.5);
  cam.x += (lookX - cam.x) * k;
  cam.y += (lookY - cam.y) * k;
}
updateCamera(1);

function nearestLandmark(x, y, radius) {
  let best = null, bestD = radius;
  for (const lm of LANDMARKS) {
    const d = dist(x, y, lm.x, lm.y);
    if (d < bestD) { best = lm; bestD = d; }
  }
  return best;
}

function say(text, now, secs = 5) { toast = text; toastUntil = now + secs; }

function updatePlayer(dt, now) {
  const axis = input.axis();
  player.swimming = isWater(player.x, player.y);
  if (player.swimming && !wasSwimming) sound.splash();
  wasSwimming = player.swimming;
  const wantRun = input.down('shift') && stamina > 0.02 && !player.swimming;
  player.running = wantRun && (axis.x || axis.y);
  const topSpeed = player.swimming ? 95 : player.running ? 265 : 165;
  const accel = player.swimming ? 320 : 900;
  player.vx += (axis.x * topSpeed - player.vx) * Math.min(1, dt * (accel / topSpeed));
  player.vy += (axis.y * topSpeed - player.vy) * Math.min(1, dt * (accel / topSpeed));
  if (!axis.x && !axis.y) { player.vx *= Math.pow(0.0001, dt); player.vy *= Math.pow(0.0001, dt); }
  player.x = clamp(player.x + player.vx * dt, 24, WORLD_W - 24);
  player.y = clamp(player.y + player.vy * dt, 24, WORLD_H - 24);
  player.speed = Math.hypot(player.vx, player.vy);
  if (Math.abs(player.vx) > 12) player.face = Math.sign(player.vx);
  if (player.running) stamina = Math.max(0, stamina - dt * 0.22);
  else stamina = Math.min(1, stamina + dt * (player.speed < 20 ? 0.3 : 0.12));
  if (player.speed > 40 && !player.swimming) {
    stepTimer -= dt * player.speed;
    if (stepTimer <= 0) { sound.step(player.running); stepTimer = 95; }
  }
  // Coins.
  for (const coin of coins) {
    if (!coin.taken && dist(player.x, player.y, coin.x, coin.y) < 30) {
      coin.taken = true;
      coinCount += 5;
      sound.coin();
      say('A hidden coin! +5', now, 2.2);
    }
  }
}

function updateBuggy(dt, now) {
  const axis = input.axis();
  const road = onRoad(buggy.x, buggy.y);
  const water = isWater(buggy.x, buggy.y);
  const topSpeed = water ? 60 : road ? 430 : 235;
  const throttle = -axis.y; // W drives forward, S brakes/reverses
  if (buggy.fuel > 0) {
    buggy.speed += throttle * (road ? 300 : 200) * dt;
  } else if (throttle !== 0) {
    say('Out of fuel — refuel at Emberwick Harbor or Red Mesa Camp.', now, 3);
  }
  buggy.speed *= Math.pow(water ? 0.05 : road ? 0.55 : 0.28, dt);
  buggy.speed = clamp(buggy.speed, -130, topSpeed);
  if (Math.abs(buggy.speed) > 6) {
    buggy.angle += axis.x * 1.9 * dt * Math.sign(buggy.speed) * clamp(Math.abs(buggy.speed) / 160, 0.25, 1);
  }
  buggy.x = clamp(buggy.x + Math.cos(buggy.angle) * buggy.speed * dt, 30, WORLD_W - 30);
  buggy.y = clamp(buggy.y + Math.sin(buggy.angle) * buggy.speed * dt, 30, WORLD_H - 30);
  buggy.wheelSpin += (buggy.speed * dt) / 11;
  if (Math.abs(buggy.speed) > 20) {
    buggy.fuel = Math.max(0, buggy.fuel - dt * (road ? 0.006 : 0.013));
  }
  player.x = buggy.x;
  player.y = buggy.y;
  player.speed = Math.abs(buggy.speed);
  sound.setEngine(true, Math.abs(buggy.speed) / 430);
  for (const coin of coins) {
    if (!coin.taken && dist(buggy.x, buggy.y, coin.x, coin.y) < 42) {
      coin.taken = true;
      coinCount += 5;
      sound.coin();
    }
  }
}

function interact(now) {
  const here = inBuggy ? buggy : player;
  const lm = nearestLandmark(here.x, here.y, 120);
  if (lm) {
    if ((lm.id === 'harbor' || lm.id === 'mesa') && buggy.fuel < 0.98 && dist(here.x, here.y, buggy.x, buggy.y) < 160) {
      buggy.fuel = 1;
      say('Buggy refuelled. The road is yours.', now);
      sound.pickup();
      return;
    }
    const earned = quests.interact(lm.id, now);
    if (earned > 0) {
      coinCount += earned;
      player.pack = false;
      sound.deliver();
      if (!quests.current()) say('Every delivery made. Sable Coast salutes its courier!', now, 8);
      return;
    }
    if (quests.carrying && player.pack === false) player.pack = true;
    if (quests.messageUntil > now) { say(quests.message, now, 6); sound.pickup(); player.pack = quests.carrying; return; }
  }
  if (!inBuggy && dist(player.x, player.y, buggy.x, buggy.y) < 64) {
    inBuggy = true;
    sound.door();
    say('In the buggy. W/S drive, A/D steer, E to hop out.', now, 3.5);
  } else if (inBuggy) {
    inBuggy = false;
    player.x = buggy.x + Math.cos(buggy.angle + Math.PI / 2) * 44;
    player.y = buggy.y + Math.sin(buggy.angle + Math.PI / 2) * 44;
    player.vx = 0; player.vy = 0;
    sound.door();
    sound.setEngine(false, 0);
  }
}

function promptText() {
  const here = inBuggy ? buggy : player;
  const lm = nearestLandmark(here.x, here.y, 120);
  const q = quests.current();
  if (lm && q) {
    if (!quests.carrying && lm.id === q.from) return `E — pick up ${q.item}`;
    if (quests.carrying && lm.id === q.to) return `E — deliver to ${lm.name}`;
  }
  if (lm && (lm.id === 'harbor' || lm.id === 'mesa') && buggy.fuel < 0.98) return 'E — refuel the buggy';
  if (!inBuggy && dist(player.x, player.y, buggy.x, buggy.y) < 64) return 'E — drive the buggy';
  if (inBuggy) return 'E — hop out';
  return '';
}

function wander(entity, dt, radius, speed) {
  entity.wait -= dt;
  const d = dist(entity.x, entity.y, entity.tx, entity.ty);
  if (d < 8) {
    entity.speed = 0;
    if (entity.wait <= 0) {
      entity.tx = entity.homeX !== undefined ? entity.homeX + (rng() - 0.5) * radius * 2 : clamp(entity.x + (rng() - 0.5) * radius * 2, 80, WORLD_W - 80);
      entity.ty = entity.homeY !== undefined ? entity.homeY + (rng() - 0.5) * radius * 1.4 : clamp(entity.y + (rng() - 0.5) * radius * 1.4, 80, WORLD_H - 80);
      if (isWater(entity.tx, entity.ty)) { entity.tx = entity.x; entity.ty = entity.y; }
      entity.wait = 1.5 + rng() * 4;
    }
    return;
  }
  const vx = ((entity.tx - entity.x) / d) * speed;
  const vy = ((entity.ty - entity.y) / d) * speed;
  entity.x += vx * dt;
  entity.y += vy * dt;
  entity.speed = speed;
  if (Math.abs(vx) > 4) entity.face = Math.sign(vx);
}

function updateAmbient(dt) {
  for (const v of villagers) wander(v, dt, 110, 52);
  for (const d of deer) {
    const pd = dist(d.x, d.y, player.x, player.y);
    if (pd < 150) { // startle and bound away
      d.tx = clamp(d.x + (d.x - player.x) * 2.4, 80, WORLD_W - 80);
      d.ty = clamp(d.y + (d.y - player.y) * 2.4, 80, WORLD_H - 80);
      if (isWater(d.tx, d.ty)) { d.tx = d.x; d.ty = d.y; }
      d.wait = 2;
    }
    wander(d, dt, 320, pd < 170 ? 190 : 62);
  }
  for (const b of birds) {
    b.x += b.vx * dt;
    b.y += b.vy * dt + Math.sin(performance.now() / 700 + b.phase) * 6 * dt;
    if (b.x > WORLD_W + 60) { b.x = -60; b.y = rng() * WORLD_H; }
    if (b.y < -40) b.y = WORLD_H + 40;
    if (b.y > WORLD_H + 40) b.y = -40;
  }
  weatherTimer -= dt;
  if (weatherTimer <= 0) {
    weather = ['clear', 'clear', 'petals', 'rain'][Math.floor(rng() * 4)];
    weatherTimer = 45 + rng() * 45;
  }
  dayT = (dayT + dt / 420) % 1; // a full day every seven minutes
}

// Sun position drives the golden-hour / dusk tint.
function daylight() {
  const sun = Math.sin(dayT * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5; // 0 night .. 1 noon
  return sun;
}
function clockText() {
  const mins = Math.floor(dayT * 24 * 60);
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function drawWorld(time) {
  drawTerrainSlice(g, terrain, cam, VIEW_W, VIEW_H);
  g.save();
  g.translate(-cam.x, -cam.y);
  drawWaterLife(g, cam, VIEW_W, VIEW_H, time);
  const x0 = cam.x - 160, x1 = cam.x + VIEW_W + 160;
  const y0 = cam.y - 220, y1 = cam.y + VIEW_H + 120;
  const visible = (o) => o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1;
  // Flat things first: flowers, coins.
  for (const f of scenery.flowers) {
    if (!visible(f)) continue;
    g.fillStyle = ['#f2f0f7', '#f6c945', '#e86a92', '#b48ce0'][Math.floor(f.hue * 4)];
    g.beginPath();
    g.arc(f.x, f.y, 3, 0, Math.PI * 2);
    g.fill();
  }
  for (const coin of coins) if (!coin.taken && visible(coin)) drawCoin(g, coin, time);
  // Everything with height, painter-sorted by ground position.
  const drawables = [];
  for (const t of scenery.trees) if (visible(t)) drawables.push({ y: t.y, fn: () => drawTree(g, t, time) });
  for (const r of scenery.rocks) if (visible(r)) drawables.push({ y: r.y, fn: () => drawRock(g, r) });
  for (const c of scenery.cacti) if (visible(c)) drawables.push({ y: c.y, fn: () => drawCactus(g, c) });
  for (const h of scenery.houses) if (visible(h)) drawables.push({ y: h.y + 24, fn: () => drawHouse(g, h, time) });
  const sun = daylight();
  const dusk = clamp(1 - Math.abs(sun - 0.32) * 3.2, 0, 1) + clamp(0.25 - sun, 0, 0.25) * 2;
  for (const l of scenery.lamps) if (visible(l)) drawables.push({ y: l.y, fn: () => drawLamp(g, l, clamp(dusk, 0, 1)) });
  for (const lm of LANDMARKS) if (visible(lm)) drawables.push({ y: lm.y + 30, fn: () => drawLandmark(g, lm, time, clamp(dusk, 0, 1)) });
  for (const v of villagers) if (visible(v)) drawables.push({ y: v.y, fn: () => drawPerson(g, v, time) });
  for (const d of deer) if (visible(d)) drawables.push({ y: d.y, fn: () => drawDeer(g, d, time) });
  drawables.push({ y: buggy.y + 18, fn: () => drawBuggy(g, buggy, time) });
  if (!inBuggy) drawables.push({ y: player.y, fn: () => drawPerson(g, player, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  // Objective beacon: a shaft of light over the delivery point.
  const target = quests.target();
  if (target && mode === 'play') {
    const pulse = 0.5 + Math.sin(time * 4) * 0.18;
    const grad = g.createLinearGradient(0, target.y - 260, 0, target.y);
    grad.addColorStop(0, 'rgba(255,210,80,0)');
    grad.addColorStop(1, `rgba(255,210,80,${pulse * 0.55})`);
    g.fillStyle = grad;
    g.fillRect(target.x - 16, target.y - 260, 32, 260);
    g.strokeStyle = `rgba(255,210,80,${pulse + 0.3})`;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(target.x, target.y + 8, 44 + Math.sin(time * 4) * 6, 15, 0, 0, Math.PI * 2);
    g.stroke();
  }
  for (const b of birds) if (visible(b)) drawBird(g, { x: b.x, y: b.y - 130 }, time);
  g.restore();

  // Day-cycle tint: golden at the edges of the day, deep blue at night.
  // (`sun` was already sampled above for the lamps.)
  if (sun < 0.55) {
    const night = clamp((0.55 - sun) / 0.55, 0, 1);
    g.fillStyle = `rgba(24,32,72,${night * 0.42})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  const golden = clamp(1 - Math.abs(sun - 0.38) * 4.2, 0, 1);
  if (golden > 0.03) {
    g.fillStyle = `rgba(255,150,60,${golden * 0.16})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Vignette to frame the scene.
  const vig = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(10,14,24,0.34)');
  g.fillStyle = vig;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  drawWeather(time);
}

function drawWeather(time) {
  if (weather === 'clear') return;
  g.save();
  if (weather === 'rain') {
    g.strokeStyle = 'rgba(190,220,245,0.5)';
    g.lineWidth = 1.6;
    g.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = ((i * 173 + time * 420) % (VIEW_W + 80)) - 40;
      const y = (i * 291 + time * 760) % VIEW_H;
      g.moveTo(x, y);
      g.lineTo(x - 5, y + 17);
    }
    g.stroke();
    g.fillStyle = 'rgba(70,90,120,0.13)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  } else if (weather === 'petals') {
    for (let i = 0; i < 60; i++) {
      const x = ((i * 211 + time * 46 + Math.sin(time + i) * 26) % (VIEW_W + 40)) - 20;
      const y = (i * 149 + time * 34) % VIEW_H;
      g.fillStyle = i % 3 ? 'rgba(246,201,69,0.75)' : 'rgba(255,214,224,0.85)';
      g.save();
      g.translate(x, y);
      g.rotate(time * 2 + i);
      g.beginPath();
      g.ellipse(0, 0, 5, 2.6, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  g.restore();
}

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const time = nowMs / 1000;
  const now = time;

  if (mode === 'start') {
    updateAmbient(dt * 0.4);
    cam.x = clamp(760 - VIEW_W / 2 + Math.sin(time * 0.07) * 260, 0, WORLD_W - VIEW_W);
    cam.y = clamp(920 - VIEW_H / 2 + Math.cos(time * 0.05) * 130, 0, WORLD_H - VIEW_H);
    drawWorld(time);
    drawStartScreen(g, time);
    if (input.hit('enter', ' ') || input.mouse.clicked) {
      mode = 'play';
      sound.unlock();
      say('First job: collect the kippers at Emberwick Harbor.', now, 6);
    }
  } else {
    if (input.hit('m') && mode !== 'help') mode = mode === 'map' ? 'play' : 'map';
    if (input.hit('h')) mode = mode === 'help' ? 'play' : 'help';
    if (input.hit('p', 'escape')) mode = mode === 'pause' ? 'play' : 'pause';
    if (mode === 'play') {
      sound.unlock();
      if (inBuggy) updateBuggy(dt, now); else updatePlayer(dt, now);
      if (input.hit('e')) interact(now);
      updateAmbient(dt);
      updateCamera(dt);
    }
    drawWorld(time);
    const target = quests.target();
    const heading = inBuggy
      ? Math.atan2(Math.cos(buggy.angle), -Math.sin(buggy.angle))
      : (player.speed > 12 ? Math.atan2(player.vx, -player.vy) : 0);
    drawHud(g, {
      player, target, coins: coinCount, clockText: clockText(),
      questTitle: quests.current() ? `DELIVERY ${quests.done + 1} OF 10` : 'ROUND COMPLETE',
      objective: quests.objectiveText(),
      stamina, fuel: buggy.fuel, inBuggy, buggySpeed: buggy.speed,
      heading,
      message: toastUntil > now ? toast : (quests.messageUntil > now ? quests.message : ''),
      prompt: mode === 'play' ? promptText() : '',
    }, minimapBase, time);
    if (mode === 'map') drawBigMap(g, { player, target }, minimapBase, time);
    if (mode === 'help') drawHelp(g);
    if (mode === 'pause') {
      g.fillStyle = 'rgba(12,16,28,0.55)';
      g.fillRect(0, 0, VIEW_W, VIEW_H);
      g.fillStyle = '#fff3d0';
      g.font = 'bold 44px Georgia, serif';
      g.textAlign = 'center';
      g.fillText('Paused — the island waits', VIEW_W / 2, VIEW_H / 2);
      g.font = '18px Georgia, serif';
      g.fillStyle = '#bcd6f0';
      g.fillText('P or ESC to keep riding', VIEW_W / 2, VIEW_H / 2 + 38);
      g.textAlign = 'left';
    }
  }
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
