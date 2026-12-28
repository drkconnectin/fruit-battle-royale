
/* Fruit Royale - original island battle royale. Dr. Michael Kanevsky */
(function () {
'use strict';
var canvas = document.getElementById('game'), ctx = canvas.getContext('2d', { alpha: false });
var lobbyEl = document.getElementById('lobby');
var TAU = Math.PI * 2;
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function $(id) { return document.getElementById(id); }

/* ---------- high resolution canvas ---------- */
var VW = 0, VH = 0, DPR = 1;
function resize() {
  DPR = Math.max(1, window.devicePixelRatio || 1);
  VW = window.innerWidth; VH = window.innerHeight;
  canvas.width = Math.round(VW * DPR); canvas.height = Math.round(VH * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });
resize();

/* ---------- content ---------- */
var COLORS = ['#ff3b5c', '#ffc928', '#9b5cff', '#2fd36b', '#ff8a1f', '#22c8ee'];
var HATS = ['strawberry', 'lemon', 'grape', 'broccoli', 'carrot', 'blueberry'];
var BOT_NAMES = ['Sprout', 'Pickles', 'Mochi', 'Turnip', 'Kiwi', 'Nacho', 'Olive', 'Pepper', 'Waffle', 'Bean', 'Coco', 'Mango', 'Tofu', 'Plum', 'Radish', 'Jelly', 'Noodle', 'Fig', 'Churro', 'Peanut', 'Dumpling', 'Sorbet', 'Biscuit'];
var WEAPONS = {
  grapes:    { name: 'Grape Popper', proj: 'grape', dmg: 9, rate: 0.26, speed: 760, life: 0.75, spread: 0.04, n: 1, ammo: Infinity, r: 7 },
  banana:    { name: 'Banana Blaster', proj: 'banana', dmg: 11, rate: 0.16, speed: 820, life: 0.7, spread: 0.12, n: 1, ammo: 40, r: 9 },
  tomato:    { name: 'Tomato Tosser', proj: 'tomato', dmg: 26, rate: 0.7, speed: 560, life: 1.0, spread: 0.02, n: 1, ammo: 14, r: 13, splash: 70 },
  carrot:    { name: 'Carrot Rifle', proj: 'carrot', dmg: 34, rate: 0.85, speed: 1250, life: 0.9, spread: 0.005, n: 1, ammo: 10, r: 8 },
  corn:      { name: 'Corn Cob Shotgun', proj: 'kernel', dmg: 9, rate: 0.8, speed: 700, life: 0.42, spread: 0.5, n: 6, ammo: 12, r: 6 },
  broccoli:  { name: 'Broccoli Boomstick', proj: 'floret', dmg: 12, rate: 0.65, speed: 640, life: 0.55, spread: 0.36, n: 4, ammo: 14, r: 9 },
  gummy:     { name: 'Gummy Gatling', proj: 'gummy', dmg: 7, rate: 0.085, speed: 780, life: 0.65, spread: 0.16, n: 1, ammo: 70, r: 7 },
  lolli:     { name: 'Lollipop Launcher', proj: 'lolli', dmg: 22, rate: 0.55, speed: 620, life: 1.3, spread: 0.0, n: 1, ammo: 12, r: 12, bounce: 2 },
  melon:     { name: 'Melon Mortar', proj: 'melon', dmg: 30, rate: 1.1, speed: 480, life: 1.1, spread: 0.02, n: 1, ammo: 8, r: 18, splash: 110 },
  jawbreaker:{ name: 'Jawbreaker Cannon', proj: 'jaw', dmg: 40, rate: 1.2, speed: 520, life: 1.8, spread: 0, n: 1, ammo: 6, r: 16, bounce: 3 }
};
var POWERS = {
  peel:   { name: 'Banana Peel', icon: 'peel' },
  chili:  { name: 'Chili Dash', icon: 'chili' },
  bubble: { name: 'Bubblegum Shield', icon: 'bubble' },
  sugar:  { name: 'Sugar Rush', icon: 'sugar' },
  wall:   { name: 'Gummy Wall', icon: 'wall' }
};
var POWER_KEYS = Object.keys(POWERS);

/* ---------- world ---------- */
var WORLD = 3600, ISLAND = { x: 1800, y: 1800, r: 1560 };
var G = null;
var cfg = { humans: 2, total: 16, touch: null, sound: true, names: ['', '', '', '', '', ''] };
try { var saved = JSON.parse(localStorage.getItem('fruit_royale_cfg') || 'null'); if (saved) Object.assign(cfg, saved); } catch (e) {}
cfg.humans = clamp(cfg.humans | 0 || 2, 2, 6);

function buildWorld() {
  var w = { deco: [], covers: [], loot: [] };
  var i, a, r, x, y;
  // ground decorations: flowers, candy dots, grass tufts, sprinkles
  var decoCols = ['#ff7eb6', '#fff06a', '#ffffff', '#9ef0ff', '#c7ff8a', '#ffb36b', '#d9a6ff'];
  for (i = 0; i < 900; i++) {
    a = Math.random() * TAU; r = Math.sqrt(Math.random()) * (ISLAND.r - 40);
    w.deco.push({ x: ISLAND.x + Math.cos(a) * r, y: ISLAND.y + Math.sin(a) * r, k: Math.random(), c: pick(decoCols), s: rnd(4, 11), rot: Math.random() * TAU });
  }
  // zones: orchard trees, pumpkin patch, candy cane forest, jelly ponds
  function spot(minR) { var aa = Math.random() * TAU, rr = Math.sqrt(Math.random()) * (ISLAND.r - (minR || 160)); return { x: ISLAND.x + Math.cos(aa) * rr, y: ISLAND.y + Math.sin(aa) * rr }; }
  function free(p, d) { for (var q = 0; q < w.covers.length; q++) if (dist(p.x, p.y, w.covers[q].x, w.covers[q].y) < d + w.covers[q].r) return false; return dist(p.x, p.y, ISLAND.x, ISLAND.y) < ISLAND.r - 90; }
  var kinds = [];
  for (i = 0; i < 46; i++) kinds.push('tree');
  for (i = 0; i < 16; i++) kinds.push('pumpkin');
  for (i = 0; i < 18; i++) kinds.push('cane');
  for (i = 0; i < 22; i++) kinds.push('crate');
  for (i = 0; i < 12; i++) kinds.push('cupcake');
  for (i = 0; i < 8; i++) kinds.push('pond');
  for (i = 0; i < 14; i++) kinds.push('rock');
  kinds.forEach(function (k) {
    for (var t = 0; t < 30; t++) {
      var p = spot();
      var rad = k === 'pond' ? rnd(70, 120) : k === 'tree' ? rnd(34, 48) : k === 'cupcake' ? rnd(40, 56) : k === 'crate' ? rnd(30, 40) : rnd(26, 38);
      if (!free(p, rad + 30)) continue;
      var fruit = pick(['apple', 'orange', 'cherry', 'pear']);
      w.covers.push({ x: p.x, y: p.y, r: rad, k: k, fruit: fruit, hp: k === 'crate' ? 60 : Infinity, rot: Math.random() * TAU, solid: k !== 'pond' });
      break;
    }
  });
  // loot chests
  var wk = ['banana', 'tomato', 'carrot', 'corn', 'broccoli', 'gummy', 'lolli', 'melon', 'jawbreaker'];
  for (i = 0; i < 70; i++) {
    for (var t2 = 0; t2 < 30; t2++) {
      var p2 = spot(120);
      if (!free(p2, 26)) continue;
      var roll = Math.random();
      var item;
      if (roll < 0.55) item = { type: 'weapon', w: pick(wk) };
      else if (roll < 0.72) item = { type: 'juice' };
      else if (roll < 0.86) item = { type: 'gum' };
      else item = { type: 'power', p: pick(POWER_KEYS) };
      w.loot.push({ x: p2.x, y: p2.y, item: item, bob: Math.random() * TAU, chest: roll < 0.55 });
      break;
    }
  }
  return w;
}

/* ---------- match ---------- */
function makeFighter(idx, human, slot) {
  return {
    idx: idx, human: human, slot: slot,
    name: human ? (cfg.names[slot] || 'Player ' + (slot + 1)) : BOT_NAMES[idx % BOT_NAMES.length],
    color: human ? COLORS[slot] : pick(['#f4f1de', '#ffd6a5', '#caffbf', '#bde0fe', '#ffc6ff', '#fdffb6', '#e0c3fc']),
    hat: human ? HATS[slot] : pick(HATS.concat(['donut', 'mushroom'])),
    x: 0, y: 0, vx: 0, vy: 0, ang: 0, alt: 1, landed: false,
    hp: 100, shield: 0, alive: true, weapon: 'grapes', ammo: Infinity, power: null, powerT: 0,
    cool: 0, kx: 0, ky: 0, slip: 0, speed: 0, bubble: 0, hurt: 0, kills: 0, place: 0,
    tx: 0, ty: 0, think: 0, target: null, strafe: 1, walk: 0, dropTX: 0, dropTY: 0, muzzle: 0, face: 1
  };
}

function startMatch(n) {
  n = clamp(n || cfg.humans, 2, 6);
  var w = buildWorld();
  var total = Math.max(cfg.total, n + 2);
  var fs = [], i;
  for (i = 0; i < total; i++) fs.push(makeFighter(i, i < n, i));
  // drop: everyone starts in the sky, spread around, drifting toward chosen spots
  var dropAng = Math.random() * TAU;
  fs.forEach(function (f, k) {
    var a = dropAng + (k / total) * 0.6;
    f.x = ISLAND.x - Math.cos(dropAng) * 900 + rnd(-300, 300);
    f.y = ISLAND.y - Math.sin(dropAng) * 900 + rnd(-300, 300);
    f.alt = 1;
    var ta = Math.random() * TAU, tr = Math.sqrt(Math.random()) * ISLAND.r * 0.8;
    f.dropTX = ISLAND.x + Math.cos(ta) * tr; f.dropTY = ISLAND.y + Math.sin(ta) * tr;
    f.ang = Math.atan2(f.dropTY - f.y, f.dropTX - f.x);
  });
  G = {
    mode: 'drop', humans: n, fighters: fs, world: w, bullets: [], parts: [], pops: [], peels: [], walls: [], rings: [],
    t: 0, dropT: 0, alive: total, storm: { x: ISLAND.x, y: ISLAND.y, r: ISLAND.r + 260, nx: ISLAND.x, ny: ISLAND.y, nr: ISLAND.r + 260, phase: 0, wait: 14, shrinking: false, st: 0 },
    winner: null, overT: 0, feed: [], shake: 0
  };
  lobbyEl.hidden = true;
  snd('drop');
}

function stormNext() {
  var s = G.storm;
  s.phase++;
  var nr = Math.max(90, s.r * 0.62);
  var a = Math.random() * TAU, d = Math.random() * Math.max(0, s.r - nr) * 0.8;
  s.nr = nr; s.nx = clamp(s.x + Math.cos(a) * d, ISLAND.x - ISLAND.r, ISLAND.x + ISLAND.r); s.ny = clamp(s.y + Math.sin(a) * d, ISLAND.y - ISLAND.r, ISLAND.y + ISLAND.r);
  s.ox = s.x; s.oy = s.y; s.or = s.r;
  s.shrinking = true; s.st = 0; s.dur = 16;
  feed('The sour cloud is shrinking!');
}
function feed(text) { G.feed.push({ text: text, t: 0 }); if (G.feed.length > 5) G.feed.shift(); }

/* ---------- input ---------- */
var keys = Object.create(null);
var KEYMAPS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', shoot: ['Space'], power: ['ShiftLeft'], label: 'WASD + Space, Shift' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', shoot: ['Enter', 'NumpadEnter'], power: ['ShiftRight', 'ControlRight'], label: 'Arrows + Enter, R-Shift' },
  { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', shoot: ['KeyU'], power: ['KeyO'], label: 'IJKL + U, O' },
  { up: 'KeyT', down: 'KeyG', left: 'KeyF', right: 'KeyH', shoot: ['KeyR'], power: ['KeyY'], label: 'TFGH + R, Y' },
  { up: 'Numpad8', down: 'Numpad5', left: 'Numpad4', right: 'Numpad6', shoot: ['Numpad0'], power: ['NumpadDecimal', 'NumpadAdd'], label: 'Numpad 8456 + 0' },
  { up: 'KeyZ', down: 'KeyX', left: 'KeyC', right: 'KeyV', shoot: ['KeyB'], power: ['KeyN'], label: 'ZXCV + B, N' }
];
var mouse = { x: 0, y: 0, down: false, used: false };
window.addEventListener('keydown', function (e) {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab'].indexOf(e.code) >= 0) e.preventDefault();
  if (e.code === 'Enter' || e.code === 'Space') { if (!lobbyEl.hidden && !e.repeat) startMatch(cfg.humans); else if (G && G.mode === 'over' && G.overT > 1.2) backToLobby(); }
  if (e.code === 'Escape' && G && G.mode !== 'lobby') backToLobby();
  if (e.code === 'KeyM') cfg.sound = !cfg.sound;
}, { passive: false });
window.addEventListener('keyup', function (e) { keys[e.code] = false; });
window.addEventListener('blur', function () { keys = Object.create(null); });
canvas.addEventListener('mousemove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true; });
canvas.addEventListener('mousedown', function (e) { if (e.pointerType === 'touch') return; mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; });
window.addEventListener('mouseup', function () { mouse.down = false; });
canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

/* touch sticks, one pair per viewport */
var touches = {}; // pointerId -> {slot, kind, ox, oy, x, y}
var touchState = [];
for (var ts = 0; ts < 6; ts++) touchState.push({ mx: 0, my: 0, ax: 0, ay: 0, power: false, powerId: null });
var views = [];
function touchOn() { return cfg.touch === null ? (('ontouchstart' in window) || navigator.maxTouchPoints > 0) : cfg.touch; }
function viewAt(x, y) { for (var i = 0; i < views.length; i++) { var v = views[i]; if (x >= v.x && x < v.x + v.w && y >= v.y && y < v.y + v.h) return v; } return null; }
function miniSize(v) { return clamp(Math.min(v.w, v.h) * 0.2, 70, 140); }
function powerBtn(v) { var s = stickSize(v); return { x: v.x + v.w - s * 0.62, y: v.y + v.h - s * 2.35, r: s * 0.36 }; }
function stickSize(v) { return clamp(Math.min(v.w, v.h) * 0.24, 44, 110); }
canvas.addEventListener('pointerdown', function (e) {
  if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
  if (!G || lobbyEl.hidden === false) return;
  if (G.mode === 'over') { if (G.overT > 1.2) backToLobby(); return; }
  var v = viewAt(e.clientX, e.clientY); if (!v) return;
  var pb = powerBtn(v);
  if (dist(e.clientX, e.clientY, pb.x, pb.y) < pb.r * 1.3) { touches[e.pointerId] = { slot: v.slot, kind: 'power' }; touchState[v.slot].power = true; return; }
  var kind = e.clientX < v.x + v.w / 2 ? 'move' : 'aim';
  touches[e.pointerId] = { slot: v.slot, kind: kind, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
  try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('pointermove', function (e) { var t = touches[e.pointerId]; if (t && t.kind !== 'power') { t.x = e.clientX; t.y = e.clientY; } });
function endTouch(e) { var t = touches[e.pointerId]; if (!t) return; if (t.kind === 'power') touchState[t.slot].power = false; delete touches[e.pointerId]; }
canvas.addEventListener('pointerup', endTouch); canvas.addEventListener('pointercancel', endTouch);

/* gamepads (Bluetooth or USB controllers) through the Gamepad API */
var pads = [], padPrevStart = {}, padInfo = [];
function pollPads() {
  var raw = [];
  try { raw = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { raw = []; }
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var g = raw[i]; if (!g || !g.connected) continue;
    var b = function (k) { var q = g.buttons[k]; return !!q && (q.pressed || q.value > 0.4); };
    var dz = function (v) { v = v || 0; return Math.abs(v) < 0.16 ? 0 : v; };
    var mx = dz(g.axes[0]), my = dz(g.axes[1]), ax = dz(g.axes[2]), ay = dz(g.axes[3]);
    if (b(14)) mx = -1; if (b(15)) mx = 1; if (b(12)) my = -1; if (b(13)) my = 1;
    var rt = g.buttons[7] ? g.buttons[7].value > 0.3 : false;
    out.push({ index: g.index, id: g.id, mx: mx, my: my, ax: ax, ay: ay, shoot: b(0) || b(5) || b(7) || rt, power: b(1) || b(2) || b(4) || b(6), start: b(9) });
  }
  pads = out;
}
window.addEventListener('gamepadconnected', function (e) { if (e.gamepad) padInfo.push(e.gamepad.id); refreshSlots(); });
window.addEventListener('gamepaddisconnected', function () { refreshSlots(); });
function padFor(slot) { return pads[slot] || null; }

/* phones as controllers */
var host = null, phones = [], hostState = 'off';
function phoneFor(slot) {
  if (!host || !host.getInput) return null;
  try { var p = host.getInput(slot); return p && p.connected !== false ? p : null; } catch (e) { return null; }
}

function readInput(slot, f, v) {
  var o = { mx: 0, my: 0, ax: 0, ay: 0, shoot: false, power: false };
  var km = KEYMAPS[slot];
  if (keys[km.left]) o.mx -= 1; if (keys[km.right]) o.mx += 1; if (keys[km.up]) o.my -= 1; if (keys[km.down]) o.my += 1;
  km.shoot.forEach(function (k) { if (keys[k]) o.shoot = true; });
  km.power.forEach(function (k) { if (keys[k]) o.power = true; });
  if (slot === 0 && mouse.used && v && G.mode !== 'drop') {
    // mouse aim for P1: direction from P1's fighter on screen to the cursor
    var sx = v.x + (f.x - v.cx) * v.z + v.w / 2, sy = v.y + (f.y - v.cy) * v.z + v.h / 2;
    if (mouse.down) { o.ax = mouse.x - sx; o.ay = mouse.y - sy; var m = Math.hypot(o.ax, o.ay) || 1; o.ax /= m; o.ay /= m; o.shoot = true; }
  }
  var p = padFor(slot);
  if (p) {
    if (Math.hypot(p.mx, p.my) > Math.hypot(o.mx, o.my)) { o.mx = p.mx; o.my = p.my; }
    if (Math.hypot(p.ax, p.ay) > 0.2) { o.ax = p.ax; o.ay = p.ay; o.shoot = true; }
    o.shoot = o.shoot || p.shoot; o.power = o.power || p.power;
  }
  var ph = phoneFor(slot);
  if (ph) {
    if (Math.hypot(ph.mx, ph.my) > Math.hypot(o.mx, o.my)) { o.mx = ph.mx; o.my = ph.my; }
    if (Math.hypot(ph.ax, ph.ay) > 0.2) { o.ax = ph.ax; o.ay = ph.ay; o.shoot = true; }
    o.shoot = o.shoot || !!ph.shoot; o.power = o.power || !!ph.power;
  }
  if (touchOn()) {
    var mm = null, aa = null;
    for (var id in touches) { var t = touches[id]; if (t.slot !== slot) continue; if (t.kind === 'move') mm = t; if (t.kind === 'aim') aa = t; }
    var R = 50;
    if (mm) { var dx = (mm.x - mm.ox) / R, dy = (mm.y - mm.oy) / R, m2 = Math.hypot(dx, dy); if (m2 > 1) { dx /= m2; dy /= m2; } if (m2 > 0.12) { o.mx = dx; o.my = dy; } }
    if (aa) { var dx2 = (aa.x - aa.ox) / R, dy2 = (aa.y - aa.oy) / R, m3 = Math.hypot(dx2, dy2); if (m3 > 1) { dx2 /= m3; dy2 /= m3; } if (m3 > 0.18) { o.ax = dx2; o.ay = dy2; o.shoot = true; } }
    if (touchState[slot].power) o.power = true;
  }
  var m4 = Math.hypot(o.mx, o.my); if (m4 > 1) { o.mx /= m4; o.my /= m4; }
  return o;
}

/* ---------- sound ---------- */
var AC = null;
function snd(kind) {
  if (!cfg.sound) return;
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    var t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
    var f = { shoot: 620, splat: 180, drop: 330, pick: 880, win: 990, hurt: 140, power: 520 }[kind] || 440;
    o.type = kind === 'splat' || kind === 'hurt' ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(60, f * (kind === 'shoot' ? 1.8 : 0.5)), t + 0.12);
    g.gain.setValueAtTime(kind === 'shoot' ? 0.035 : 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + 0.2);
  } catch (e) {}
}

/* ---------- simulation ---------- */
function coverAt(x, y, r) {
  var c = G.world.covers;
  for (var i = 0; i < c.length; i++) { var o = c[i]; if (o.solid && o.hp > 0 && dist(x, y, o.x, o.y) < o.r + r) return o; }
  for (var j = 0; j < G.walls.length; j++) { var w = G.walls[j]; if (Math.abs(x - w.x) < w.hw + r && Math.abs(y - w.y) < w.hh + r) return w; }
  return null;
}
function moveFighter(f, dx, dy) {
  var nx = f.x + dx, ny = f.y + dy;
  if (!coverAt(nx, f.y, 20)) f.x = nx;
  if (!coverAt(f.x, ny, 20)) f.y = ny;
  var d = dist(f.x, f.y, ISLAND.x, ISLAND.y), lim = ISLAND.r - 24;
  if (d > lim) { f.x = ISLAND.x + (f.x - ISLAND.x) / d * lim; f.y = ISLAND.y + (f.y - ISLAND.y) / d * lim; }
}
function pop(x, y, text, col, big) { G.pops.push({ x: x, y: y, text: text, col: col || '#fff', t: 0, big: !!big }); }
function burst(x, y, n, cols, sp, r) {
  for (var i = 0; i < n; i++) { var a = Math.random() * TAU, v = rnd(0.3, 1) * (sp || 220); G.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rnd(0.35, 0.8), c: pick(cols), r: (r || 6) * rnd(0.6, 1.3) }); }
  if (G.parts.length > 1400) G.parts.splice(0, G.parts.length - 1400);
}
var PROJ_COLS = { grape: ['#8e44ec', '#b57bff', '#5b21b6'], banana: ['#ffe14a', '#fff3a0'], tomato: ['#ff3b3b', '#ff7a6b', '#c1121f'], carrot: ['#ff8c1a', '#ffb35c'], kernel: ['#ffd93b', '#fff1a6'], floret: ['#3fbf4a', '#7be07a'], gummy: ['#ff4f8b', '#4fd1ff', '#ffe14a', '#7dff6b'], lolli: ['#ff4fa3', '#ffffff'], melon: ['#2fae4e', '#ff4f6d'], jaw: ['#ff5fa2', '#5fc8ff', '#fff06a'] };

function fire(f) {
  var W = WEAPONS[f.weapon];
  if (f.cool > 0) return;
  if (f.ammo <= 0) { f.weapon = 'grapes'; f.ammo = Infinity; }
  f.cool = W.rate * (f.sugar > 0 ? 0.55 : 1);
  if (f.ammo !== Infinity) f.ammo--;
  for (var i = 0; i < W.n; i++) {
    var a = f.ang + rnd(-W.spread, W.spread) + (W.n > 1 ? (i / (W.n - 1) - 0.5) * W.spread : 0);
    G.bullets.push({ x: f.x + Math.cos(f.ang) * 30, y: f.y + Math.sin(f.ang) * 30, vx: Math.cos(a) * W.speed, vy: Math.sin(a) * W.speed, life: W.life, owner: f, w: W, proj: W.proj, rot: a, spin: rnd(-12, 12), r: W.r, bounce: W.bounce || 0 });
  }
  f.muzzle = 0.08;
  if (f.human) snd('shoot');
}
function usePower(f) {
  if (!f.power || f.powerT > 0) return;
  var p = f.power; f.power = null; f.powerT = 0.4;
  if (p === 'peel') { G.peels.push({ x: f.x - Math.cos(f.ang) * 40, y: f.y - Math.sin(f.ang) * 40, t: 0 }); pop(f.x, f.y - 40, 'Peel out!', '#ffe14a'); }
  if (p === 'chili') { f.speed = 2.2; f.kx += Math.cos(f.ang) * 900; f.ky += Math.sin(f.ang) * 900; pop(f.x, f.y - 40, 'Chili dash!', '#ff5a2a'); }
  if (p === 'bubble') { f.bubble = 6; f.shield = Math.min(100, f.shield + 50); pop(f.x, f.y - 40, 'Bubble shield!', '#ff9fe0'); }
  if (p === 'sugar') { f.sugar = 6; f.speed = Math.max(f.speed, 1.2); pop(f.x, f.y - 40, 'Sugar rush!', '#9ef0ff'); }
  if (p === 'wall') { var horiz = Math.abs(Math.cos(f.ang)) < 0.5; var wx = f.x + Math.cos(f.ang) * 70, wy = f.y + Math.sin(f.ang) * 70; G.walls.push({ x: wx, y: wy, hw: horiz ? 80 : 16, hh: horiz ? 16 : 80, t: 0, hp: 120 }); pop(f.x, f.y - 40, 'Gummy wall!', '#7dff6b'); }
  burst(f.x, f.y, 14, ['#fff', '#ffe14a', '#ff9fe0'], 200, 6);
  if (f.human) snd('power');
}
function hurt(f, dmg, src, label) {
  if (!f.alive) return;
  if (f.bubble > 0) dmg *= 0.35;
  if (f.shield > 0) { var s = Math.min(f.shield, dmg); f.shield -= s; dmg -= s; }
  f.hp -= dmg; f.hurt = 0.25;
  if (f.hp <= 0) eliminate(f, src);
}
function eliminate(f, src) {
  f.alive = false; f.hp = 0; G.alive--;
  f.place = G.alive + 1;
  burst(f.x, f.y, 40, ['#ff4f6d', '#ffe14a', '#7dff6b', '#5fc8ff', '#fff'], 360, 9);
  G.rings.push({ x: f.x, y: f.y, t: 0, c: '#fff' });
  if (src && src !== f) { src.kills++; feed(src.name + ' squished ' + f.name + '!'); }
  else feed(f.name + ' got soured by the cloud!');
  if (f.human) snd('splat');
  // drop loot
  if (f.weapon !== 'grapes') G.world.loot.push({ x: f.x + 20, y: f.y, item: { type: 'weapon', w: f.weapon }, bob: 0, chest: false });
  checkEnd();
}
function checkEnd() {
  if (G.mode === 'over') return;
  var aliveHumans = G.fighters.filter(function (f) { return f.human && f.alive; }).length;
  if (G.alive <= 1 || aliveHumans === 0) {
    G.mode = 'over'; G.overT = 0;
    G.winner = G.fighters.filter(function (f) { return f.alive; })[0] || null;
    snd('win');
  }
}
function pickup(f) {
  var L = G.world.loot;
  for (var i = L.length - 1; i >= 0; i--) {
    var l = L[i]; if (dist(f.x, f.y, l.x, l.y) > 42) continue;
    var it = l.item;
    if (it.type === 'weapon') { if (f.human && f.weapon === it.w && f.ammo > WEAPONS[it.w].ammo * 0.5) continue; f.weapon = it.w; f.ammo = WEAPONS[it.w].ammo; pop(f.x, f.y - 44, WEAPONS[it.w].name + '!', '#fff06a'); }
    if (it.type === 'juice') { if (f.hp >= 100) continue; f.hp = Math.min(100, f.hp + 35); pop(f.x, f.y - 44, '+Juice', '#ff7a6b'); }
    if (it.type === 'gum') { if (f.shield >= 100) continue; f.shield = Math.min(100, f.shield + 40); pop(f.x, f.y - 44, '+Bubblegum', '#9fd8ff'); }
    if (it.type === 'power') { f.power = it.p; pop(f.x, f.y - 44, POWERS[it.p].name, '#d9a6ff'); }
    L.splice(i, 1);
    if (f.human) snd('pick');
  }
}
function nearestLoot(f) {
  var best = null, bd = 700;
  G.world.loot.forEach(function (l) { var d = dist(f.x, f.y, l.x, l.y); if (f.weapon !== 'grapes' && l.item.type === 'weapon' && f.ammo > 3) d += 300; if (d < bd) { bd = d; best = l; } });
  return best;
}
function botThink(f, dt) {
  f.think -= dt;
  var s = G.storm;
  var outStorm = dist(f.x, f.y, s.x, s.y) > s.r - 60;
  if (f.think <= 0) {
    f.think = rnd(0.25, 0.5);
    var best = null, bd = 620;
    G.fighters.forEach(function (o) { if (o === f || !o.alive || !o.landed) return; var d = dist(f.x, f.y, o.x, o.y); if (!o.human) d *= 1.15; if (d < bd && !blockedLine(f, o)) { bd = d; best = o; } });
    f.target = best;
    if (Math.random() < 0.3) f.strafe *= -1;
    if (f.power && Math.random() < 0.25) f.useP = true;
  }
  var tx, ty, shoot = false;
  if (outStorm) { tx = s.nx; ty = s.ny; if (f.target && dist(f.target.x, f.target.y, s.x, s.y) < s.r) { f.ang = Math.atan2(f.target.y - f.y, f.target.x - f.x); shoot = bd2(f, f.target) < 500; } }
  else if (f.target && f.target.alive) {
    var o = f.target, d = dist(f.x, f.y, o.x, o.y);
    f.ang = Math.atan2(o.y - f.y, o.x - f.x) + rnd(-0.06, 0.06);
    shoot = true;
    var want = f.weapon === 'corn' || f.weapon === 'broccoli' ? 170 : 330;
    var dir = d > want + 60 ? 1 : d < want - 60 ? -1 : 0;
    tx = f.x + Math.cos(f.ang) * dir * 200 + Math.cos(f.ang + Math.PI / 2) * f.strafe * 160;
    ty = f.y + Math.sin(f.ang) * dir * 200 + Math.sin(f.ang + Math.PI / 2) * f.strafe * 160;
  } else {
    var l = nearestLoot(f);
    if (l) { tx = l.x; ty = l.y; } else { tx = s.nx + Math.sin(G.t + f.idx) * 200; ty = s.ny + Math.cos(G.t * 0.8 + f.idx) * 200; }
    f.ang = Math.atan2(ty - f.y, tx - f.x);
  }
  var mx = tx - f.x, my = ty - f.y, m = Math.hypot(mx, my);
  var mv = m > 12 ? 1 : 0;
  return { mx: m ? mx / m * mv : 0, my: m ? my / m * mv : 0, shoot: shoot, power: !!f.useP && (f.useP = false) };
}
function bd2(a, b) { return dist(a.x, a.y, b.x, b.y); }
function blockedLine(a, b) {
  var d = dist(a.x, a.y, b.x, b.y), steps = Math.ceil(d / 30);
  for (var i = 1; i < steps; i++) { var t = i / steps; if (coverAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0)) return true; }
  return false;
}

function update(dt) {
  if (!G) return;
  G.t += dt;
  pollPads();
  // gamepad Start begins / returns
  pads.forEach(function (p) { var was = padPrevStart[p.index]; padPrevStart[p.index] = p.start; if (p.start && !was) { if (!lobbyEl.hidden) startMatch(cfg.humans); else if (G.mode === 'over' && G.overT > 1.2) backToLobby(); } });
  phones.forEach(function () {});
  for (var ps = 0; ps < 6; ps++) { var ph = phoneFor(ps); if (ph && ph.start && !ph._wasStart) { if (!lobbyEl.hidden) startMatch(cfg.humans); else if (G.mode === 'over' && G.overT > 1.2) backToLobby(); } if (ph) ph._wasStart = ph.start; }

  if (G.mode === 'drop') {
    G.dropT += dt;
    G.fighters.forEach(function (f) {
      var inp;
      if (f.human) inp = readInput(f.slot, f, views[f.slot]);
      else { var dx = f.dropTX - f.x, dy = f.dropTY - f.y, m = Math.hypot(dx, dy) || 1; inp = { mx: dx / m, my: dy / m }; }
      var sp = 520;
      f.x += inp.mx * sp * dt; f.y += inp.my * sp * dt;
      var dd = dist(f.x, f.y, ISLAND.x, ISLAND.y); if (dd > ISLAND.r - 24) { f.x = ISLAND.x + (f.x - ISLAND.x) / dd * (ISLAND.r - 24); f.y = ISLAND.y + (f.y - ISLAND.y) / dd * (ISLAND.r - 24); }
      if (inp.mx || inp.my) f.ang = Math.atan2(inp.my, inp.mx);
      var dive = f.human && inp.shoot ? 1.9 : 1;
      f.alt -= dt / 7 * dive;
      if (f.alt <= 0) { f.alt = 0; f.landed = true; burst(f.x, f.y, 10, ['#fff', '#d8f7b0'], 160, 6); }
    });
    if (G.fighters.every(function (f) { return f.landed; }) || G.dropT > 11) { G.fighters.forEach(function (f) { f.landed = true; f.alt = 0; }); G.mode = 'play'; feed('Loot snacks and survive!'); }
    updateFx(dt);
    return;
  }
  if (G.mode === 'over') { G.overT += dt; updateFx(dt); return; }

  // storm
  var s = G.storm;
  if (!s.shrinking) { s.wait -= dt; if (s.wait <= 0) stormNext(); }
  else {
    s.st += dt; var k = clamp(s.st / s.dur, 0, 1);
    s.x = s.ox + (s.nx - s.ox) * k; s.y = s.oy + (s.ny - s.oy) * k; s.r = s.or + (s.nr - s.or) * k;
    if (k >= 1) { s.shrinking = false; s.wait = 9; }
  }
  var stormDps = 3 + s.phase * 2.5;

  G.fighters.forEach(function (f) {
    if (!f.alive) return;
    var inp = f.human ? readInput(f.slot, f, views[f.slot]) : botThink(f, dt);
    f.cool -= dt; f.powerT -= dt; f.hurt -= dt; f.muzzle -= dt;
    f.speed = Math.max(0, f.speed - dt); f.bubble -= dt; f.sugar = Math.max(0, (f.sugar || 0) - dt);
    if (inp.ax || inp.ay) f.ang = Math.atan2(inp.ay, inp.ax);
    else if (f.human && (inp.mx || inp.my)) f.ang = Math.atan2(inp.my, inp.mx);
    if (f.slip > 0) { f.slip -= dt; f.ang += dt * 14; }
    else {
      var spd = 250 * (1 + f.speed * 0.45);
      moveFighter(f, inp.mx * spd * dt, inp.my * spd * dt);
      if (inp.mx || inp.my) f.walk += dt * 12;
    }
    moveFighter(f, f.kx * dt, f.ky * dt); f.kx *= Math.exp(-dt * 6); f.ky *= Math.exp(-dt * 6);
    if (inp.shoot && f.slip <= 0) fire(f);
    if (inp.power) usePower(f);
    pickup(f);
    for (var i = 0; i < G.peels.length; i++) { var p = G.peels[i]; if (p.owner !== f && dist(f.x, f.y, p.x, p.y) < 34 && f.slip <= 0) { f.slip = 1.1; p.dead = true; pop(f.x, f.y - 40, 'Whoops!', '#ffe14a'); f.kx = rnd(-200, 200); f.ky = rnd(-200, 200); } }
    if (dist(f.x, f.y, s.x, s.y) > s.r) hurt(f, stormDps * dt, null);
  });
  G.peels = G.peels.filter(function (p) { p.t += dt; return !p.dead && p.t < 25; });
  G.walls.forEach(function (w) { w.t += dt; }); G.walls = G.walls.filter(function (w) { return w.t < 18 && w.hp > 0; });

  // bullets
  for (var b = G.bullets.length - 1; b >= 0; b--) {
    var bl = G.bullets[b];
    bl.x += bl.vx * dt; bl.y += bl.vy * dt; bl.life -= dt; bl.rot += bl.spin * dt;
    var hitC = coverAt(bl.x, bl.y, bl.r * 0.5);
    if (hitC) {
      if (bl.bounce > 0) {
        bl.bounce--;
        if (hitC.hw) { if (Math.abs(bl.x - hitC.x) > hitC.hw) bl.vx *= -1; else bl.vy *= -1; }
        else { var nx = bl.x - hitC.x, ny = bl.y - hitC.y, nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl; var dot = bl.vx * nx + bl.vy * ny; bl.vx -= 2 * dot * nx; bl.vy -= 2 * dot * ny; bl.x += nx * 6; bl.y += ny * 6; }
      } else {
        if (hitC.hp !== Infinity) hitC.hp -= bl.w.dmg;
        burst(bl.x, bl.y, 6, PROJ_COLS[bl.proj], 160, 5); G.bullets.splice(b, 1); continue;
      }
    }
    var gone = false;
    for (var q = 0; q < G.fighters.length; q++) {
      var f2 = G.fighters[q];
      if (!f2.alive || f2 === bl.owner || (bl.hit && bl.hit.indexOf(f2) >= 0)) continue;
      if (dist(bl.x, bl.y, f2.x, f2.y) < 24 + bl.r * 0.6) {
        var dmg = bl.w.dmg;
        hurt(f2, dmg, bl.owner);
        f2.kx += bl.vx * 0.12; f2.ky += bl.vy * 0.12;
        burst(bl.x, bl.y, 12, PROJ_COLS[bl.proj], 240, 7);
        if (bl.owner.human || f2.human) snd('splat');
        if (bl.w.splash) {
          G.rings.push({ x: bl.x, y: bl.y, t: 0, c: PROJ_COLS[bl.proj][0], r: bl.w.splash });
          G.fighters.forEach(function (f3) { if (f3 !== f2 && f3 !== bl.owner && f3.alive && dist(bl.x, bl.y, f3.x, f3.y) < bl.w.splash) hurt(f3, dmg * 0.5, bl.owner); });
        }
        if (bl.proj === 'banana' && Math.random() < 0.25) { f2.slip = 0.6; }
        if (bl.bounce > 0 && bl.proj === 'jaw') { bl.hit = (bl.hit || []).concat([f2]); continue; }
        gone = true; break;
      }
    }
    if (gone || bl.life <= 0) { if (!gone) burst(bl.x, bl.y, 4, PROJ_COLS[bl.proj], 90, 4); G.bullets.splice(b, 1); }
  }
  // remove broken crates
  G.world.covers = G.world.covers.filter(function (c) { if (c.hp <= 0) { burst(c.x, c.y, 16, ['#c68a4a', '#f0c58a', '#ff5a5a'], 220, 7); G.world.loot.push({ x: c.x, y: c.y, item: Math.random() < 0.5 ? { type: 'juice' } : { type: 'weapon', w: pick(['banana', 'gummy', 'corn']) }, bob: 0 }); return false; } return true; });
  updateFx(dt);
}
function updateFx(dt) {
  G.parts.forEach(function (p) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; });
  G.parts = G.parts.filter(function (p) { return p.t < p.life; });
  G.pops.forEach(function (p) { p.t += dt; p.y -= dt * 40; }); G.pops = G.pops.filter(function (p) { return p.t < 1.1; });
  G.rings.forEach(function (r) { r.t += dt; }); G.rings = G.rings.filter(function (r) { return r.t < 0.5; });
  G.feed.forEach(function (f) { f.t += dt; }); G.feed = G.feed.filter(function (f) { return f.t < 4.5; });
}

/* ---------- drawing ---------- */
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function drawGround(v) {
  // ocean
  var og = ctx.createLinearGradient(0, v.y, 0, v.y + v.h);
  og.addColorStop(0, '#2aa7e8'); og.addColorStop(1, '#1565c0');
  ctx.fillStyle = og; ctx.fillRect(v.x, v.y, v.w, v.h);
  ctx.save();
  ctx.translate(v.x + v.w / 2, v.y + v.h / 2); ctx.scale(v.z, v.z); ctx.translate(-v.cx, -v.cy);
  // waves
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 3 / v.z * 1.2;
  var step = 90, x0 = Math.floor((v.cx - v.w / v.z / 2) / step) * step, y0 = Math.floor((v.cy - v.h / v.z / 2) / step) * step;
  ctx.beginPath();
  for (var yy = y0; yy < v.cy + v.h / v.z / 2 + step; yy += step) for (var xx = x0; xx < v.cx + v.w / v.z / 2 + step; xx += step) { var ph = Math.sin(G.t * 1.5 + xx * 0.01 + yy * 0.013) * 8; ctx.moveTo(xx, yy + ph); ctx.quadraticCurveTo(xx + 15, yy - 8 + ph, xx + 30, yy + ph); }
  ctx.stroke();
  // island with beach
  circle(ISLAND.x, ISLAND.y + 18, ISLAND.r + 70); ctx.fillStyle = 'rgba(0,40,90,.25)'; ctx.fill();
  circle(ISLAND.x, ISLAND.y, ISLAND.r + 64); ctx.fillStyle = '#ffe7a8'; ctx.fill();
  circle(ISLAND.x, ISLAND.y, ISLAND.r + 30); ctx.fillStyle = '#f6d98a'; ctx.fill();
  var gg = ctx.createRadialGradient(ISLAND.x - 300, ISLAND.y - 300, 100, ISLAND.x, ISLAND.y, ISLAND.r);
  gg.addColorStop(0, '#9be36b'); gg.addColorStop(0.6, '#6fcf5a'); gg.addColorStop(1, '#4fb84e');
  circle(ISLAND.x, ISLAND.y, ISLAND.r); ctx.fillStyle = gg; ctx.fill();
  // candy path ring
  ctx.setLineDash([26, 22]); ctx.lineWidth = 18; ctx.strokeStyle = 'rgba(255,214,236,.55)';
  circle(ISLAND.x, ISLAND.y, ISLAND.r * 0.55); ctx.stroke(); ctx.setLineDash([]);
  // decorations
  var hw = v.w / v.z / 2 + 40, hh = v.h / v.z / 2 + 40;
  G.world.deco.forEach(function (d) {
    if (Math.abs(d.x - v.cx) > hw || Math.abs(d.y - v.cy) > hh) return;
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot);
    if (d.k < 0.45) { ctx.fillStyle = d.c; for (var p = 0; p < 5; p++) { ctx.rotate(TAU / 5); circle(d.s * 0.6, 0, d.s * 0.5); ctx.fill(); } ctx.fillStyle = '#ffb703'; circle(0, 0, d.s * 0.35); ctx.fill(); }
    else if (d.k < 0.8) { ctx.fillStyle = 'rgba(40,130,50,.45)'; ctx.beginPath(); ctx.ellipse(0, 0, d.s * 1.4, d.s * 0.5, 0, 0, TAU); ctx.fill(); }
    else { ctx.fillStyle = d.c; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-d.s, -d.s * 0.35, d.s * 2, d.s * 0.7, d.s * 0.35) : ctx.rect(-d.s, -d.s * 0.35, d.s * 2, d.s * 0.7); ctx.fill(); }
    ctx.restore();
  });
  ctx.restore();
}
function drawCover(c) {
  ctx.save(); ctx.translate(c.x, c.y);
  ctx.fillStyle = 'rgba(0,40,20,.22)'; ctx.beginPath(); ctx.ellipse(6, c.r * 0.55, c.r * 1.05, c.r * 0.55, 0, 0, TAU); ctx.fill();
  if (c.k === 'pond') {
    var pg = ctx.createRadialGradient(-c.r * 0.3, -c.r * 0.3, 4, 0, 0, c.r);
    pg.addColorStop(0, '#ffd1f0'); pg.addColorStop(1, '#e0559f');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(0, 0, c.r, c.r * 0.75, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(0, 0, c.r * 0.6, c.r * 0.42, 0, 0.3, 2.4); ctx.stroke();
  } else if (c.k === 'tree') {
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-7, -4, 14, c.r * 0.8);
    var cols = { apple: '#e63946', orange: '#ff9f1c', cherry: '#d90429', pear: '#b5d94a' }[c.fruit];
    var lg = ctx.createRadialGradient(-c.r * 0.35, -c.r * 0.45, 4, 0, -c.r * 0.2, c.r * 1.1);
    lg.addColorStop(0, '#8ee36b'); lg.addColorStop(1, '#2e8b3a');
    ctx.fillStyle = lg; circle(0, -c.r * 0.25, c.r); ctx.fill();
    ctx.fillStyle = cols;
    [[-0.45, -0.1], [0.35, -0.45], [0.15, 0.2], [-0.2, -0.6], [0.55, 0.05]].forEach(function (p) { circle(p[0] * c.r, -c.r * 0.25 + p[1] * c.r, c.r * 0.17); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.55)'; circle(p[0] * c.r - c.r * 0.05, -c.r * 0.3 + p[1] * c.r, c.r * 0.05); ctx.fill(); ctx.fillStyle = cols; });
  } else if (c.k === 'pumpkin') {
    ctx.fillStyle = '#f27a1a';
    [-0.5, 0.5, 0].forEach(function (o, i) { ctx.beginPath(); ctx.ellipse(o * c.r * 0.7, i === 2 ? 0 : 2, c.r * 0.55, c.r * 0.8, 0, 0, TAU); ctx.fill(); });
    ctx.strokeStyle = 'rgba(160,60,0,.45)'; ctx.lineWidth = 3; [-0.5, 0, 0.5].forEach(function (o) { ctx.beginPath(); ctx.ellipse(o * c.r * 0.7, 0, c.r * 0.25, c.r * 0.78, 0, 0, TAU); ctx.stroke(); });
    ctx.fillStyle = '#4c8b2b'; ctx.fillRect(-4, -c.r * 0.95, 8, 12);
  } else if (c.k === 'cane') {
    ctx.save(); ctx.rotate(c.rot * 0.2);
    ctx.lineWidth = c.r * 0.55; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, c.r * 0.6); ctx.lineTo(0, -c.r * 0.9); ctx.arc(c.r * 0.45, -c.r * 0.9, c.r * 0.45, Math.PI, TAU); ctx.stroke();
    ctx.strokeStyle = '#e63946'; ctx.setLineDash([8, 12]); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  } else if (c.k === 'crate') {
    ctx.fillStyle = '#c68a4a'; ctx.fillRect(-c.r, -c.r, c.r * 2, c.r * 2);
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 5; ctx.strokeRect(-c.r, -c.r, c.r * 2, c.r * 2);
    ctx.beginPath(); ctx.moveTo(-c.r, -c.r); ctx.lineTo(c.r, c.r); ctx.moveTo(c.r, -c.r); ctx.lineTo(-c.r, c.r); ctx.stroke();
    ctx.fillStyle = '#ff5a5a'; circle(0, 0, c.r * 0.32); ctx.fill(); ctx.fillStyle = '#4caf50'; ctx.fillRect(-3, -c.r * 0.5, 6, 8);
  } else if (c.k === 'cupcake') {
    ctx.fillStyle = '#d99a5b'; ctx.beginPath(); ctx.moveTo(-c.r * 0.7, 0); ctx.lineTo(c.r * 0.7, 0); ctx.lineTo(c.r * 0.5, c.r * 0.7); ctx.lineTo(-c.r * 0.5, c.r * 0.7); ctx.closePath(); ctx.fill();
    var fg = ctx.createRadialGradient(-c.r * 0.3, -c.r * 0.5, 4, 0, -c.r * 0.3, c.r);
    fg.addColorStop(0, '#fff0f7'); fg.addColorStop(1, '#ff8fc7');
    ctx.fillStyle = fg; circle(0, -c.r * 0.3, c.r * 0.85); ctx.fill();
    ctx.fillStyle = '#e63946'; circle(0, -c.r * 1.05, c.r * 0.22); ctx.fill();
  } else {
    var rg = ctx.createRadialGradient(-c.r * 0.3, -c.r * 0.3, 2, 0, 0, c.r);
    rg.addColorStop(0, '#f1e3ff'); rg.addColorStop(1, '#9b7fc7');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(-c.r, c.r * 0.4); ctx.lineTo(-c.r * 0.6, -c.r * 0.7); ctx.lineTo(c.r * 0.3, -c.r); ctx.lineTo(c.r, -c.r * 0.1); ctx.lineTo(c.r * 0.7, c.r * 0.6); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawLoot(l) {
  var b = Math.sin(G.t * 3 + l.bob) * 4;
  ctx.save(); ctx.translate(l.x, l.y);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0, 12, 22, 8, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; circle(0, 0, 28 + b * 0.4); ctx.stroke();
  ctx.translate(0, b - 4);
  var it = l.item;
  if (it.type === 'weapon') { if (l.chest) { ctx.fillStyle = '#ffcf33'; ctx.fillRect(-18, -12, 36, 26); ctx.fillStyle = '#e07a00'; ctx.fillRect(-18, -4, 36, 5); ctx.fillStyle = '#fff'; ctx.fillRect(-4, -6, 8, 9); } drawProj(WEAPONS[it.w].proj, 0, l.chest ? -18 : 0, 0.2, 1.25); }
  else if (it.type === 'juice') { ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-11, -16, 22, 30, 5) : ctx.rect(-11, -16, 22, 30); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-11, -8, 22, 8); ctx.fillStyle = '#7bdff2'; ctx.fillRect(3, -26, 4, 12); }
  else if (it.type === 'gum') { ctx.fillStyle = '#7fd3ff'; circle(0, 0, 15); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.8)'; circle(-5, -5, 5); ctx.fill(); }
  else { ctx.fillStyle = '#b56bff'; ctx.beginPath(); for (var i = 0; i < 10; i++) { var a = i / 10 * TAU, r = i % 2 ? 8 : 18; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', 0, 6); }
  ctx.restore();
}
function drawProj(kind, x, y, rot, sc) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc || 1, sc || 1);
  var g;
  if (kind === 'grape' || kind === 'blueberry') { g = ctx.createRadialGradient(-3, -3, 1, 0, 0, 8); g.addColorStop(0, '#d7b3ff'); g.addColorStop(1, '#6a2cc7'); ctx.fillStyle = g; circle(0, 0, 7); ctx.fill(); }
  else if (kind === 'banana') { ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, -4, 11, 0.3, Math.PI - 0.3); ctx.stroke(); ctx.strokeStyle = '#fff6b0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -4, 11, 0.8, 2); ctx.stroke(); }
  else if (kind === 'tomato') { g = ctx.createRadialGradient(-4, -5, 2, 0, 0, 14); g.addColorStop(0, '#ff9a8a'); g.addColorStop(1, '#d61f2b'); ctx.fillStyle = g; circle(0, 0, 13); ctx.fill(); ctx.fillStyle = '#3a9d3a'; for (var i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.ellipse(0, -6, 2.5, 6, 0, 0, TAU); ctx.fill(); } }
  else if (kind === 'carrot') { ctx.fillStyle = '#ff8c1a'; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, -6); ctx.lineTo(-12, 6); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#4caf50'; ctx.fillRect(-20, -3, 9, 6); }
  else if (kind === 'kernel') { ctx.fillStyle = '#ffd93b'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 5, 0, 0, TAU); ctx.fill(); }
  else if (kind === 'floret') { ctx.fillStyle = '#3fbf4a'; [[-4, 0], [4, -2], [0, 4], [1, -5]].forEach(function (p) { circle(p[0], p[1], 5.5); ctx.fill(); }); ctx.fillStyle = '#9be36b'; circle(-1, -1, 3); ctx.fill(); }
  else if (kind === 'gummy') { ctx.fillStyle = '#ff4f8b'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-6, -8, 12, 16, 5) : ctx.rect(-6, -8, 12, 16); ctx.fill(); circle(-4, -9, 3); ctx.fill(); circle(4, -9, 3); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(-3, -5, 2, 8); }
  else if (kind === 'lolli') { ctx.fillStyle = '#fff'; ctx.fillRect(-2, 0, 4, 18); for (var k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#fff' : '#ff4fa3'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 12, k * TAU / 4, (k + 1) * TAU / 4); ctx.fill(); } }
  else if (kind === 'melon') { ctx.fillStyle = '#2fae4e'; ctx.beginPath(); ctx.arc(0, 0, 18, Math.PI, TAU); ctx.fill(); ctx.fillStyle = '#ff4f6d'; ctx.beginPath(); ctx.arc(0, 0, 14, Math.PI, TAU); ctx.fill(); }
  else if (kind === 'jaw') { for (var j = 0; j < 5; j++) { ctx.fillStyle = ['#ff5fa2', '#fff', '#5fc8ff', '#fff', '#ffe14a'][j]; circle(0, 0, 16 - j * 3); ctx.fill(); } }
  ctx.restore();
}
function drawHat(h, r) {
  ctx.save(); ctx.translate(0, -r * 0.55);
  if (h === 'strawberry') { ctx.fillStyle = '#f0324b'; ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 0.2); ctx.quadraticCurveTo(0, r * 0.9, r * 0.55, -r * 0.2); ctx.quadraticCurveTo(0, -r * 0.6, -r * 0.55, -r * 0.2); ctx.fill(); ctx.fillStyle = '#3fae49'; ctx.fillRect(-r * 0.5, -r * 0.45, r, r * 0.18); }
  else if (h === 'lemon') { ctx.fillStyle = '#ffe14a'; ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 0.62, r * 0.45, 0, 0, TAU); ctx.fill(); }
  else if (h === 'grape') { ctx.fillStyle = '#8e44ec'; [[-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.25]].forEach(function (p) { circle(p[0] * r, p[1] * r - r * 0.1, r * 0.26); ctx.fill(); }); }
  else if (h === 'broccoli') { ctx.fillStyle = '#2f9e44'; [[-0.35, 0], [0.35, 0], [0, -0.3]].forEach(function (p) { circle(p[0] * r, p[1] * r - r * 0.1, r * 0.36); ctx.fill(); }); }
  else if (h === 'carrot') { ctx.fillStyle = '#ff8c1a'; ctx.beginPath(); ctx.moveTo(0, -r * 1.1); ctx.lineTo(-r * 0.35, r * 0.1); ctx.lineTo(r * 0.35, r * 0.1); ctx.fill(); ctx.fillStyle = '#4caf50'; ctx.fillRect(-r * 0.25, -r * 1.3, r * 0.5, r * 0.25); }
  else if (h === 'donut') { ctx.fillStyle = '#f4a261'; ctx.beginPath(); ctx.ellipse(0, -r * 0.1, r * 0.7, r * 0.35, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff8fc7'; ctx.beginPath(); ctx.ellipse(0, -r * 0.18, r * 0.66, r * 0.28, 0, 0, TAU); ctx.fill(); }
  else if (h === 'mushroom') { ctx.fillStyle = '#f8f9fa'; ctx.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.4); ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.arc(0, -r * 0.15, r * 0.6, Math.PI, TAU); ctx.fill(); }
  else { ctx.fillStyle = '#3a5bd9'; [[-0.3, 0], [0.25, -0.05], [0, -0.3]].forEach(function (p) { circle(p[0] * r, p[1] * r, r * 0.28); ctx.fill(); }); }
  ctx.restore();
}
function drawFighter(f) {
  var r = 24, a = f.alt;
  ctx.save();
  // shadow
  ctx.fillStyle = 'rgba(0,30,10,' + (0.28 - a * 0.15) + ')'; ctx.beginPath(); ctx.ellipse(f.x + 4, f.y + 14, r * (1 - a * 0.4), r * 0.45 * (1 - a * 0.4), 0, 0, TAU); ctx.fill();
  ctx.translate(f.x, f.y - a * 160);
  if (!f.alive) { ctx.globalAlpha = 0.85; ctx.rotate(1.3); }
  var sc = 1 + a * 0.5; ctx.scale(sc, sc);
  if (a > 0.02) { // candy parachute
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(80,40,80,.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-46, -40); ctx.quadraticCurveTo(0, -120, 46, -40); ctx.quadraticCurveTo(24, -54, 0, -40); ctx.quadraticCurveTo(-24, -54, -46, -40); ctx.fill();
    ctx.fillStyle = '#ff6fb1'; ctx.beginPath(); ctx.moveTo(-16, -46); ctx.quadraticCurveTo(0, -104, 16, -46); ctx.quadraticCurveTo(0, -56, -16, -46); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.moveTo(-44, -42); ctx.lineTo(-14, 0); ctx.moveTo(44, -42); ctx.lineTo(14, 0); ctx.stroke();
  }
  if (f.slip > 0) ctx.rotate(Math.sin(G.t * 20) * 0.5);
  // feet
  ctx.fillStyle = '#3b2a4a'; var bob = Math.sin(f.walk) * 4;
  ctx.beginPath(); ctx.ellipse(-10, 18 + bob * 0.3, 8, 5, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(10, 18 - bob * 0.3, 8, 5, 0, 0, TAU); ctx.fill();
  // body
  var bg = ctx.createRadialGradient(-8, -10, 3, 0, 0, r * 1.2);
  bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.25, f.color); bg.addColorStop(1, shade(f.color, -40));
  ctx.fillStyle = bg; circle(0, 0, r); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = f.human ? '#ffffff' : 'rgba(255,255,255,.55)'; ctx.stroke();
  if (f.hurt > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (f.hurt * 2.5) + ')'; circle(0, 0, r); ctx.fill(); }
  // face points toward aim
  var fx = Math.cos(f.ang), fy = Math.sin(f.ang);
  ctx.save(); ctx.translate(fx * 6, fy * 4 + 3);
  ctx.fillStyle = '#fff'; circle(-7, -2, 6); ctx.fill(); circle(7, -2, 6); ctx.fill();
  ctx.fillStyle = '#1d1b3a'; circle(-7 + fx * 2, -2 + fy * 2, 3); ctx.fill(); circle(7 + fx * 2, -2 + fy * 2, 3); ctx.fill();
  ctx.strokeStyle = '#1d1b3a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 4, 6, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,150,.45)'; circle(-13, 4, 3.5); ctx.fill(); circle(13, 4, 3.5); ctx.fill();
  ctx.restore();
  drawHat(f.hat, r);
  // weapon
  if (f.alive) {
    ctx.save(); ctx.rotate(f.ang); ctx.translate(16, 12);
    ctx.fillStyle = '#5a3b8c'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, -5, 26, 10, 4) : ctx.rect(0, -5, 26, 10); ctx.fill();
    ctx.fillStyle = '#ffcf33'; ctx.fillRect(6, 4, 6, 8);
    drawProj(WEAPONS[f.weapon].proj, 28 + (f.muzzle > 0 ? 3 : 0), 0, 0, 0.8);
    if (f.muzzle > 0) { ctx.fillStyle = 'rgba(255,255,200,.9)'; circle(36, 0, 9); ctx.fill(); }
    ctx.restore();
  }
  if (f.bubble > 0) { ctx.strokeStyle = 'rgba(255,160,220,.9)'; ctx.lineWidth = 4; ctx.fillStyle = 'rgba(255,190,235,.22)'; circle(0, 0, r + 12); ctx.fill(); ctx.stroke(); }
  ctx.restore();
  if (f.alive && a <= 0.02) {
    // name + bars
    ctx.font = 'bold ' + (f.human ? 17 : 14) + 'px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.strokeText(f.name, f.x, f.y - 52); ctx.fillStyle = f.human ? '#fff' : 'rgba(255,255,255,.8)'; ctx.fillText(f.name, f.x, f.y - 52);
    if (f.human || f.hurt > 0) {
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(f.x - 26, f.y - 48, 52, 6);
      ctx.fillStyle = '#5cf06a'; ctx.fillRect(f.x - 26, f.y - 48, 52 * clamp(f.hp / 100, 0, 1), 6);
      if (f.shield > 0) { ctx.fillStyle = '#6fd0ff'; ctx.fillRect(f.x - 26, f.y - 42, 52 * clamp(f.shield / 100, 0, 1), 3); }
    }
  }
}
function shade(hex, amt) {
  var n = parseInt(hex.slice(1), 16), r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function drawStorm(v) {
  var s = G.storm;
  ctx.save();
  ctx.translate(v.x + v.w / 2, v.y + v.h / 2); ctx.scale(v.z, v.z); ctx.translate(-v.cx, -v.cy);
  ctx.beginPath();
  ctx.rect(v.cx - v.w / v.z, v.cy - v.h / v.z, v.w / v.z * 2, v.h / v.z * 2);
  ctx.arc(s.x, s.y, s.r, 0, TAU, true);
  ctx.fillStyle = 'rgba(150,60,200,.38)'; ctx.fill('evenodd');
  ctx.lineWidth = 10; ctx.strokeStyle = '#e0aaff'; circle(s.x, s.y, s.r); ctx.stroke();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.setLineDash([30, 20]); ctx.lineDashOffset = -G.t * 40; circle(s.x, s.y, s.r); ctx.stroke(); ctx.setLineDash([]);
  if (s.shrinking) { ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.7)'; circle(s.nx, s.ny, s.nr); ctx.stroke(); }
  else if (G.mode === 'play' && s.phase >= 0) { /* next circle appears when shrinking starts */ }
  ctx.restore();
}
function layout(n) {
  var cols, rows;
  if (n <= 1) { cols = 1; rows = 1; } else if (n === 2) { if (VW >= VH) { cols = 2; rows = 1; } else { cols = 1; rows = 2; } }
  else if (n <= 4) { cols = 2; rows = 2; } else { if (VW >= VH) { cols = 3; rows = 2; } else { cols = 2; rows = 3; } }
  var out = [];
  for (var i = 0; i < n; i++) { var c = i % cols, r = Math.floor(i / cols); out.push({ slot: i, x: Math.round(c * VW / cols), y: Math.round(r * VH / rows), w: Math.round((c + 1) * VW / cols) - Math.round(c * VW / cols), h: Math.round((r + 1) * VH / rows) - Math.round(r * VH / rows) }); }
  return out;
}
function drawView(v) {
  var f = G.fighters[v.slot];
  var follow = f;
  if (!f.alive) { var other = G.fighters.filter(function (o) { return o.alive; })[0]; if (other) follow = other; }
  var z = clamp(Math.min(v.w, v.h) / 720, 0.55, 1.6) * (G.mode === 'drop' ? 0.8 : 1);
  v.z = z; v.cx = follow.x; v.cy = follow.y - follow.alt * 80;
  ctx.save();
  ctx.beginPath(); ctx.rect(v.x, v.y, v.w, v.h); ctx.clip();
  drawGround(v);
  ctx.save();
  ctx.translate(v.x + v.w / 2, v.y + v.h / 2); ctx.scale(z, z); ctx.translate(-v.cx, -v.cy);
  var hw = v.w / z / 2 + 120, hh = v.h / z / 2 + 160;
  var vis = function (x, y) { return Math.abs(x - v.cx) < hw && Math.abs(y - v.cy) < hh; };
  G.world.loot.forEach(function (l) { if (vis(l.x, l.y)) drawLoot(l); });
  G.peels.forEach(function (p) { ctx.save(); ctx.translate(p.x, p.y); ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 6; ctx.lineCap = 'round'; for (var k = 0; k < 3; k++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(14, 6, 22, 0); ctx.stroke(); } ctx.restore(); });
  G.walls.forEach(function (w) { ctx.fillStyle = 'rgba(125,255,107,.9)'; ctx.strokeStyle = '#2e8b3a'; ctx.lineWidth = 3; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(w.x - w.hw, w.y - w.hh, w.hw * 2, w.hh * 2, 10); else ctx.rect(w.x - w.hw, w.y - w.hh, w.hw * 2, w.hh * 2); ctx.fill(); ctx.stroke(); });
  var objs = [];
  G.world.covers.forEach(function (c) { if (vis(c.x, c.y)) objs.push({ y: c.y + c.r * 0.5, c: c }); });
  G.fighters.forEach(function (o) { if ((o.alive || o.deadT === undefined || true) && vis(o.x, o.y) && (o.alive || G.t - (o.deadAt || 0) < 3)) objs.push({ y: o.y, f: o }); });
  objs.sort(function (a, b) { return a.y - b.y; });
  objs.forEach(function (o) { if (o.c) drawCover(o.c); else if (o.f.alive) drawFighter(o.f); });
  G.bullets.forEach(function (b) { if (!vis(b.x, b.y)) return; ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.ellipse(b.x + 3, b.y + 8, b.r, b.r * 0.4, 0, 0, TAU); ctx.fill(); drawProj(b.proj, b.x, b.y, b.proj === 'carrot' || b.proj === 'kernel' ? Math.atan2(b.vy, b.vx) : b.rot, 1); });
  G.parts.forEach(function (p) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.c; circle(p.x, p.y, p.r); ctx.fill(); }); ctx.globalAlpha = 1;
  G.rings.forEach(function (r) { ctx.globalAlpha = 1 - r.t / 0.5; ctx.strokeStyle = r.c; ctx.lineWidth = 6; circle(r.x, r.y, 20 + r.t * (r.r || 120) * 2); ctx.stroke(); }); ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  G.pops.forEach(function (p) { ctx.globalAlpha = 1 - p.t / 1.1; ctx.font = 'bold 22px "Trebuchet MS", sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(p.text, p.x, p.y - 60); ctx.fillStyle = p.col; ctx.fillText(p.text, p.x, p.y - 60); }); ctx.globalAlpha = 1;
  ctx.restore();
  drawStorm(v);
  drawHud(v, f);
  if (touchOn() && G.mode !== 'over') drawTouch(v);
  ctx.restore();
  ctx.strokeStyle = COLORS[v.slot]; ctx.lineWidth = 6; ctx.strokeRect(v.x + 3, v.y + 3, v.w - 6, v.h - 6);
}
function drawHud(v, f) {
  var pad = 12, small = v.w < 520;
  ctx.save();
  // player tag
  ctx.fillStyle = COLORS[v.slot]; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(v.x + pad, v.y + pad, small ? 150 : 190, 34, 12); else ctx.rect(v.x + pad, v.y + pad, 190, 34); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left'; ctx.fillText('P' + (v.slot + 1) + '  ' + f.name.slice(0, 10), v.x + pad + 10, v.y + pad + 24);
  // health
  var bw = Math.min(240, v.w * 0.46), hy = v.y + pad + 78, by = hy;
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(v.x + pad, hy, bw, 18);
  ctx.fillStyle = '#5cf06a'; ctx.fillRect(v.x + pad, hy, bw * clamp(f.hp / 100, 0, 1), 18);
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(v.x + pad, hy - 9, bw, 7);
  ctx.fillStyle = '#6fd0ff'; ctx.fillRect(v.x + pad, hy - 9, bw * clamp(f.shield / 100, 0, 1), 7);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.fillText(Math.ceil(f.hp) + ' HP', v.x + pad + 6, hy + 14);
  // weapon
  var W = WEAPONS[f.weapon];
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(v.x + pad, by - 44, bw, 28, 8); else ctx.rect(v.x + pad, by - 44, bw, 28); ctx.fill();
  drawProj(W.proj, v.x + pad + 16, by - 30, 0, 0.8);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.fillText(W.name + (f.ammo === Infinity ? '' : '  ' + f.ammo), v.x + pad + 32, by - 25);
  if (f.power) { var pw = Math.min(130, v.w - bw - pad * 3); ctx.fillStyle = '#b56bff'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(v.x + pad + bw + 8, by - 44, pw, 62, 8); else ctx.rect(v.x + pad + bw + 8, by - 44, pw, 62); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.fillText(POWERS[f.power].name, v.x + pad + bw + 14, by - 20, pw - 10); ctx.font = '12px sans-serif'; ctx.fillText('Press power', v.x + pad + bw + 14, by + 4, pw - 10); }
  // alive + storm
  ctx.textAlign = 'right'; ctx.font = 'bold ' + (small ? 16 : 20) + 'px "Trebuchet MS", sans-serif';
  var s = G.storm;
  var stxt = G.mode === 'drop' ? 'Dropping in!' : s.shrinking ? 'Cloud closing!' : 'Cloud moves in ' + Math.ceil(s.wait) + 's';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.5)';
  var l1 = 'Alive: ' + G.alive + '   KOs: ' + f.kills;
  ctx.strokeText(l1, v.x + v.w - pad, v.y + pad + 22); ctx.fillStyle = '#fff'; ctx.fillText(l1, v.x + v.w - pad, v.y + pad + 22);
  ctx.strokeText(stxt, v.x + v.w - pad, v.y + pad + 46); ctx.fillStyle = '#ffe45c'; ctx.fillText(stxt, v.x + v.w - pad, v.y + pad + 46);
  // minimap
  var ms = miniSize(v), mx = v.x + v.w - ms - pad, my = v.y + pad + 56;
  ctx.fillStyle = 'rgba(20,90,180,.65)'; ctx.fillRect(mx, my, ms, ms);
  var sc = ms / (WORLD);
  ctx.fillStyle = '#6fcf5a'; circle(mx + ISLAND.x * sc, my + ISLAND.y * sc, ISLAND.r * sc); ctx.fill();
  ctx.strokeStyle = '#e0aaff'; ctx.lineWidth = 2; circle(mx + s.x * sc, my + s.y * sc, s.r * sc); ctx.stroke();
  G.fighters.forEach(function (o) { if (o.alive && o.human) { ctx.fillStyle = COLORS[o.slot]; circle(mx + o.x * sc, my + o.y * sc, o === f ? 5 : 3); ctx.fill(); } });
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.strokeRect(mx, my, ms, ms);
  // feed (first view only draws global feed)
  if (v.slot === 0) { ctx.textAlign = 'left'; ctx.font = 'bold 14px sans-serif'; G.feed.forEach(function (fd, i) { ctx.globalAlpha = clamp(4.5 - fd.t, 0, 1); ctx.fillStyle = '#fff'; ctx.fillText(fd.text, v.x + pad, v.y + pad + 112 + i * 18); }); ctx.globalAlpha = 1; }
  // center messages
  ctx.textAlign = 'center';
  if (G.mode === 'drop' && f.human) { ctx.font = 'bold ' + (small ? 22 : 32) + 'px "Trebuchet MS", sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.5)'; var msg = 'Steer your landing! Hold shoot to dive'; ctx.strokeText(msg, v.x + v.w / 2, v.y + v.h * 0.2); ctx.fillStyle = '#fff'; ctx.fillText(msg, v.x + v.w / 2, v.y + v.h * 0.2); }
  if (!f.alive && G.mode !== 'over') { ctx.font = 'bold ' + (small ? 24 : 36) + 'px "Trebuchet MS", sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.6)'; var m2 = 'Squished! Place #' + f.place; ctx.strokeText(m2, v.x + v.w / 2, v.y + v.h / 2); ctx.fillStyle = '#ffd6e0'; ctx.fillText(m2, v.x + v.w / 2, v.y + v.h / 2); }
  if (dist(f.x, f.y, s.x, s.y) > s.r && f.alive && G.mode === 'play') { ctx.fillStyle = 'rgba(170,60,220,.18)'; ctx.fillRect(v.x, v.y, v.w, v.h); }
  ctx.restore();
}
function drawTouch(v) {
  var s = stickSize(v);
  var base = [[v.x + s * 1.1, v.y + v.h - s * 1.1, 'move'], [v.x + v.w - s * 1.1, v.y + v.h - s * 1.1, 'aim']];
  base.forEach(function (b) {
    var t = null; for (var id in touches) if (touches[id].slot === v.slot && touches[id].kind === b[2]) t = touches[id];
    var cx = t ? t.ox : b[0], cy = t ? t.oy : b[1];
    ctx.globalAlpha = 0.55; ctx.fillStyle = '#ffffff'; circle(cx, cy, s * 0.8); ctx.fill();
    ctx.globalAlpha = 0.8; ctx.fillStyle = b[2] === 'move' ? COLORS[v.slot] : '#7b4dff';
    var kx = cx, ky = cy; if (t) { var dx = t.x - t.ox, dy = t.y - t.oy, m = Math.hypot(dx, dy); if (m > s * 0.5) { dx *= s * 0.5 / m; dy *= s * 0.5 / m; } kx += dx; ky += dy; }
    circle(kx, ky, s * 0.36); ctx.fill(); ctx.globalAlpha = 1;
  });
  var pb = powerBtn(v);
  ctx.globalAlpha = 0.8; ctx.fillStyle = touchState[v.slot].power ? '#ffcf33' : '#2aa8ff'; circle(pb.x, pb.y, pb.r); ctx.fill();
  ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.round(pb.r * 0.55) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('POWER', pb.x, pb.y + pb.r * 0.2);
}
function txt0(w) { return w ? (w.human ? w.name + ' wins!' : w.name + ' the snack bot wins!') : 'Nobody wins!'; }
function drawOver() {
  ctx.fillStyle = 'rgba(20,10,60,.55)'; ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  var w = G.winner;
  var fs = Math.round(clamp(VW / 14, 30, 96)); ctx.font = 'bold ' + fs + 'px "Trebuchet MS", sans-serif';
  while (ctx.measureText(txt0(G.winner)).width > VW - 30 && fs > 18) { fs -= 2; ctx.font = 'bold ' + fs + 'px "Trebuchet MS", sans-serif'; }
  var txt = txt0(w);
  ctx.lineWidth = 10; ctx.strokeStyle = '#fff'; ctx.strokeText(txt, VW / 2, VH / 2 - 20);
  ctx.fillStyle = w && w.human ? COLORS[w.slot] : '#ff9f1c'; ctx.fillText(txt, VW / 2, VH / 2 - 20);
  var fs2 = Math.round(clamp(VW / 40, 15, 26)); ctx.font = 'bold ' + fs2 + 'px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#fff';
  if (G.overT > 1.2) ctx.fillText('Press Enter, tap, or Start to go back to the lobby', VW / 2, VH / 2 + 40, VW - 20);
}
function drawLobbyBg() {
  var t = performance.now() / 1000;
  var g = ctx.createLinearGradient(0, 0, VW, VH); g.addColorStop(0, '#38b6ff'); g.addColorStop(0.5, '#7c5cff'); g.addColorStop(1, '#ff6fb1');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  var kinds = ['grape', 'banana', 'tomato', 'carrot', 'kernel', 'floret', 'gummy', 'lolli', 'melon', 'jaw'];
  for (var i = 0; i < 26; i++) { var x = ((i * 197) % VW + t * (20 + i * 3)) % (VW + 80) - 40, y = (i * 131) % VH + Math.sin(t + i) * 20; drawProj(kinds[i % kinds.length], x, y, t * (i % 2 ? 1 : -1) + i, 2.2); }
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!G || !lobbyEl.hidden) { views = []; drawLobbyBg(); return; }
  views = layout(G.humans);
  views.forEach(drawView);
  if (G.mode === 'over') drawOver();
}

var last = performance.now();
function frame(now) {
  var dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (lobbyEl.hidden) update(dt); else { pollPads(); pads.forEach(function (p) { var was = padPrevStart[p.index]; padPrevStart[p.index] = p.start; if (p.start && !was) startMatch(cfg.humans); }); for (var ps = 0; ps < 6; ps++) { var ph = phoneFor(ps); if (ph && ph.start && !ph._wasStartL) startMatch(cfg.humans); if (ph) ph._wasStartL = ph.start; } }
  render();
  requestAnimationFrame(frame);
}
function backToLobby() { lobbyEl.hidden = false; G = null; touches = {}; refreshSlots(); }

/* ---------- lobby ---------- */
function saveCfg() { try { localStorage.setItem('fruit_royale_cfg', JSON.stringify(cfg)); } catch (e) {} }
function refreshSlots() {
  var row = $('count-row'); row.innerHTML = '';
  for (var n = 2; n <= 6; n++) (function (n) { var b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.className = n === cfg.humans ? 'on' : ''; b.onclick = function () { cfg.humans = n; saveCfg(); refreshSlots(); }; row.appendChild(b); })(n);
  var slots = $('slots'); slots.innerHTML = '';
  for (var s = 0; s < cfg.humans; s++) (function (s) {
    var d = document.createElement('div'); d.className = 'slot'; d.style.setProperty('--c', COLORS[s]);
    var dev = [];
    dev.push(KEYMAPS[s].label);
    if (pads[s]) dev.push('Controller ' + (s + 1));
    var ph = phones.filter(function (p) { return p.slot === s && p.connected !== false; })[0];
    if (ph) dev.push('Phone');
    d.innerHTML = '<b>P' + (s + 1) + '</b>';
    var inp = document.createElement('input'); inp.maxLength = 12; inp.placeholder = 'Player ' + (s + 1); inp.value = cfg.names[s] || '';
    inp.oninput = function () { cfg.names[s] = inp.value; saveCfg(); };
    d.appendChild(inp);
    var sm = document.createElement('small'); sm.textContent = dev.join(' · '); d.appendChild(sm);
    slots.appendChild(d);
  })(s);
  var pl = $('phones'); pl.innerHTML = '';
  phones.forEach(function (p) { if (p.connected === false) return; var sp = document.createElement('span'); sp.textContent = 'P' + (p.slot + 1) + ' phone'; pl.appendChild(sp); });
}
$('start').onclick = function () { startMatch(cfg.humans); };
$('total').value = String(cfg.total); $('total').onchange = function () { cfg.total = +$('total').value; saveCfg(); };
$('touch-opt').checked = touchOn(); $('touch-opt').onchange = function () { cfg.touch = $('touch-opt').checked; saveCfg(); };
$('sound-opt').checked = cfg.sound; $('sound-opt').onchange = function () { cfg.sound = $('sound-opt').checked; saveCfg(); };

/* ---------- phones + QR ---------- */
var qrFor = '';
function pageUrl() { return location.href.split(/[?#]/)[0]; }
function refreshPhone() {
  var code = host && host.roomCode, st = host ? host.status : hostState;
  var url, note;
  if (code && st !== 'error') {
    url = pageUrl() + '?controller=' + code;
    var joined = phones.filter(function (p) { return p.connected !== false; }).length;
    note = joined ? joined + ' phone' + (joined > 1 ? 's' : '') + ' connected as controllers.' : 'Scan with a phone to use it as a controller for the next open player.';
  } else {
    url = pageUrl();
    note = st === 'error' || st === 'missing' ? 'Phone controllers are offline right now. This QR opens the game.' : 'Opening a phone room… This QR opens the game.';
  }
  $('room-code').textContent = code && st !== 'error' ? code : '····';
  $('phone-status').textContent = note;
  if (url !== qrFor) {
    qrFor = url; $('qr').textContent = '';
    try { window.PhoneBridge.renderQRCode($('qr'), url); } catch (e) { $('qr').textContent = url; }
    $('join-url').textContent = url.replace(/^https?:\/\//, '');
  }
}
function startHost() {
  if (!window.PhoneBridge || !window.PhoneBridge.createHost) { hostState = 'missing'; refreshPhone(); return; }
  try {
    host = window.PhoneBridge.createHost({ onPlayersChange: function (list, status) {
      phones = Array.isArray(list) ? list.slice() : [];
      if (status) hostState = status;
      var top = -1; phones.forEach(function (p) { if (p.connected !== false && p.slot > top) top = p.slot; });
      if (!lobbyEl.hidden && top + 1 > cfg.humans) cfg.humans = Math.min(6, top + 1);
      refreshSlots(); refreshPhone();
    } });
    refreshPhone();
  } catch (e) { hostState = 'error'; refreshPhone(); }
}
var ctrl = window.PhoneBridge && window.PhoneBridge.isControllerMode ? window.PhoneBridge.isControllerMode() : { active: false };
if (ctrl.active) {
  lobbyEl.hidden = true; canvas.hidden = true;
  var root = $('controller-root'); root.hidden = false;
  window.PhoneBridge.mountController(root, ctrl.roomCode);
} else {
  refreshSlots(); startHost(); setInterval(refreshPhone, 1000);
  requestAnimationFrame(frame);
}

window.FruitRoyale = { start: startMatch, lobby: backToLobby, state: function () { return G; }, cfg: cfg, pads: function () { return pads; }, views: function () { return views; }, dpr: function () { return DPR; }, host: function () { return host; } };
})();
