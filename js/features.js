// Fruit Royale extras: first-person aim zoom, drivable snack cars, junk-food sugar zombies,
// text-the-link online group play, and family-friendly trash talk (browser speech APIs).
// Credit: docbeatz
import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight, PLAYABLE_RADIUS } from './world.js';
import { enterSpecial, exitSpecial, driveSpecial } from './adventure.js';

export const PUBLIC_GAME_URL = 'https://drkconnectin.github.io/fruit-battle-royale/';
export const BASE_FOV = 74;
export const ZOOM_FOV = 32;
const CAR_RADIUS = 1.9;
const CAR_MAX_SPEED = 27;
const MONSTER_SPEED = 3.1; // slower than players (14.2) and bots (~8.8)

const mat = (color, extra = {}) => new THREE.MeshToonMaterial({ color, ...extra });

// ---------------------------------------------------------------- cars
const CAR_STYLES = [
  { name: 'Donut Cruiser', body: 0xf472b6, trim: 0xfde68a, x: 14, z: 20, yaw: 0.4 },
  { name: 'Melon Roadster', body: 0x22c55e, trim: 0xef4444, x: -18, z: 24, yaw: -0.6 },
  { name: 'Citrus Buggy', body: 0xfb923c, trim: 0xfff7ed, x: 40, z: -8, yaw: 1.2 },
  { name: 'Berry Wagon', body: 0x7c3aed, trim: 0xc4b5fd, x: -42, z: -14, yaw: 2.4 },
  { name: 'Gummy Convertible', body: 0xef4444, trim: 0xfef08a, x: 6, z: 62, yaw: 3.0 },
  { name: 'Lolli Cart', body: 0x06b6d4, trim: 0xf9a8d4, x: -8, z: -58, yaw: 0.1 }
];

function buildCarMesh(style) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 4.4), mat(style.body));
  body.position.y = 0.85;
  body.castShadow = true;
  g.add(body);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 1.4), mat(style.trim));
  hood.position.set(0, 1.35, -1.35);
  g.add(hood);
  // sprinkle dots on the hood (donut icing look)
  for (let i = 0; i < 7; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.08), mat([0xffffff, 0x38bdf8, 0xfacc15, 0xef4444][i % 4]));
    sp.position.set(-0.9 + (i % 4) * 0.6, 1.55, -1.6 + Math.floor(i / 4) * 0.6);
    sp.rotation.y = i * 0.7;
    g.add(sp);
  }
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 1.6), mat(style.trim));
  cabin.position.set(0, 1.55, 0.55);
  g.add(cabin);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.25), mat(0x7c2d12));
  seat.position.set(0, 1.75, 1.35);
  g.add(seat);
  const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.42, 14);
  const wheels = [];
  for (const [wx, wz] of [[-1.4, -1.45], [1.4, -1.45], [-1.4, 1.45], [1.4, 1.45]]) {
    const wheel = new THREE.Mesh(wheelGeo, mat(0x3f2412));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.55, wz);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 10), mat(0xfef3c7));
    wheel.add(hub);
    g.add(wheel);
    wheels.push(wheel);
  }
  for (const hx of [-0.85, 0.85]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfffbeb }));
    light.position.set(hx, 0.95, -2.22);
    g.add(light);
  }
  // floating name candy on a stick so cars are easy to spot
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), mat(0xffffff));
  pole.position.set(0, 2.7, 1.3);
  g.add(pole);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 10), new THREE.MeshBasicMaterial({ color: style.trim }));
  marker.position.set(0, 3.6, 1.3);
  g.add(marker);
  g.userData.wheels = wheels;
  g.userData.marker = marker;
  return g;
}

export function spawnCars(game) {
  game.cars = [];
  CAR_STYLES.forEach((style, i) => {
    const safe = game.world.findSafeSpawn(style.x, style.z, CAR_RADIUS + 0.4);
    const mesh = buildCarMesh(style);
    const y = getTerrainHeight(safe.x, safe.z);
    mesh.position.set(safe.x, y, safe.z);
    mesh.rotation.y = style.yaw;
    game.scene.add(mesh);
    const collider = { type: 'circle', x: safe.x, z: safe.z, r: CAR_RADIUS, topY: y + 1.6, label: 'snack-car', car: true };
    game.world.colliders.push(collider);
    game.cars.push({ id: 'car' + i, name: style.name, mesh, collider, x: safe.x, z: safe.z, y, yaw: style.yaw, speed: 0, driver: null });
  });
}

export function clearCars(game) {
  for (const c of game.cars || []) game.scene.remove(c.mesh);
  game.world.colliders = game.world.colliders.filter(c => !c.car);
  game.cars = [];
}

export function nearestCar(game, f, maxDist = 5.2) {
  let best = null, bd = Infinity;
  for (const c of game.cars || []) {
    const d = Math.hypot(f.x - c.x, f.z - c.z);
    const range = c.kind === 'sub' ? maxDist + 5 : c.kind === 'fly' ? maxDist + 1 : maxDist;
    if (c.kind === 'fly' && c.y - f.y > 5) continue;
    if (d < range && d < bd) { bd = d; best = c; }
  }
  return best;
}

export function enterCar(game, f, car) {
  if (!car || car.driver || f.car || !f.alive || f.dropping) return false;
  car.driver = f;
  f.car = car;
  f.x = car.x; f.z = car.z;
  f.yaw = car.yaw;
  f.pitch = 0;
  car.speed = 0;
  if (car.kind) { enterSpecial(game, f, car); return true; }
  game.showBanner(f, '🚗 DRIVING ' + car.name.toUpperCase() + '! Stick/keys drive · CAR again to hop out', 2.6);
  return true;
}

export function exitCar(game, f) {
  const car = f.car;
  if (!car) return false;
  if (car.kind) return exitSpecial(game, f);
  car.driver = null;
  car.speed = 0;
  f.car = null;
  // Try both sides, then behind, then the safe-spawn search. Never leave the player inside a solid.
  const sides = [Math.PI / 2, -Math.PI / 2, Math.PI, 0];
  let placed = false;
  for (const s of sides) {
    const a = car.yaw + s;
    const tx = car.x + Math.sin(a) * 3.6;
    const tz = car.z + Math.cos(a) * 3.6;
    if (isClear(game, tx, tz, 0.9)) { f.x = tx; f.z = tz; placed = true; break; }
  }
  if (!placed) {
    const safe = game.world.findSafeSpawn(car.x + 4, car.z, 1.0);
    f.x = safe.x; f.z = safe.z;
  }
  f.y = getTerrainHeight(f.x, f.z);
  f.vy = 0;
  game.showBanner(f, 'Hopped out of the ' + car.name + '!', 1.6);
  return true;
}

function isClear(game, x, z, radius) {
  if (Math.hypot(x, z) > PLAYABLE_RADIUS - 1) return false;
  for (const c of game.world.colliders) {
    if (c.type === 'circle') {
      if (Math.hypot(x - c.x, z - c.z) < c.r + radius + 0.2) return false;
    } else {
      const dx = Math.max(Math.abs(x - c.x) - c.hx, 0);
      const dz = Math.max(Math.abs(z - c.z) - c.hz, 0);
      if (Math.hypot(dx, dz) < radius + 0.2) return false;
    }
  }
  return true;
}

export function toggleCar(game, f) {
  if (!f || f.duel) return false;
  if (f.car) return exitCar(game, f);
  const car = nearestCar(game, f);
  return car && !car.driver ? enterCar(game, f, car) : false;
}

export function driveCar(game, f, inp, dt) {
  const car = f.car;
  if (car.kind) return driveSpecial(game, f, inp, dt);
  const throttle = Math.max(-1, Math.min(1, inp.moveZ));
  const steer = Math.max(-1, Math.min(1, inp.moveX));
  const target = throttle >= 0 ? throttle * CAR_MAX_SPEED : throttle * CAR_MAX_SPEED * 0.45;
  const accel = throttle === 0 ? 18 : 22;
  if (car.speed < target) car.speed = Math.min(target, car.speed + accel * dt);
  else car.speed = Math.max(target, car.speed - accel * dt);
  // steering flips when reversing, like a real car; sharper at low speed
  const dir = car.speed < -0.3 ? -1 : 1;
  car.yaw -= steer * dir * 1.9 * dt * Math.min(1, Math.abs(car.speed) / 6 + 0.25);

  const dx = -Math.sin(car.yaw) * car.speed * dt;
  const dz = -Math.cos(car.yaw) * car.speed * dt;
  // Temporarily ignore own collider while moving
  const idx = game.world.colliders.indexOf(car.collider);
  if (idx >= 0) game.world.colliders.splice(idx, 1);
  const before = { x: car.x, z: car.z, y: car.y };
  const res = game.world.moveWithSlidingCollision(before, dx, dz, CAR_RADIUS);
  if (idx >= 0) game.world.colliders.push(car.collider);
  const moved = Math.hypot(before.x - car.x, before.z - car.z);
  const wanted = Math.hypot(dx, dz);
  car.x = before.x; car.z = before.z;
  if (res.slid && wanted > 0.001 && moved < wanted * 0.35) car.speed *= 0.5; // bumped head-on, slow down but never trap
  car.y = getTerrainHeight(car.x, car.z);
  car.collider.x = car.x; car.collider.z = car.z; car.collider.topY = car.y + 1.6;

  // Push fighters on foot out of the car's way (slide, never trap)
  for (const o of game.fighters) {
    if (!o.alive || o.dropping || o.car) continue;
    const ox = o.x - car.x, oz = o.z - car.z;
    const d = Math.hypot(ox, oz);
    if (d < CAR_RADIUS + 0.9) {
      const nx = d > 0.001 ? ox / d : 1, nz = d > 0.001 ? oz / d : 0;
      const push = CAR_RADIUS + 0.9 - d;
      game.world.moveWithSlidingCollision(o, nx * push, nz * push, 0.85);
    }
  }
  for (const m of game.monsters || []) {
    if (!m.alive) continue;
    const ox = m.x - car.x, oz = m.z - car.z;
    const d = Math.hypot(ox, oz);
    if (d < CAR_RADIUS + 1.0) {
      const nx = d > 0.001 ? ox / d : 1, nz = d > 0.001 ? oz / d : 0;
      game.world.moveWithSlidingCollision(m, nx * (CAR_RADIUS + 1.0 - d), nz * (CAR_RADIUS + 1.0 - d), 0.9);
      if (Math.abs(car.speed) > 9 && m.bumpCd <= 0) {
        m.bumpCd = 0.8;
        damageMonster(game, m, 18, f);
        car.speed *= 0.7;
      }
    }
  }

  f.x = car.x; f.z = car.z; f.y = car.y; f.vy = 0;
  f.yaw = car.yaw;
  car.mesh.position.set(car.x, car.y, car.z);
  car.mesh.rotation.y = car.yaw;
  car.mesh.rotation.z = -steer * Math.min(1, Math.abs(car.speed) / CAR_MAX_SPEED) * 0.06;
  for (const w of car.mesh.userData.wheels) w.rotation.x += car.speed * dt * 1.8;
  f.drivenDistance = (f.drivenDistance || 0) + moved;
}

export function updateIdleCars(game) {
  for (const c of game.cars || []) {
    if (c.driver) continue;
    c.mesh.position.set(c.x, c.y, c.z);
    c.mesh.rotation.y = c.yaw;
    c.mesh.userData.marker.position.y = 3.6 + Math.sin(performance.now() * 0.003 + c.x) * 0.15;
  }
}

// ---------------------------------------------------------------- monsters
const MONSTER_KINDS = [
  { name: 'Burger Brute', kind: 'burger' },
  { name: 'Donut Doom', kind: 'donut' },
  { name: 'Fry Fiend', kind: 'fries' },
  { name: 'Soda Sludge', kind: 'soda' },
  { name: 'Pizza Punk', kind: 'pizza' },
  { name: 'Hotdog Horror', kind: 'hotdog' }
];
const MONSTER_SPOTS = [[30, 30], [-34, 28], [36, -34], [-30, -36], [0, 48], [52, 10], [-56, -4]];

function eye(g, x, y, z, s = 1) {
  const white = new THREE.Mesh(new THREE.SphereGeometry(0.2 * s, 10, 10), mat(0xfffbeb));
  white.position.set(x, y, z);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 8, 8), mat(0x7f1d1d));
  pupil.position.set(0, 0, -0.15 * s);
  white.add(pupil);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.09 * s, 0.1), mat(0x1c1917));
  brow.position.set(x + (x < 0 ? 0.06 : -0.06), y + 0.24 * s, z - 0.12 * s);
  brow.rotation.z = x < 0 ? -0.5 : 0.5;
  g.add(white, brow);
}

function mouth(g, y, z) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), mat(0x4c0519));
  m.scale.set(1.4, 0.8, 0.6);
  m.position.set(0, y, z);
  g.add(m);
  const drip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), mat(0xf9a8d4));
  drip.position.set(0.12, y - 0.25, z - 0.05);
  g.add(drip);
  return m;
}

function buildMonsterMesh(kind) {
  const g = new THREE.Group();
  let mouthY = 1.3, mouthZ = -0.9;
  if (kind === 'burger') {
    const bunB = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.95, 0.4, 16), mat(0xd97706)); bunB.position.y = 0.6; g.add(bunB);
    const patty = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.35, 16), mat(0x5b3216)); patty.position.y = 0.98; g.add(patty);
    const cheese = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 2.2), mat(0xfacc15)); cheese.position.y = 1.2; cheese.rotation.y = 0.5; g.add(cheese);
    const bunT = new THREE.Mesh(new THREE.SphereGeometry(1.08, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf59e0b)); bunT.position.y = 1.24; g.add(bunT);
    eye(g, -0.38, 1.62, -0.86); eye(g, 0.38, 1.62, -0.86);
    mouthY = 1.0; mouthZ = -1.08;
  } else if (kind === 'donut') {
    const dough = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.48, 12, 22), mat(0xfcd34d));
    dough.position.y = 1.35; g.add(dough);
    const icing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.5, 12, 22, Math.PI * 1.4), mat(0xf472b6));
    icing.position.set(0, 1.42, -0.02); g.add(icing);
    eye(g, -0.34, 1.62, -1.2); eye(g, 0.34, 1.62, -1.2);
    mouthY = 1.12; mouthZ = -1.28;
  } else if (kind === 'fries') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.9), mat(0xdc2626)); box.position.y = 0.95; g.add(box);
    for (let i = 0; i < 6; i++) {
      const fry = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9 + (i % 3) * 0.2, 0.18), mat(0xfde047));
      fry.position.set(-0.6 + i * 0.24, 1.95, (i % 2) * 0.25 - 0.1);
      fry.rotation.z = (i - 2.5) * 0.06;
      g.add(fry);
    }
    eye(g, -0.32, 1.15, -0.46); eye(g, 0.32, 1.15, -0.46);
    mouthY = 0.62; mouthZ = -0.46;
  } else if (kind === 'soda') {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.65, 2.1, 16), mat(0x2563eb)); cup.position.y = 1.15; g.add(cup);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.16, 16), mat(0xf8fafc)); lid.position.y = 2.25; g.add(lid);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 8), mat(0xef4444)); straw.position.set(0.2, 2.75, 0); straw.rotation.z = -0.3; g.add(straw);
    eye(g, -0.3, 1.55, -0.74); eye(g, 0.3, 1.55, -0.74);
    mouthY = 0.95; mouthZ = -0.78;
  } else if (kind === 'pizza') {
    const slice = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.28, 3), mat(0xfbbf24));
    slice.rotation.x = Math.PI / 2; slice.rotation.z = Math.PI; slice.position.y = 1.5; g.add(slice);
    const crust = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 0.4), mat(0xb45309)); crust.position.set(0, 2.25, 0); g.add(crust);
    for (const [px, py] of [[-0.4, 1.2], [0.45, 1.0], [0, 1.75]]) {
      const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 10), mat(0xb91c1c));
      pep.rotation.x = Math.PI / 2; pep.position.set(px, py, -0.17); g.add(pep);
    }
    eye(g, -0.3, 1.75, -0.2, 0.9); eye(g, 0.3, 1.75, -0.2, 0.9);
    mouthY = 1.2; mouthZ = -0.2;
  } else {
    const bun = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.8, 6, 12), mat(0xf59e0b));
    bun.rotation.z = Math.PI / 2; bun.position.y = 1.0; g.add(bun);
    const dog = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 2.0, 6, 12), mat(0xb45309));
    dog.rotation.z = Math.PI / 2; dog.position.set(0, 1.42, -0.05); g.add(dog);
    eye(g, -0.35, 1.55, -0.34, 0.9); eye(g, 0.35, 1.55, -0.34, 0.9);
    mouthY = 1.0; mouthZ = -0.56;
  }
  const m = mouth(g, mouthY, mouthZ);
  // stubby arms reaching forward, zombie style
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.8, 4, 8), mat(0x86efac));
    arm.rotation.x = Math.PI / 2;
    arm.position.set(s * 1.15, 1.15, -0.55);
    g.add(arm);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData.mouth = m;
  return g;
}

export function spawnMonsters(game) {
  game.monsters = [];
  game.sugarGlobs = [];
  MONSTER_SPOTS.forEach((spot, i) => {
    const kind = MONSTER_KINDS[i % MONSTER_KINDS.length];
    const safe = game.world.findSafeSpawn(spot[0], spot[1], 1.4);
    const mesh = buildMonsterMesh(kind.kind);
    const y = getTerrainHeight(safe.x, safe.z);
    mesh.position.set(safe.x, y, safe.z);
    game.scene.add(mesh);
    game.monsters.push({
      id: 'mon' + i, name: kind.name, kind: kind.kind, mesh, x: safe.x, y, z: safe.z,
      yaw: Math.random() * 6.28, hp: 60, maxHp: 60, alive: true, phase: Math.random() * 6,
      vomitCd: 2.5 + Math.random() * 2.5, vomiting: 0, vomitCount: 0, bumpCd: 0, hitFlash: 0,
      wanderT: 0, wx: 0, wz: 0, respawnT: 0, home: { x: safe.x, z: safe.z }
    });
  });
}

export function clearMonsters(game) {
  for (const m of game.monsters || []) game.scene.remove(m.mesh);
  for (const s of game.sugarGlobs || []) game.scene.remove(s.mesh);
  game.monsters = [];
  game.sugarGlobs = [];
}

export function damageMonster(game, m, amount, attacker) {
  if (!m.alive) return;
  m.hp -= amount;
  m.hitFlash = 0.25;
  game.spawnBurst(m.x, m.y + 1.4, m.z, 0xf9a8d4, 6);
  if (attacker?.isHuman) { attacker.hitMarkerTimer = 0.2; }
  if (game.mode === 'roam' && attacker && attacker.isHuman) addHeat(attacker, 0.25);
  if (m.hp <= 0) {
    m.alive = false;
    m.mesh.visible = false;
    m.respawnT = 22;
    game.spawnBurst(m.x, m.y + 1.2, m.z, 0xfde047, 18);
    game.spawnBurst(m.x, m.y + 1.2, m.z, 0xf472b6, 12);
    if (attacker && attacker.isHuman) {
      attacker.monstersPopped = (attacker.monstersPopped || 0) + 1;
      attacker.combo = attacker.comboTimer > 0 ? attacker.combo + 1 : 1;
      attacker.comboTimer = 6.5;
      if (attacker.combo > attacker.maxCombo) attacker.maxCombo = attacker.combo;
      game.showBanner(attacker, '🍬 ' + m.name + ' POPPED! +combo', 1.8);
    }
    game.pushFeed((attacker ? attacker.name : 'Someone') + ' popped the junk-food monster ' + m.name + '!');
  }
}

function vomit(game, m, target) {
  m.vomiting = 0.7;
  m.vomitCount++;
  const ox = m.x - Math.sin(m.yaw) * 0.9;
  const oz = m.z - Math.cos(m.yaw) * 0.9;
  const oy = m.y + 1.3;
  for (let i = 0; i < 3; i++) {
    const tx = target.x + (Math.random() - 0.5) * 2.2;
    const tz = target.z + (Math.random() - 0.5) * 2.2;
    const d = Math.hypot(tx - ox, tz - oz);
    const t = Math.max(0.55, Math.min(1.3, d / 11));
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshToonMaterial({ color: i === 1 ? 0xfdf2f8 : 0xf9a8d4, emissive: 0xfbcfe8, emissiveIntensity: 0.3 }));
    mesh.scale.set(1, 0.85, 1.25);
    mesh.position.set(ox, oy, oz);
    game.scene.add(mesh);
    game.sugarGlobs.push({
      mesh, owner: m, x: ox, y: oy, z: oz,
      vx: (tx - ox) / t, vz: (tz - oz) / t,
      vy: ((target.y + 1.0) - oy) / t + 0.5 * 20 * t,
      life: 2.4
    });
  }
  // little sugar spray at the mouth
  game.spawnBurst(ox, oy, oz, 0xfbcfe8, 5);
}

export function updateMonsters(game, dt) {
  const time = performance.now() * 0.001;
  for (const m of game.monsters || []) {
    if (m.bumpCd > 0) m.bumpCd -= dt;
    if (!m.alive) {
      m.respawnT -= dt;
      if (m.respawnT <= 0) {
        const safe = game.world.findSafeSpawn(m.home.x, m.home.z, 1.4);
        m.x = safe.x; m.z = safe.z; m.hp = m.maxHp; m.alive = true; m.mesh.visible = true;
      }
      continue;
    }
    if (m.hitFlash > 0) m.hitFlash -= dt;
    if (m.vomiting > 0) m.vomiting -= dt;

    let target = null, bd = 34;
    for (const f of game.fighters) {
      if (!f.alive || f.dropping || f.duel) continue;
      const d = Math.hypot(f.x - m.x, f.z - m.z);
      if (d < bd) { bd = d; target = f; }
    }
    let dx = 0, dz = 0;
    if (target) {
      dx = (target.x - m.x) / (bd || 1);
      dz = (target.z - m.z) / (bd || 1);
      if (bd < 2.4) { dx = 0; dz = 0; }
    } else {
      m.wanderT -= dt;
      if (m.wanderT <= 0) { m.wanderT = 2 + Math.random() * 2; const a = Math.random() * 6.28; m.wx = Math.cos(a); m.wz = Math.sin(a); }
      dx = m.wx * 0.5; dz = m.wz * 0.5;
    }
    // shamble: slow with a lurching rhythm
    const lurch = 0.65 + 0.35 * Math.sin(time * 3 + m.phase);
    const spd = MONSTER_SPEED * lurch * (m.vomiting > 0 ? 0.25 : 1);
    game.world.moveWithSlidingCollision(m, dx * spd * dt, dz * spd * dt, 0.9);
    m.y = getTerrainHeight(m.x, m.z);
    if (dx || dz) m.yaw = Math.atan2(-dx, -dz);
    m.lastSpeed = spd;

    if (target) {
      m.vomitCd -= dt;
      if (m.vomitCd <= 0 && bd < 24 && bd > 1.5) {
        m.yaw = Math.atan2(-(target.x - m.x), -(target.z - m.z));
        vomit(game, m, target);
        m.vomitCd = 3.4 + Math.random() * 1.6;
      }
    }

    const bob = Math.abs(Math.sin(time * 3 + m.phase)) * 0.12;
    m.mesh.position.set(m.x, m.y + bob, m.z);
    m.mesh.rotation.y = m.yaw;
    m.mesh.rotation.z = Math.sin(time * 3 + m.phase) * 0.12; // zombie sway
    const mo = m.mesh.userData.mouth;
    if (mo) mo.scale.set(1.4, m.vomiting > 0 ? 1.8 : 0.8, 0.6);
  }

  for (let i = (game.sugarGlobs || []).length - 1; i >= 0; i--) {
    const s = game.sugarGlobs[i];
    s.life -= dt;
    s.vy -= 20 * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    s.mesh.position.set(s.x, s.y, s.z);
    let pop = s.life <= 0;
    if (!pop) {
      for (const f of game.fighters) {
        if (!f.alive || f.dropping) continue;
        if (Math.hypot(f.x - s.x, f.z - s.z) < 1.25 && s.y > f.y - 0.3 && s.y < f.y + 2.6) {
          game.applyDamage(f, 7, null, { elimVerb: 'got sugar-splatted by', name: s.owner.name }, false);
          if (f.isHuman) game.showBanner(f, '🍬 Sugar splat from ' + s.owner.name + '! -7', 1.2);
          game.sugarHits = (game.sugarHits || 0) + 1;
          pop = true;
          break;
        }
      }
    }
    if (!pop && s.y <= getTerrainHeight(s.x, s.z) + 0.1) pop = true;
    if (pop) {
      // cartoon sugar puddle splat
      game.spawnBurst(s.x, Math.max(s.y, getTerrainHeight(s.x, s.z)) + 0.2, s.z, 0xfbcfe8, 6);
      game.scene.remove(s.mesh);
      game.sugarGlobs.splice(i, 1);
    }
  }
}

export function projectileHitsMonster(game, p) {
  for (const m of game.monsters || []) {
    if (!m.alive) continue;
    if (Math.hypot(m.x - p.x, m.z - p.z) < 1.35 + (p.weapon.projRadius || 0.2) && p.y > m.y - 0.2 && p.y < m.y + 2.8) {
      damageMonster(game, m, p.weapon.damage, p.owner);
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- online group play
// Uses BroadcastChannel for tabs on the same device and a public MQTT-over-WSS relay for other devices.
// No paid service. The host runs the match; guests send inputs and receive snapshots.
function mqttRelay(topics, onMsg, onOpen) {
  let ws, ping, closed = false, buf = new Uint8Array(0);
  const enc = new TextEncoder(), dec = new TextDecoder();
  const u16 = n => [(n >> 8) & 255, n & 255];
  const sb = s => { const b = enc.encode(s); return [...u16(b.length), ...b]; };
  function pack(type, payload) {
    let n = payload.length; const rem = [];
    do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; rem.push(d); } while (n > 0);
    return new Uint8Array([type, ...rem, ...payload]);
  }
  function parse(chunk) {
    const next = new Uint8Array(buf.length + chunk.length); next.set(buf); next.set(chunk, buf.length); buf = next;
    while (buf.length >= 2) {
      let mul = 1, val = 0, idx = 1, byte;
      do { if (idx >= buf.length) return; byte = buf[idx++]; val += (byte & 127) * mul; mul *= 128; } while (byte & 128);
      if (buf.length < idx + val) return;
      const head = buf[0], body = buf.subarray(idx, idx + val);
      buf = buf.subarray(idx + val);
      const ptype = head >> 4;
      if (ptype === 2) { onOpen?.(); }
      else if (ptype === 3) {
        const tlen = (body[0] << 8) | body[1];
        const off = 2 + tlen + ((head & 6) ? 2 : 0);
        try { onMsg(JSON.parse(dec.decode(body.subarray(off)))); } catch {}
      }
    }
  }
  const api = { ok: false };
  try {
    ws = new WebSocket('wss://broker.emqx.io:8084/mqtt', ['mqtt']);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      if (closed) return;
      const cid = 'frg-' + Math.random().toString(36).slice(2, 12);
      ws.send(pack(0x10, [...sb('MQTT'), 4, 2, 0, 30, ...sb(cid)]));
      const subs = [];
      for (const t of topics) subs.push(...sb(t), 0);
      ws.send(pack(0x82, [0, 1, ...subs]));
      ping = setInterval(() => { if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 20000);
    };
    ws.onmessage = e => {
      if (closed) return;
      const before = api.ok;
      parse(new Uint8Array(e.data));
      if (!before) { api.ok = true; }
    };
  } catch { return null; }
  api.pub = (topic, obj) => {
    if (closed || !ws || ws.readyState !== 1) return false;
    ws.send(pack(0x30, [...sb(topic), ...enc.encode(JSON.stringify(obj))]));
    return true;
  };
  api.close = () => { closed = true; clearInterval(ping); try { ws.close(); } catch {} };
  return api;
}

export class OnlineRoom {
  constructor(code, role, handlers) {
    this.code = code;
    this.role = role; // 'host' | 'guest'
    this.id = Math.random().toString(36).slice(2, 10);
    this.handlers = handlers;
    this.up = 'frgro/v1/' + code + '/up';
    this.down = 'frgro/v1/' + code + '/down';
    try { this.bc = new BroadcastChannel('frgro-' + code); } catch { this.bc = null; }
    if (this.bc) this.bc.onmessage = e => this.receive(e.data, 'bc');
    const subs = role === 'host' ? [this.up] : [this.down];
    this.relay = mqttRelay(subs, data => this.receive(data, 'relay'));
    this.relayOk = false;
  }
  receive(msg, via) {
    if (!msg || msg.from === this.id) return;
    if (this.role === 'host' && msg.to !== 'host') return;
    if (this.role === 'guest' && msg.to !== 'all' && msg.to !== this.id) return;
    if (msg.mid) {
      if (!this.seenMessages) this.seenMessages = new Set();
      if (this.seenMessages.has(msg.mid)) return;
      this.seenMessages.add(msg.mid);
      if (this.seenMessages.size > 2000) this.seenMessages.delete(this.seenMessages.values().next().value);
    }
    this.handlers.onMessage?.(msg, via);
  }
  send(msg) {
    this.messageSeq = (this.messageSeq || 0) + 1;
    const full = { ...msg, from: this.id, mid: this.id + ':' + this.messageSeq };
    try { this.bc?.postMessage(full); } catch {}
    this.relay?.pub(this.role === 'host' ? this.down : this.up, full);
  }
  close() { try { this.bc?.close(); } catch {} this.relay?.close(); }
}

export function onlineParam() {
  for (const src of [location.search, location.hash.slice(1)]) {
    const p = new URLSearchParams(src);
    if (p.has('online')) return (p.get('online') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }
  return '';
}

export function makeRoomCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 4; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

// ---------------------------------------------------------------- trash talk
const BLOCKED = ['damn', 'hell', 'crap', 'stupid', 'idiot', 'dumb', 'hate', 'kill you', 'ugly', 'loser', 'suck', 'fat', 'shut up'];
export function cleanTrashTalk(text) {
  let t = String(text || '').slice(0, 140);
  for (const w of BLOCKED) t = t.replace(new RegExp(w.replace(' ', '\\s+'), 'gi'), '***');
  // mask anything that looks like a strong swear by first letter + ***
  t = t.replace(/\b(f|s|b|a)\w*(ck|it|tch|hole)\b/gi, '***');
  return t.trim();
}

export function speak(text) {
  try {
    if (!window.speechSynthesis) return false;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05; u.pitch = 1.2;
    window.speechSynthesis.speak(u);
    return true;
  } catch { return false; }
}

export function createRecognizer(onText, onStatus) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const rec = new SR();
  rec.lang = 'en-US';
  rec.interimResults = false;
  rec.continuous = false;
  rec.onresult = e => {
    const t = e.results?.[0]?.[0]?.transcript || '';
    if (t) onText(t);
  };
  rec.onerror = e => onStatus?.('Mic: ' + (e.error || 'error') + '. You can type instead.');
  rec.onend = () => onStatus?.('idle');
  return rec;
}

// ---------------------------------------------------------------- free roam: missions + wanted level
export const MISSIONS = [
  { id: 'delivery', title: 'Snack Delivery', text: 'Drive a snack car to the glowing delivery ring', kind: 'drive', reward: 120 },
  { id: 'cleanup', title: 'Monster Clean-Up', text: 'Pop 3 junk-food monsters', kind: 'pop', need: 3, reward: 150 },
  { id: 'crates', title: 'Crate Run', text: 'Open 2 loot crates', kind: 'crate', need: 2, reward: 100 },
  { id: 'escape', title: 'Cool Down', text: 'Reach 2 wanted stars, then hide until the stars clear', kind: 'escape', reward: 180 },
  { id: 'tour', title: 'Island Tour', text: 'Visit all 5 biomes', kind: 'tour', reward: 140 }
];

export function startRoamState(game) {
  game.missionDone = 0;
  for (const h of [...game.humans, ...(game.remotes || [])]) resetPlayerMission(game, h);
}

export function resetPlayerMission(game, h) {
  h.wanted = 0;
  h.heat = 0;
  h.mission = 0;
  h.missionProgress = 0;
  h.missionBase = { pops: 0, crates: h.cratesOpened || 0 };
  h.biomesSeen = new Set();
  h.reachedWanted = false;
  h.missionsDone = 0;
  pickMissionTarget(game, h);
}

function pickMissionTarget(game, h) {
  const m = MISSIONS[h.mission % MISSIONS.length];
  if (m.kind !== 'drive') { h.missionTarget = null; return; }
  for (let i = 0; i < 20; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 45 + Math.random() * 50;
    const safe = game.world.findSafeSpawn(Math.cos(a) * d, Math.sin(a) * d, 3.5);
    if (Math.hypot(safe.x - h.x, safe.z - h.z) > 35) { h.missionTarget = safe; return; }
  }
  h.missionTarget = { x: 0, z: 40 };
}

export function addHeat(h, amount) {
  if (!h) return;
  h.heat = Math.min(5, (h.heat || 0) + amount);
  h.wanted = Math.floor(h.heat);
  if (h.wanted >= 2) h.reachedWanted = true;
  h.heatCalm = 0;
}

export function updateRoam(game, dt, biomeOf) {
  for (const h of [...game.humans, ...(game.remotes || [])]) {
    if (h.mission === undefined) resetPlayerMission(game, h);
    if (h.heat > 0) {
      h.heatCalm = (h.heatCalm || 0) + dt;
      if (h.heatCalm > 7) {
        h.heat = Math.max(0, h.heat - dt * 0.35);
        h.wanted = Math.floor(h.heat + 0.001);
      }
    }
    if (!h.alive) continue;
    const m = MISSIONS[h.mission % MISSIONS.length];
    let complete = false;
    if (m.kind === 'drive') {
      if (h.missionTarget && h.car && Math.hypot(h.x - h.missionTarget.x, h.z - h.missionTarget.z) < 6) complete = true;
    } else if (m.kind === 'pop') {
      h.missionProgress = (h.monstersPopped || 0) - (h.missionBase.pops || 0);
      if (h.missionProgress >= m.need) complete = true;
    } else if (m.kind === 'crate') {
      h.missionProgress = (h.cratesOpened || 0) - (h.missionBase.crates || 0);
      if (h.missionProgress >= m.need) complete = true;
    } else if (m.kind === 'escape') {
      complete = h.reachedWanted && h.heat <= 0.01;
    } else if (m.kind === 'tour') {
      h.biomesSeen.add(biomeOf(h.x, h.z));
      h.missionProgress = h.biomesSeen.size;
      if (h.biomesSeen.size >= 5) complete = true;
    }
    if (complete) {
      h.missionsDone++;
      game.missionDone = (game.missionDone || 0) + 1;
      game.showBanner(h, '✅ MISSION COMPLETE: ' + m.title + ' (+' + m.reward + ' XP)', 3);
      game.pushFeed(h.name + ' completed mission "' + m.title + '"!');
      game.sound?.crateOpen?.();
      h.mission++;
      h.missionProgress = 0;
      h.missionBase = { pops: h.monstersPopped || 0, crates: h.cratesOpened || 0 };
      h.biomesSeen = new Set();
      h.reachedWanted = h.wanted >= 2;
      pickMissionTarget(game, h);
    }
  }

  if (!game.deliveryRing) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5, 0.35, 8, 32), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    ring.rotation.x = Math.PI / 2;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 18, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 9;
    ring.add(beam);
    game.scene.add(ring);
    game.deliveryRing = ring;
  }
  const viewer = game.humans.find(h => h.alive) || game.humans[0];
  const mm = viewer && MISSIONS[(viewer.mission || 0) % MISSIONS.length];
  if (viewer && mm && mm.kind === 'drive' && viewer.missionTarget) {
    game.deliveryRing.visible = true;
    game.deliveryRing.position.set(viewer.missionTarget.x, getTerrainHeight(viewer.missionTarget.x, viewer.missionTarget.z) + 0.4, viewer.missionTarget.z);
    game.deliveryRing.rotation.z += dt;
  } else {
    game.deliveryRing.visible = false;
  }
}

export function clearRoam(game) {
  if (game.deliveryRing) { game.scene.remove(game.deliveryRing); game.deliveryRing = null; }
}
