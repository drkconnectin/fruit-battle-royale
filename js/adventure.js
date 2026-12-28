// Flying cars, lagoon submarines and chocolate bar missiles. Created by docbeatz.
import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight, PLAYABLE_RADIUS, LAGOONS, lagoonAt } from './world.js';
import { damageMonster } from './features.js';

const materials = new Map();
function material(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.48, ...extra }));
  return materials.get(key);
}
const geos = new Map();
function geometry(kind, args) {
  const key = kind + args.join(',');
  if (!geos.has(key)) {
    let g;
    if (kind === 'box') g = new THREE.BoxGeometry(...args);
    else if (kind === 'sphere') g = new THREE.SphereGeometry(...args);
    else if (kind === 'cyl') g = new THREE.CylinderGeometry(...args);
    else if (kind === 'cone') g = new THREE.ConeGeometry(...args);
    else if (kind === 'torus') g = new THREE.TorusGeometry(...args);
    geos.set(key, g);
  }
  return geos.get(key);
}
function part(g, kind, args, color, x, y, z, scale = null, extra = {}) {
  const m = new THREE.Mesh(geometry(kind, args), material(color, extra));
  m.position.set(x, y, z);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  g.add(m);
  return m;
}
const ball = (g, color, x, y, z, sx, sy = sx, sz = sx, extra = {}) => part(g, 'sphere', [1, 24, 16], color, x, y, z, [sx, sy, sz], extra);
const box = (g, color, x, y, z, sx, sy, sz) => part(g, 'box', [1, 1, 1], color, x, y, z, [sx, sy, sz]);

export function labelSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(30,41,80,0.82)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(8, 12, 496, 100, 40); else ctx.rect(8, 12, 496, 100);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = 'bold 48px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 64, 460);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(4.8, 1.2, 1);
  return sp;
}

export function createChocolateBar() {
  const g = new THREE.Group();
  g.name = 'chocolate-bar-missile';
  box(g, 0x6b3518, 0, 0, 0, 1.15, 0.26, 1.9);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const z = -0.70 + row * 0.46;
      const x = -0.27 + col * 0.54;
      box(g, row % 2 ? 0x7a3e1d : 0x6d3518, x, 0.16, z, 0.47, 0.13, 0.39);
      box(g, 0x6d3518, x, -0.15, z, 0.47, 0.08, 0.39);
    }
  }
  // Foil and a bright paper wrapper around the back half
  box(g, 0xf5d06f, 0, 0.02, 0.40, 1.21, 0.43, 0.25);
  box(g, 0xe11d48, 0, 0.02, 0.76, 1.23, 0.45, 0.53);
  box(g, 0xfff7ed, 0, 0.255, 0.76, 0.75, 0.025, 0.22);
  for (const side of [-1, 1]) {
    const fin = box(g, 0xfbbf24, side * 0.68, 0, 0.75, 0.32, 0.08, 0.42);
    fin.rotation.z = side * 0.25;
  }
  const flame = part(g, 'cone', [0.22, 0.8, 12], 0xffb703, 0, 0, 1.4, null, { emissive: 0xff8a00, emissiveIntensity: 0.8 });
  flame.rotation.x = Math.PI / 2;
  // Tilt the bar so its segmented chocolate face is visible from behind.
  const outer = new THREE.Group();
  outer.name = g.name;
  g.rotation.x = -0.95;
  g.rotation.y = 0.45;
  g.traverse(o => {
    if (o.isMesh && [0x6b3518, 0x7a3e1d, 0x6d3518].includes(o.material.color.getHex())) {
      const hex = o.material.color.getHex();
      const bright = hex === 0x6b3518 ? 0x713b1c : 0xa66332;
      o.material = material(bright, { emissive: bright, emissiveIntensity: 0.65 });
    }
  });
  outer.add(g);
  return outer;
}

function buildFlyingCar(color, trim) {
  const g = new THREE.Group();
  ball(g, color, 0, 0.95, 0, 1.45, 0.62, 2.45);
  ball(g, trim, 0, 1.25, -1.25, 1.05, 0.35, 0.95);
  ball(g, 0x9be7ff, 0, 1.65, -0.15, 1.0, 0.85, 1.25, { transparent: true, opacity: 0.48, roughness: 0.12 });
  box(g, 0x7c4a32, 0, 1.45, 0.65, 1.35, 0.85, 0.3);
  const rotors = [];
  for (const side of [-1, 1]) {
    const wing = ball(g, trim, side * 2.25, 1.0, 0.1, 1.65, 0.14, 0.85);
    wing.rotation.z = side * 0.08;
    const pod = part(g, 'cyl', [0.48, 0.38, 1.5, 20], color, side * 3.25, 1.0, 0.1);
    pod.rotation.x = Math.PI / 2;
    const rotor = new THREE.Group();
    rotor.position.set(side * 3.25, 1.65, 0.1);
    box(rotor, 0xfff7ed, 0, 0, 0, 2.5, 0.07, 0.24);
    box(rotor, 0xfff7ed, 0, 0, 0, 0.24, 0.07, 2.5);
    ball(rotor, color, 0, 0.05, 0, 0.2);
    g.add(rotor); rotors.push(rotor);
    part(g, 'cyl', [0.12, 0.12, 0.5, 10], 0xf8fafc, side * 3.25, 1.4, 0.1);
    for (const z of [-1.4, 1.4]) {
      const wheel = part(g, 'cyl', [0.43, 0.43, 0.32, 20], 0x475569, side * 1.3, 0.43, z);
      wheel.rotation.z = Math.PI / 2;
      const hub = part(g, 'cyl', [0.23, 0.23, 0.35, 16], trim, side * 1.3, 0.43, z);
      hub.rotation.z = Math.PI / 2;
    }
    ball(g, 0xfffbeb, side * 0.65, 1.0, -2.25, 0.25, 0.2, 0.15, { emissive: 0xfff3b0, emissiveIntensity: 0.7 });
    const jet = part(g, 'cyl', [0.3, 0.38, 0.8, 16], 0xf8fafc, side * 0.65, 0.8, 2.25);
    jet.rotation.x = Math.PI / 2;
    ball(g, 0x67e8f9, side * 0.65, 0.8, 2.7, 0.25, 0.25, 0.4, { emissive: 0x22d3ee, emissiveIntensity: 1 });
  }
  const tail = box(g, color, 0, 1.65, 1.85, 0.15, 1.1, 0.8);
  tail.rotation.x = -0.35;
  const label = labelSprite('✈ FLYING CAR');
  label.position.y = 3.8;
  g.add(label);
  g.userData = { wheels: [], marker: label, rotors };
  return g;
}

function buildSubmarine(color, trim) {
  const g = new THREE.Group();
  ball(g, color, 0, 1.15, 0, 1.35, 1.25, 2.85);
  ball(g, trim, 0, 0.65, 0, 1.2, 0.65, 2.45);
  const tower = part(g, 'cyl', [0.55, 0.75, 1.0, 24], color, 0, 2.45, 0.15);
  tower.castShadow = true;
  ball(g, color, 0, 2.95, 0.15, 0.58, 0.22, 0.58);
  part(g, 'cyl', [0.09, 0.09, 1.0, 12], 0xe2e8f0, 0, 3.4, 0.15);
  box(g, 0xe2e8f0, 0, 3.88, -0.05, 0.2, 0.2, 0.55);
  // Front viewing window
  ball(g, 0x164e63, 0, 1.35, -2.48, 0.78, 0.72, 0.35);
  ball(g, 0x8cecff, 0, 1.35, -2.65, 0.62, 0.57, 0.25, { emissive: 0x155e75, emissiveIntensity: 0.35, roughness: 0.15 });
  ball(g, 0xffffff, -0.2, 1.58, -2.87, 0.14, 0.14, 0.05);
  for (const side of [-1, 1]) {
    for (const z of [-1.15, 0, 1.15]) {
      const x = side * (Math.abs(z) > 1 ? 1.22 : 1.34);
      const ring = part(g, 'torus', [0.36, 0.09, 10, 24], 0xfff7ed, x, 1.4, z);
      ring.rotation.y = Math.PI / 2;
      ball(g, 0x7dd3fc, x, 1.4, z, 0.08, 0.32, 0.32, { emissive: 0x0e7490, emissiveIntensity: 0.4 });
    }
    ball(g, trim, side * 1.45, 0.85, 1.5, 0.95, 0.12, 0.65);
    box(g, trim, side * 0.55, 1.15, 2.65, 0.12, 1.3, 0.8);
  }
  const prop = new THREE.Group();
  prop.position.set(0, 1.15, 3.0);
  for (let i = 0; i < 3; i++) {
    const blade = ball(prop, 0xf8fafc, 0, 0, 0, 0.16, 0.65, 0.07);
    blade.geometry = blade.geometry;
    const pivot = new THREE.Group();
    pivot.rotation.z = i * Math.PI * 2 / 3;
    blade.position.y = 0.4;
    pivot.add(blade); prop.add(pivot);
  }
  g.add(prop);
  const label = labelSprite('SUBMARINE');
  label.position.y = 4.8;
  g.add(label);
  g.userData = { wheels: [], marker: label, rotors: [], prop };
  return g;
}

export function spawnAdventureVehicles(game) {
  const add = (kind, name, mesh, x, z, yaw, lake = null) => {
    const y = lake ? lake.water - 0.65 : getTerrainHeight(x, z);
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, yaw, 0);
    game.scene.add(mesh);
    // Special vehicles do not add tall invisible ground colliders.
    const collider = { type: 'circle', x, z, r: 1.6, topY: -100, label: kind, car: true };
    const v = { id: kind + game.cars.length, kind, name, mesh, collider, x, y, z, yaw, speed: 0, driver: null, lake, home: { x, y, z, yaw } };
    game.cars.push(v);
    return v;
  };
  const colors = [[0x38bdf8, 0xfff7ed], [0xf472b6, 0xfef08a], [0xa78bfa, 0xfbcfe8], [0xfb923c, 0xfff7ed], [0x34d399, 0xfef9c3], [0xfacc15, 0xffffff]];
  game.humans.forEach((h, i) => {
    // Park a flying car just ahead of each player's landing spot.
    let chosen = null;
    for (const [side, ahead] of [[5, 6], [-5, 6], [6, 0], [-6, 0], [0, 9], [0, -7], [9, 9], [-9, -9]]) {
      const x = h.x - Math.sin(h.yaw) * ahead + Math.cos(h.yaw) * side;
      const z = h.z - Math.cos(h.yaw) * ahead - Math.sin(h.yaw) * side;
      const p = game.world.findSafeSpawn(x, z, 2.5);
      if (!lagoonAt(p.x, p.z, 3) && game.cars.every(c => Math.hypot(c.x - p.x, c.z - p.z) > 5)) { chosen = p; break; }
    }
    if (!chosen) chosen = game.world.findSafeSpawn(h.x + 6, h.z + 6, 2.5);
    const [c, t] = colors[i % colors.length];
    add('fly', ['Sky Strawberry Flyer', 'Cloud Berry Flyer', 'Rainbow Rocket Car', 'Sunny Sky Cruiser', 'Mint Aero Car', 'Lemon Lift Car'][i % 6], buildFlyingCar(c, t), chosen.x, chosen.z, h.yaw);
  });
  add('fly', 'Plaza Sky Car', buildFlyingCar(0x0ea5e9, 0xffffff), ...(() => { const p = game.world.findSafeSpawn(-8, 10, 2.5); return [p.x, p.z]; })(), 0);

  LAGOONS.forEach((l, li) => {
    const inward = Math.atan2(-l.z, -l.x);
    for (let k = 0; k < 2; k++) {
      const a = inward + (k === 0 ? -0.28 : 0.32);
      const d = l.r - 5.5;
      const x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d;
      const yaw = Math.atan2(-(l.x - x), -(l.z - z));
      const palette = [[0xfacc15, 0xf97316], [0xf472b6, 0xfff1f2], [0x2dd4bf, 0xfef08a]];
      const [c, t] = palette[(li + k) % palette.length];
      add('sub', ['Banana Bubble Sub', 'Berry Bubble Sub', 'Minty Dive Sub'][(li + k) % 3], buildSubmarine(c, t), x, z, yaw, l);
    }
  });
  game.chocolates = [];
  game.bubbles = [];
}

export function clearAdventure(game) {
  for (const p of game.chocolates || []) game.scene.remove(p.mesh);
  for (const b of game.bubbles || []) game.scene.remove(b.mesh);
  game.chocolates = [];
  game.bubbles = [];
}

export function enterSpecial(game, f, v) {
  f.subCameraVehicle = null;
  f.pitch = v.kind === 'fly' ? -0.12 : 0;
  v.autoLift = v.kind === 'fly' ? 1 : 0;
  if (v.kind === 'sub') v.autoDive = 1;
  const p2 = f.slot === 1;
  game.showBanner(f, v.kind === 'fly'
    ? '✈ FLYING! ' + (p2 ? 'R-Shift up · O down · L chocolate' : 'Space up · X down · F/V chocolate')
    : '🫧 SUBMARINE! ' + (p2 ? 'R-Shift up · O dive · L chocolate' : 'Space up · X dive · F/V chocolate'), 3.2);
}

export function exitSpecial(game, f) {
  const v = f.car;
  v.driver = null; v.speed = 0; f.car = null;
  if (v.kind === 'sub') {
    const l = v.lake;
    let a = Math.atan2(v.z - l.z, v.x - l.x);
    let p = game.world.findSafeSpawn(l.x + Math.cos(a) * (l.r + 3), l.z + Math.sin(a) * (l.r + 3), 1);
    if (lagoonAt(p.x, p.z)) p = game.world.findSafeSpawn(l.dock.x, l.dock.z, 1);
    f.x = p.x; f.z = p.z; f.y = getTerrainHeight(p.x, p.z);
    // Leave the submarine floating at the surface so it can be boarded again.
    v.y = l.water - 0.65;
    // Return an abandoned submarine near the dock if it is far away? Keep it where it stopped,
    // but move it close enough to shore for easy reboarding.
    const d = Math.hypot(v.x - l.x, v.z - l.z);
    if (d < l.r - 5.5) {
      v.x = l.x + Math.cos(a) * (l.r - 5.5);
      v.z = l.z + Math.sin(a) * (l.r - 5.5);
    }
  } else {
    const p = game.world.findSafeSpawn(v.x + Math.cos(v.yaw) * 3.5, v.z - Math.sin(v.yaw) * 3.5, 1);
    f.x = p.x; f.z = p.z;
    f.y = getTerrainHeight(p.x, p.z);
    if (v.y - getTerrainHeight(v.x, v.z) > 3) {
      // Jump out with a gentle glide.
      f.y = Math.max(f.y, v.y);
      f.dropping = true;
      f.glideExit = true;
    }
    v.landing = true;
  }
  v.mesh.position.set(v.x, v.y, v.z);
  v.mesh.rotation.set(0, v.yaw, 0);
  f.vy = 0; f.pitch = 0;
  game.showBanner(f, 'Hopped out of the ' + v.name + '!', 1.6);
  return true;
}

export function releaseVehicle(f) {
  if (!f || !f.car) return;
  const v = f.car;
  v.driver = null; v.speed = 0;
  f.car = null;
  if (v.kind === 'fly') v.landing = true;
  if (v.kind === 'sub') v.y = v.lake.water - 0.65;
}

export function driveSpecial(game, f, inp, dt) {
  const v = f.car;
  const throttle = Math.max(-1, Math.min(1, inp.moveZ));
  const steer = Math.max(-1, Math.min(1, inp.moveX));
  const max = v.kind === 'fly' ? 34 : 18;
  const target = throttle * max * (throttle < 0 ? 0.5 : 1) * (inp.sprint && throttle > 0 ? 1.25 : 1);
  v.speed += (target - v.speed) * Math.min(1, dt * 2.8);
  v.yaw -= steer * 1.8 * dt * (v.speed < -0.5 ? -1 : 1);

  let vertical = (inp.jump || inp.up ? 1 : 0) - (inp.down ? 1 : 0);
  vertical = Math.max(-1, Math.min(1, vertical));
  const nx = v.x - Math.sin(v.yaw) * v.speed * dt;
  const nz = v.z - Math.cos(v.yaw) * v.speed * dt;

  if (v.kind === 'fly') {
    if (vertical !== 0) v.autoLift = 0;
    let ny = v.y + vertical * 13 * dt;
    const ground = getTerrainHeight(v.x, v.z);
    if (v.autoLift) {
      const cruise = ground + 10;
      if (v.y < cruise) ny = Math.min(cruise, v.y + 14 * dt);
      else v.autoLift = 0;
    }
    const r = Math.hypot(nx, nz);
    if (r < PLAYABLE_RADIUS + 18) { v.x = nx; v.z = nz; }
    else v.speed *= 0.5;
    let floor = getTerrainHeight(v.x, v.z);
    const lake = lagoonAt(v.x, v.z);
    if (lake) floor = Math.max(floor, lake.water + 0.2);
    for (const c of game.world.colliders) {
      if (c.topY < -50) continue;
      const inside = c.type === 'circle'
        ? Math.hypot(v.x - c.x, v.z - c.z) < c.r + 1.1
        : Math.abs(v.x - c.x) < c.hx + 1.1 && Math.abs(v.z - c.z) < c.hz + 1.1;
      if (inside && v.y < c.topY && c.topY < 50) {
        // Rise smoothly over trees and buildings.
        floor = Math.max(floor, c.topY + 0.3);
      }
    }
    if (ny < floor) ny = Math.min(floor, v.y + 18 * dt) ;
    if (ny < getTerrainHeight(v.x, v.z)) ny = getTerrainHeight(v.x, v.z);
    v.y = Math.min(75, ny);
    v.landing = false;
  } else {
    const l = v.lake;
    let x = nx, z = nz;
    const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz);
    const limit = l.r - 3.8;
    if (d > limit) {
      x = l.x + dx / d * limit; z = l.z + dz / d * limit;
      v.speed *= 0.7;
    }
    v.x = x; v.z = z;
    if (vertical !== 0) v.autoDive = 0;
    let ny = v.y + vertical * 3.5 * dt;
    if (v.autoDive) {
      const targetY = l.water - 3.4;
      if (v.y > targetY) ny = Math.max(targetY, v.y - 2.8 * dt);
      else v.autoDive = 0;
    }
    const bottom = getTerrainHeight(v.x, v.z) + 0.15;
    const top = l.water - 0.65;
    v.y = Math.max(bottom, Math.min(top, ny));
  }

  f.x = v.x; f.y = v.y; f.z = v.z; f.vy = 0;
  f.yaw = v.yaw;
  v.collider.x = v.x; v.collider.z = v.z;
  v.mesh.position.set(v.x, v.y, v.z);
  v.mesh.rotation.set(0, v.yaw, -steer * 0.16 * Math.min(1, Math.abs(v.speed) / 10 + 0.3), 'YXZ');
  v.mesh.rotation.order = 'YXZ';
  f.drivenDistance = (f.drivenDistance || 0) + Math.abs(v.speed) * dt;
  if (inp.shoot) fireChocolate(game, f);
}

export function setSpecialCamera(game, h) {
  const v = h.car;
  if (!v || !v.kind) return;
  const back = 9.5;
  const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
  let cx = v.x - fx * back, cz = v.z - fz * back;
  let cy = Math.max(v.y + 4.2, getTerrainHeight(cx, cz) + 1.2);
  const look = new THREE.Vector3(
    v.x + fx * 7,
    v.y + 1.2 + Math.sin(h.pitch || 0) * 12,
    v.z + fz * 7
  );
  if (v.kind === 'sub') {
    const l = v.lake;
    // Look down through the clear water, staying over the open lagoon.
    let best = -Infinity;
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI * 2 / 24;
      const dx = -fx * Math.cos(angle) + fz * Math.sin(angle);
      const dz = -fx * Math.sin(angle) - fz * Math.cos(angle);
      const x = v.x + dx * 6.5, z = v.z + dz * 6.5;
      const d = Math.hypot(x - l.x, z - l.z);
      let score = Math.cos(angle) * 2 - Math.max(0, d - (l.r - 3)) * 4;
      for (const other of game.cars) {
        if (other === v) continue;
        const od = Math.hypot(other.x - x, other.z - z);
        if (od < 5) score -= (5 - od) * 2;
      }
      for (const c of game.world.colliders || []) {
        if (c.type === 'circle' && c.topY > l.water && Math.hypot(c.x - x, c.z - z) < c.r + 1.5) score -= 8;
      }
      if (score > best) { best = score; cx = x; cz = z; }
    }
    cy = Math.max(l.water + 7.5, v.y + 9, getTerrainHeight(cx, cz) + 3);
    look.set(v.x + fx * 1.5, v.y + 1.0 + Math.sin(h.pitch || 0) * 3, v.z + fz * 1.5);
    // Smooth changes when the camera moves around shore obstacles.
    const desired = new THREE.Vector3(cx - v.x, cy - v.y, cz - v.z);
    if (!h.subCameraOffset || h.subCameraVehicle !== v || !v.driver) {
      h.subCameraOffset = desired.clone();
      h.subCameraVehicle = v;
    } else {
      h.subCameraOffset.lerp(desired, Math.min(1, (game.realDt || 0.016) * 5));
    }
    cx = v.x + h.subCameraOffset.x;
    cy = v.y + h.subCameraOffset.y;
    cz = v.z + h.subCameraOffset.z;
  }
  h.camera.position.set(cx, cy, cz);
  h.camera.lookAt(look);
  if (h.wheelRig) h.wheelRig.visible = false;
}

export const CHOCOLATE = {
  id: 'chocolate_missile', name: 'Chocolate Bar Missile', icon: '🍫',
  color: 0x78350f, accent: 0xfbbf24, damage: 55, splash: 3.6,
  elimVerb: 'chocolate-popped', projRadius: 0.65
};

export function fireChocolate(game, f) {
  if (!f || !f.alive || f.dropping || f.duel || game.state !== 'playing') return false;
  if (game.onlineRole === 'guest') {
    if (!game.guestChocoLatch || performance.now() - game.guestChocoLatch > 450) {
      game.guestChocoLatch = performance.now();
      game.online?.send({ type: 'adventure', to: 'host', action: 'chocolate' });
    }
    return true;
  }
  if ((f.chocoCd || 0) > 0) return false;
  f.chocoCd = 0.65;
  const v = f.car;
  const origin = new THREE.Vector3(f.x, f.y + (v ? 1.5 : 1.45), f.z);
  const pitch = v && v.kind ? (f.pitch || 0) : (f.pitch || 0);
  const dir = new THREE.Vector3(-Math.sin(f.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(f.yaw) * Math.cos(pitch)).normalize();

  // Gentle aiming assist toward a target close to the crosshair.
  let target = null, best = 0.94;
  const candidates = [
    ...game.fighters.filter(o => o !== f && o.alive && !o.dropping && !o.duel).map(o => ({ ref: o, monster: false })),
    ...(game.monsters || []).filter(m => m.alive).map(m => ({ ref: m, monster: true }))
  ];
  for (const c of candidates) {
    const o = c.ref;
    const to = new THREE.Vector3(o.x - origin.x, o.y + 1.2 - origin.y, o.z - origin.z);
    const d = to.length();
    if (d > 100 || d < 1) continue;
    const dot = to.normalize().dot(dir);
    if (dot > best) { best = dot; target = c; }
  }
  const start = origin.clone().addScaledVector(dir, v ? 3.4 : 1.5);
  if (v) {
    start.x += Math.cos(f.yaw) * 1.8;
    start.z -= Math.sin(f.yaw) * 1.8;
    start.y += 1.0;
  }
  const mesh = createChocolateBar();
  mesh.position.copy(start);
  mesh.scale.setScalar(1.45);
  game.scene.add(mesh);
  if (!game.chocolates) game.chocolates = [];
  game.chocolates.push({ owner: f, mesh, pos: start, dir, life: 3.5, age: 0, target, trail: 0 });
  f.recoil = 0.6;
  if (f.isHuman) game.sound.shoot('watermelon_bazooka');
  game.chocolateShots = (game.chocolateShots || 0) + 1;
  return true;
}

function burstChocolate(game, p, direct = null, directMonster = null) {
  const { x, y, z } = p.pos;
  game.spawnBurst(x, y, z, 0x78350f, 16);
  game.spawnBurst(x, y, z, 0xfbbf24, 10);
  game.sound.explosion();
  for (const f of game.fighters) {
    if (!f.alive || f.dropping || f === p.owner || f.duel) continue;
    const d = Math.hypot(f.x - x, f.y + 1.2 - y, f.z - z);
    if (f === direct) game.applyDamage(f, CHOCOLATE.damage, p.owner, CHOCOLATE, false);
    else if (d < CHOCOLATE.splash) game.applyDamage(f, Math.round(CHOCOLATE.damage * (1 - d / CHOCOLATE.splash) * 0.7 + 8), p.owner, CHOCOLATE, false);
  }
  for (const m of game.monsters || []) {
    if (!m.alive) continue;
    const d = Math.hypot(m.x - x, m.y + 1.2 - y, m.z - z);
    if (m === directMonster || d < CHOCOLATE.splash) damageMonster(game, m, m === directMonster ? 65 : 35, p.owner);
  }
  game.scene.remove(p.mesh);
}

const bubbleGeo = new THREE.SphereGeometry(0.16, 10, 8);
const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xe0faff, transparent: true, opacity: 0.7, depthWrite: false });

export function updateAdventure(game, dt) {
  const guest = game.onlineRole === 'guest';
  for (const f of game.fighters) {
    if (f.chocoCd > 0) f.chocoCd -= dt;
    if (!guest && !f.alive && f.car) releaseVehicle(f);
  }
  for (const v of game.cars) {
    if (!v.kind) continue;
    for (const r of v.mesh.userData.rotors || []) r.rotation.y += dt * (v.driver || v.occupied ? 28 : 5);
    if (v.mesh.userData.prop) v.mesh.userData.prop.rotation.z += dt * (v.driver || v.occupied ? 18 : 3);
    v.mesh.userData.marker.visible = !(v.driver || v.occupied);
    if (guest) continue;
    if (!v.driver) {
      if (v.kind === 'fly' && v.landing) {
        const lake = lagoonAt(v.x, v.z);
        const floor = lake ? Math.max(getTerrainHeight(v.x, v.z), lake.water) : getTerrainHeight(v.x, v.z);
        v.y = Math.max(floor, v.y - 12 * dt);
        if (v.y <= floor) v.landing = false;
      }
      v.mesh.position.set(v.x, v.y, v.z);
    } else if (v.kind === 'sub' && Math.random() < dt * 12) {
      const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
      mesh.position.set(v.x + Math.sin(v.yaw) * 2.8, v.y + 1.5, v.z + Math.cos(v.yaw) * 2.8);
      game.scene.add(mesh);
      game.bubbles.push({ mesh, life: 1.8, lake: v.lake });
    }
  }
  for (let i = (game.bubbles || []).length - 1; i >= 0; i--) {
    const b = game.bubbles[i];
    b.life -= dt; b.mesh.position.y += dt * 1.5;
    if (b.life <= 0 || b.mesh.position.y > b.lake.water) {
      game.scene.remove(b.mesh); game.bubbles.splice(i, 1);
    }
  }
  if (guest) return;

  for (let i = (game.chocolates || []).length - 1; i >= 0; i--) {
    const p = game.chocolates[i];
    p.life -= dt; p.age += dt;
    if (p.target) {
      const t = p.target.ref;
      if (!t.alive || t.duel) p.target = null;
      else {
        const want = new THREE.Vector3(t.x - p.pos.x, t.y + 1.2 - p.pos.y, t.z - p.pos.z).normalize();
        p.dir.lerp(want, Math.min(1, dt * 5)).normalize();
      }
    }
    const speed = 38;
    const steps = Math.max(1, Math.ceil(speed * dt / 0.8));
    let hit = false, direct = null, directMonster = null;
    for (let s = 0; s < steps && !hit; s++) {
      p.pos.addScaledVector(p.dir, speed * dt / steps);
      for (const f of game.fighters) {
        if (!f.alive || f.dropping || f === p.owner || f.duel) continue;
        if (Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < 1.65 && Math.abs(f.y + 1.25 - p.pos.y) < 1.8) {
          hit = true; direct = f; break;
        }
      }
      if (!hit) for (const m of game.monsters || []) {
        if (m.alive && Math.hypot(m.x - p.pos.x, m.z - p.pos.z) < 1.8 && p.pos.y > m.y - 0.3 && p.pos.y < m.y + 3) {
          hit = true; directMonster = m; break;
        }
      }
      if (!hit && p.age > 0.04 && game.world.hitsObstacle(p.pos.x, p.pos.y, p.pos.z, 0.2)) hit = true;
    }
    p.mesh.position.copy(p.pos);
    p.mesh.lookAt(p.pos.x - p.dir.x, p.pos.y - p.dir.y, p.pos.z - p.dir.z);
    // Object3D.lookAt points the local +Z? Mesh default forward is handled below.
    p.mesh.rotation.order = 'YXZ';
    p.mesh.rotation.set(Math.asin(Math.max(-1, Math.min(1, p.dir.y))), Math.atan2(-p.dir.x, -p.dir.z), Math.sin(p.age * 9) * 0.25, 'YXZ');
    if (hit || p.life <= 0) {
      game.chocolates.splice(i, 1);
      burstChocolate(game, p, direct, directMonster);
    }
  }
}

// Bring an available flying car to the player, or take the player to a lagoon dock.
export function callAdventureVehicle(game, f, kind) {
  if (!f || !f.alive || f.dropping || f.duel || game.state !== 'playing') return false;
  if (f.car) { game.showBanner(f, 'Exit your current vehicle first.', 1.8); return false; }
  const options = game.cars.filter(c => c.kind === kind && !c.driver);
  options.sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z));
  const v = options[0];
  if (!v) { game.showBanner(f, 'No free vehicle of that kind right now.', 1.8); return false; }
  if (kind === 'fly') {
    let p = null;
    for (const [sx, sz] of [[0, 5], [5, 0], [-5, 0], [0, -5], [4, 4], [-4, -4]]) {
      const x = f.x - Math.sin(f.yaw) * sz + Math.cos(f.yaw) * sx;
      const z = f.z - Math.cos(f.yaw) * sz - Math.sin(f.yaw) * sx;
      const q = game.world.findSafeSpawn(x, z, 2);
      if (!lagoonAt(q.x, q.z, 2) && Math.hypot(q.x - f.x, q.z - f.z) < 10 && Math.hypot(q.x - f.x, q.z - f.z) > 2.5) { p = q; break; }
    }
    if (!p) p = game.world.findSafeSpawn(f.x + 4, f.z + 4, 2);
    v.x = p.x; v.z = p.z; v.y = getTerrainHeight(p.x, p.z); v.yaw = f.yaw; v.landing = false;
    v.mesh.position.set(v.x, v.y, v.z); v.mesh.rotation.set(0, v.yaw, 0);
    game.showBanner(f, '✈ Flying car delivered! Press CAR / G to get in.', 2.8);
  } else {
    const l = v.lake;
    const a = Math.atan2(v.z - l.z, v.x - l.x);
    const p = game.world.findSafeSpawn(l.x + Math.cos(a) * (l.r + 2), l.z + Math.sin(a) * (l.r + 2), 1);
    f.x = p.x; f.z = p.z; f.y = getTerrainHeight(p.x, p.z); f.vy = 0;
    f.yaw = Math.atan2(-(v.x - f.x), -(v.z - f.z)); f.pitch = -0.1;
    game.showBanner(f, '🫧 Welcome to ' + l.name + '! Press CAR / G to board the submarine.', 3);
  }
  return true;
}
