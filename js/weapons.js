// Distinct Fruit & Candy Arsenal for Fruit Royale FPS
import * as THREE from '../vendor/three.module.min.js';

export const WEAPONS = [
  {
    id: 'grape_popper',
    name: 'Grape Popper',
    shortName: 'GRAPE',
    role: 'Rapid SMG',
    icon: '🍇',
    color: 0x9333ea,
    accent: 0xd8b4fe,
    damage: 16,
    fireRate: 0.14,
    speed: 78,
    pellets: 1,
    spread: 0.025,
    maxAmmo: 28,
    splash: 0,
    gravity: 2.5,
    bounces: 0,
    boomerang: false,
    projRadius: 0.24,
    tier: 1,
    elimVerb: 'popped'
  },
  {
    id: 'watermelon_bazooka',
    name: 'Watermelon Bazooka',
    shortName: 'MELON',
    role: 'Splash Launcher',
    icon: '🍉',
    color: 0x16a34a,
    accent: 0xef4444,
    damage: 48,
    fireRate: 0.92,
    speed: 44,
    pellets: 1,
    spread: 0.01,
    maxAmmo: 6,
    splash: 6.2,
    gravity: 6.0,
    bounces: 0,
    boomerang: false,
    projRadius: 0.48,
    tier: 3,
    elimVerb: 'splashed'
  },
  {
    id: 'chili_burst',
    name: 'Chili Burst',
    shortName: 'CHILI',
    role: 'Triple Scatter',
    icon: '🌶️',
    color: 0xef4444,
    accent: 0xfacc15,
    damage: 15,
    fireRate: 0.52,
    speed: 62,
    pellets: 4,
    spread: 0.095,
    maxAmmo: 12,
    splash: 0,
    gravity: 1.5,
    bounces: 0,
    boomerang: false,
    projRadius: 0.22,
    tier: 2,
    elimVerb: 'spiced'
  },
  {
    id: 'jawbreaker_sniper',
    name: 'Jawbreaker Sniper',
    shortName: 'SNIPER',
    role: 'Precision Longshot',
    icon: '🍬',
    color: 0x06b6d4,
    accent: 0xf472b6,
    damage: 58,
    fireRate: 0.88,
    speed: 130,
    pellets: 1,
    spread: 0.002,
    maxAmmo: 8,
    splash: 0,
    gravity: 0.4,
    bounces: 0,
    boomerang: false,
    projRadius: 0.26,
    tier: 3,
    elimVerb: 'sniped'
  },
  {
    id: 'banana_boomerang',
    name: 'Banana Boomerang',
    shortName: 'BANANA',
    role: 'Curving Returner',
    icon: '🍌',
    color: 0xfacc15,
    accent: 0xfef08a,
    damage: 30,
    fireRate: 0.58,
    speed: 48,
    pellets: 1,
    spread: 0.01,
    maxAmmo: 10,
    splash: 0,
    gravity: 0,
    bounces: 0,
    boomerang: true,
    projRadius: 0.36,
    tier: 2,
    elimVerb: 'slipped'
  },
  {
    id: 'gummy_grenade',
    name: 'Gummy Grenade',
    shortName: 'GUMMY',
    role: 'Bouncing Lobber',
    icon: '🧸',
    color: 0xf43f5e,
    accent: 0x38bdf8,
    damage: 42,
    fireRate: 0.72,
    speed: 34,
    pellets: 1,
    spread: 0.02,
    maxAmmo: 8,
    splash: 5.5,
    gravity: 22.0,
    bounces: 2,
    boomerang: false,
    projRadius: 0.36,
    tier: 2,
    elimVerb: 'gummied'
  }
];

export const WEAPON_MAP = Object.fromEntries(WEAPONS.map(w => [w.id, w]));

// Build expressive cartoon 3D first-person weapon viewmodel attached to player camera
export function createWeaponViewModel(weaponId) {
  const w = WEAPON_MAP[weaponId] || WEAPONS[0];
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshToonMaterial({ color: w.color });
  const accentMat = new THREE.MeshToonMaterial({ color: w.accent });
  const darkMat = new THREE.MeshToonMaterial({ color: 0x1e293b });
  const shineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.2 });

  if (weaponId === 'watermelon_bazooka') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.95, 14), bodyMat);
    tube.rotation.x = Math.PI / 2;
    group.add(tube);
    const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), accentMat);
    muzzle.position.z = -0.47;
    group.add(muzzle);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.16, 14), accentMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.z = -0.1;
    group.add(stripe);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.1), darkMat);
    grip.position.set(0, -0.16, 0.15);
    group.add(grip);
  } else if (weaponId === 'jawbreaker_sniper') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.05, 12), bodyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.18;
    group.add(barrel);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.45), accentMat);
    body.position.set(0, -0.04, 0.12);
    group.add(body);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 10), darkMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.11, 0.05);
    group.add(scope);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 10), shineMat);
    lens.position.set(0, 0.11, -0.125);
    lens.rotation.y = Math.PI;
    group.add(lens);
  } else if (weaponId === 'banana_boomerang') {
    const curve = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 10, 18, Math.PI * 0.85), bodyMat);
    curve.rotation.set(0.3, 0.5, 0.6);
    curve.position.set(0, 0.02, -0.15);
    group.add(curve);
    const tip1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), darkMat);
    tip1.position.set(0.18, 0.14, -0.12);
    group.add(tip1);
  } else if (weaponId === 'gummy_grenade') {
    const launcher = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.52, 12), darkMat);
    launcher.rotation.x = Math.PI / 2;
    launcher.position.z = -0.12;
    group.add(launcher);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12), bodyMat);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, -0.03, 0.06);
    group.add(drum);
    const gummy = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), accentMat);
    gummy.position.set(0, 0.05, -0.35);
    group.add(gummy);
  } else if (weaponId === 'chili_burst') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.17, 0.56), bodyMat);
    body.position.z = -0.06;
    group.add(body);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10), accentMat);
    tank.position.set(0, 0.13, 0.02);
    group.add(tank);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 10), accentMat);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.44;
    group.add(tip);
  } else {
    // Grape Popper
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.16, 0.54), bodyMat);
    body.position.z = -0.04;
    group.add(body);
    const hopper = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), accentMat);
    hopper.position.set(0, 0.14, 0.02);
    group.add(hopper);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 10), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.38;
    group.add(barrel);
  }

  // Cartoon gloved hand holding the blaster
  const glove = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 10),
    new THREE.MeshToonMaterial({ color: 0xfef3c7 })
  );
  glove.position.set(0, -0.14, 0.14);
  glove.scale.set(1, 0.9, 1.2);
  group.add(glove);

  return group;
}
