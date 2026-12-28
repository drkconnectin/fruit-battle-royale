// 3D Island World, 5 Distinct Biomes, Loot Crates & Zero-Stick Sliding Collision
import * as THREE from '../vendor/three.module.min.js';
import { builtGround } from './building.js';
import { upgradeWorld, updateVisuals } from './visuals.js';

export const ISLAND_RADIUS = 128;
export const PLAYABLE_RADIUS = 118;

// Smooth procedural height map across the 5 biomes
export const LAGOONS = [
  { name: 'Lemonade Lagoon', x: 15, z: 41, r: 15, water: 1.35 },
  { name: 'Berry Blue Lake', x: -90, z: 22, r: 15, water: 0.55 },
  { name: 'Candy Coral Lake', x: 86, z: -54, r: 17, water: 1.65 }
];

export function lagoonAt(x, z, margin = 0) {
  for (const l of LAGOONS) {
    if (Math.hypot(x - l.x, z - l.z) < l.r + margin) return l;
  }
  return null;
}

export function getTerrainHeight(x, z) {
  const base = baseTerrainHeight(x, z);
  for (const l of LAGOONS) {
    const d = Math.hypot(x - l.x, z - l.z);
    if (d < l.r + 5) {
      const rim = l.water + 0.35;
      if (d >= l.r) {
        const t = (d - l.r) / 5;
        const e = t * t * (3 - 2 * t);
        const blended = rim + (base - rim) * e;
        return t < 0.6 ? Math.max(blended, l.water + 0.2) : blended;
      }
      const t = Math.min(1, (l.r - d) / 6);
      const e = t * t * (3 - 2 * t);
      return rim + (l.water - 6.2 - rim) * e;
    }
  }
  return base;
}

function baseTerrainHeight(x, z) {
  const r = Math.hypot(x, z);
  // Central Gummy Plaza is flat and crisp
  if (r < 28) return 1.2;

  // Broccoli Cliffs in the North (z < -34) — smooth terraced hill with walkable ramps
  let cliffs = 0;
  if (z < -26) {
    const t = Math.min(1, (-z - 26) / 36);
    const xMask = Math.max(0, 1 - Math.abs(x) / 78);
    cliffs = t * t * (3 - 2 * t) * 7.5 * xMask;
  }

  // Rolling hills in Berry Woods (west) & Candy Orchard (east)
  const hills =
    Math.sin(x * 0.045) * Math.cos(z * 0.045) * 1.8 +
    Math.sin((x + z) * 0.03) * 1.1;

  // Smooth blend from plaza to outer island
  const plazaBlend = Math.min(1, Math.max(0, (r - 28) / 16));

  // Gentle slope down to Citrus Beach & island shoreline
  const beachSlope = r > 92 ? -Math.min(1, (r - 92) / 34) * 2.2 : 0;
  const southFlatten = z > 42 ? Math.max(0.25, 1 - (z - 42) / 60) : 1;

  return Math.max(-0.4, 1.2 + plazaBlend * (hills * southFlatten + cliffs) + beachSlope);
}

export function getBiomeName(x, z) {
  const lake = lagoonAt(x, z);
  if (lake) return lake.name;
  const r = Math.hypot(x, z);
  if (r < 34) return 'Gummy Plaza';
  if (z > 32 && Math.abs(x) < 75) return 'Citrus Beach';
  if (z < -30 && Math.abs(x) < 75) return 'Broccoli Cliffs';
  if (x < 0) return 'Berry Woods';
  return 'Candy Orchard';
}

function makeCanvasTexture(size, drawFn, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTextures() {
  const checker = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#fff7ed';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#fed7aa';
    const h = s / 2;
    ctx.fillRect(0, 0, h, h);
    ctx.fillRect(h, h, h, h);
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, s - 4, s - 4);
  }, 10);

  const wood = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#92400e';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(0, i * 32, s, 4);
    }
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, s - 6, s - 6);
  }, 1);

  const crate = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#d97706';
    for (let y = 24; y < s; y += 44) ctx.fillRect(14, y, s - 28, 12);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, s - 18, s - 18);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, s - 6, s - 6);
    // Bright star emblem in center
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? 44 : 20;
      const px = s / 2 + Math.cos(ang) * rad;
      const py = s / 2 + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 4;
    ctx.stroke();
  }, 1);

  const stripe = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#f43f5e';
    for (let i = -s; i < s * 2; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 24, 0);
      ctx.lineTo(i + 24 - s, s);
      ctx.lineTo(i - s, s);
      ctx.closePath();
      ctx.fill();
    }
  }, 2);

  return { checker, wood, crate, stripe };
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // { type: 'circle'|'box', x, z, r?, hx?, hz?, topY, label }
    this.crates = [];    // interactive loot crates
    this.jumpPads = [];  // bouncy jelly pads
    this.animatedProps = [];
    this.tex = createTextures();
    this.buildSkyAndLighting();
    this.buildOceanAndTerrain();
    this.buildGummyPlaza();
    this.buildCitrusBeach();
    this.buildBerryWoods();
    this.buildBroccoliCliffs();
    this.buildCandyOrchard();
    this.buildLootCrates();
    try { upgradeWorld(this); } catch (e) { console.warn("visual upgrade skipped", e); }
  }

  addCircleCollider(x, z, r, topY = 99, label = 'prop') {
    this.colliders.push({ type: 'circle', x, z, r, topY, label });
  }

  addBoxCollider(x, z, hx, hz, topY = 99, label = 'wall') {
    this.colliders.push({ type: 'box', x, z, hx, hz, topY, label });
  }

  buildSkyAndLighting() {
    this.scene.background = new THREE.Color(0x5eead4);
    this.scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0042);

    // Sky dome gradient
    const skyGeo = new THREE.SphereGeometry(320, 24, 16);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const sctx = skyCanvas.getContext('2d');
    const grad = sctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#0284c7');
    grad.addColorStop(0.45, '#38bdf8');
    grad.addColorStop(0.75, '#bae6fd');
    grad.addColorStop(1.0, '#fef3c7');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 1024, 512);
    let skySeed = 31;
    const skyRnd = () => ((skySeed = (skySeed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 30; i++) {
      const cx = skyRnd() * 1024, cy = 100 + skyRnd() * 125;
      for (let j = 0; j < 12; j++) {
        const x = cx + (skyRnd() - 0.5) * 110, y = cy + (skyRnd() - 0.5) * 18;
        const rad = 15 + skyRnd() * 30;
        const g = sctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, 'rgba(255,255,255,0.32)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        sctx.fillStyle = g;
        sctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
    this.scene.add(sky);

    // Cartoon sun
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(16, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
    );
    sun.position.set(110, 130, -90);
    this.scene.add(sun);

    // Fluffy stylized cartoon clouds
    const cloudMat = new THREE.MeshToonMaterial({ color: 0xffffff });
    for (let i = 0; i < 16; i++) {
      const cg = new THREE.Group();
      const ang = (i / 16) * Math.PI * 2;
      const dist = 70 + (i % 3) * 42;
      const h = 48 + (i % 4) * 9;
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(5 + (p % 2) * 3, 10, 10), cloudMat);
        puff.position.set((p - 1.5) * 4.5, (p % 2) * 1.8, (p % 3 - 1) * 2.2);
        puff.scale.set(1.2, 0.72, 1.0);
        cg.add(puff);
      }
      cg.position.set(Math.cos(ang) * dist, h, Math.sin(ang) * dist);
      this.scene.add(cg);
      this.animatedProps.push({ mesh: cg, kind: 'cloud', baseAng: ang, dist, h, speed: 0.015 + (i % 3) * 0.005 });
    }

    // Bright cartoon sunlight + hemisphere fill
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x4ade80, 1.05);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfffbeb, 1.65);
    dir.position.set(75, 115, 55);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 10;
    dir.shadow.camera.far = 280;
    const d = 125;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    dir.shadow.bias = -0.0008;
    this.scene.add(dir);
  }

  buildOceanAndTerrain() {
    // Sparkling turquoise ocean
    const oceanGeo = new THREE.CircleGeometry(310, 48);
    const waterTex = makeCanvasTexture(1024, (ctx, s) => {
      ctx.fillStyle = '#16b8d4';
      ctx.fillRect(0, 0, s, s);
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 1500; i++) {
        const x = rnd() * s, y = rnd() * s, len = 12 + rnd() * 65;
        ctx.strokeStyle = rnd() > 0.45 ? 'rgba(220,255,255,0.22)' : 'rgba(0,110,160,0.16)';
        ctx.lineWidth = 1 + rnd() * 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + len * 0.5, y - 5 - rnd() * 8, x + len, y);
        ctx.stroke();
      }
    }, 12);
    const oceanMat = new THREE.MeshStandardMaterial({ color: 0x8de8f2, map: waterTex, roughness: 0.28, metalness: 0.08 });
    this.waterTex = waterTex;
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.65;
    this.scene.add(ocean);

    // Foam ring around island
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(ISLAND_RADIUS - 6, ISLAND_RADIUS + 4, 64),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = -0.45;
    this.scene.add(foam);

    // Vertex-colored 3D terrain mesh
    const segs = 176;
    const size = ISLAND_RADIUS * 2.1;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      let y = getTerrainHeight(x, z);
      if (r > ISLAND_RADIUS) {
        y -= (r - ISLAND_RADIUS) * 0.45;
      }
      pos.setY(i, y);

      // Biome vertex coloring
      if (r > ISLAND_RADIUS - 14 || (z > 40 && Math.abs(x) < 75)) {
        col.setHex(0xfde68a); // Citrus Beach golden sand
      } else if (r < 31) {
        col.setHex(0xfef3c7); // Gummy Plaza base
      } else if (z < -30 && Math.abs(x) < 75) {
        col.setHex(y > 4.2 ? 0x16a34a : 0x22c55e); // Broccoli Cliffs lush green
      } else if (x < 0) {
        col.setHex(0x15803d); // Berry Woods deep emerald
      } else {
        col.setHex(0x86efac); // Candy Orchard bright mint grass
      }
      // Soft transitions between paths and grass
      const pathDist = Math.min(Math.abs(x), Math.abs(z));
      if (pathDist < 6 && r > 28 && r < 105) {
        const edge = Math.max(0, Math.min(1, (6 - pathDist) / 3));
        col.lerp(new THREE.Color(0xfcd34d), 0.55 * edge);
      }
      const lake = lagoonAt(x, z, 3);
      if (lake) {
        const d = Math.hypot(x - lake.x, z - lake.z);
        col.setHex(d < lake.r - 3 ? 0x65b8a8 : 0xf5dfaa);
        if (d < lake.r - 3) col.lerp(new THREE.Color(0xe8d5a3), 0.35 + 0.25 * Math.sin(x * 0.7 + z * 0.4));
      } else {
        const n = Math.sin(x * 0.31 + Math.sin(z * 0.17) * 2) * Math.cos(z * 0.27) * 0.055
          + Math.sin(x * 0.09 + z * 0.13) * 0.07;
        col.offsetHSL(0, 0, n);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const detail = makeCanvasTexture(1024, (ctx, s) => {
      ctx.fillStyle = '#eeeeee';
      ctx.fillRect(0, 0, s, s);
      let seed = 19;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 26000; i++) {
        const v = 190 + Math.floor(rnd() * 65);
        ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.55)';
        ctx.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 2 + rnd() * 5);
      }
    }, 45);
    detail.anisotropy = 4;
    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, bumpMap: detail, bumpScale: 0.18, roughness: 0.94 })
    );
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    this.buildLagoons();

    // Distant decorative snack islands on the horizon
    const islandPositions = [
      [190, -130, 26, 0x4ade80],
      [-200, -110, 32, 0x22c55e],
      [-175, 145, 22, 0xfde047],
      [185, 135, 28, 0xfb923c]
    ];
    for (const [ix, iz, ir, ic] of islandPositions) {
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(ir, ir * 0.65, 10),
        new THREE.MeshToonMaterial({ color: ic })
      );
      m.position.set(ix, ir * 0.15, iz);
      this.scene.add(m);
    }
  }

  buildLagoons() {
    for (const l of LAGOONS) {
      const water = new THREE.Mesh(
        new THREE.CircleGeometry(l.r - 0.15, 64),
        new THREE.MeshStandardMaterial({
          color: 0x38c8e8, map: this.waterTex, transparent: true, opacity: 0.43,
          roughness: 0.18, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide
        })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(l.x, l.water, l.z);
      water.renderOrder = 2;
      this.scene.add(water);
      l.mesh = water;

      for (let i = 0; i < 22; i++) {
        const a = i * 2.399;
        const d = l.r * (0.35 + 0.5 * ((i * 7) % 22) / 22);
        const x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d;
        const color = [0xfb7185, 0xfbbf24, 0xa78bfa, 0x34d399][i % 4];
        const coral = new THREE.Group();
        coral.position.set(x, getTerrainHeight(x, z), z);
        const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
        for (let k = 0; k < 3; k++) {
          const h = 0.7 + ((i + k) % 4) * 0.28;
          const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, h, 4, 8), m);
          stem.position.set((k - 1) * 0.3, h / 2, 0);
          stem.rotation.z = (k - 1) * -0.35;
          coral.add(stem);
        }
        this.scene.add(coral);
      }

      const inward = Math.atan2(-l.z, -l.x);
      const dx = Math.cos(inward), dz = Math.sin(inward);
      l.dock = { x: l.x + dx * (l.r + 2.5), z: l.z + dz * (l.r + 2.5) };
      const dock = new THREE.Group();
      dock.position.set(l.x + dx * (l.r - 1), l.water + 0.25, l.z + dz * (l.r - 1));
      dock.rotation.y = Math.atan2(dx, dz);
      for (let i = 0; i < 12; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.58), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xb77945 : 0xc98d55, roughness: 0.85 }));
        plank.position.z = -3.5 + i * 0.64;
        plank.receiveShadow = true;
        dock.add(plank);
      }
      for (const sx of [-1.5, 1.5]) for (const sz of [-3.4, 3.4]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.4, 10), new THREE.MeshStandardMaterial({ color: 0x8b5a36 }));
        post.position.set(sx, -0.3, sz);
        dock.add(post);
      }
      this.scene.add(dock);

      for (let i = 0; i < 9; i++) {
        const a = inward + 1.2 + i * 0.42;
        const d = l.r - 2.2 - (i % 3) * 0.6;
        const pad = new THREE.Mesh(new THREE.CircleGeometry(0.65 + (i % 2) * 0.25, 18, 0.2, 5.8), new THREE.MeshStandardMaterial({ color: 0x4ade80, side: THREE.DoubleSide }));
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(l.x + Math.cos(a) * d, l.water + 0.04, l.z + Math.sin(a) * d);
        this.scene.add(pad);
        if (i % 2 === 0) {
          const flower = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf9a8d4 }));
          flower.scale.y = 0.55;
          flower.position.copy(pad.position); flower.position.y += 0.12;
          this.scene.add(flower);
        }
      }
    }
    this.buildMeadowDetails();
  }

  buildMeadowDetails() {
    // Instanced flowers and soft grass tufts add detail without many draw calls.
    let seed = 101;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const count = 1400;
    const grass = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.16, 0.65, 5),
      new THREE.MeshStandardMaterial({ color: 0x65a843, roughness: 1 }), count);
    const flowers = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.16, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }), count);
    const dummy = new THREE.Object3D();
    const palette = [0xfff7ed, 0xf9a8d4, 0xfde047, 0xc4b5fd, 0xffffff];
    let n = 0;
    for (let i = 0; i < count * 3 && n < count; i++) {
      const a = rnd() * Math.PI * 2, r = 30 + Math.sqrt(rnd()) * 82;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (lagoonAt(x, z, 4) || Math.abs(x) < 5 || Math.abs(z) < 5) continue;
      if (z > 42 && Math.abs(x) < 75) continue;
      const y = getTerrainHeight(x, z);
      const sc = 0.6 + rnd() * 1.1;
      dummy.position.set(x, y + 0.22 * sc, z);
      dummy.rotation.set(0, rnd() * 6.28, (rnd() - 0.5) * 0.3);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      grass.setMatrixAt(n, dummy.matrix);
      dummy.position.set(x + 0.35, y + 0.32, z + 0.15);
      dummy.scale.setScalar(n % 3 === 0 ? 1 : 0.001);
      dummy.updateMatrix();
      flowers.setMatrixAt(n, dummy.matrix);
      flowers.setColorAt(n, new THREE.Color(palette[n % palette.length]));
      n++;
    }
    grass.count = n; flowers.count = n;
    grass.instanceMatrix.needsUpdate = true;
    flowers.instanceMatrix.needsUpdate = true;
    this.scene.add(grass, flowers);
  }

  buildGummyPlaza() {
    // Checkered plaza disc
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 29, 0.3, 36),
      new THREE.MeshToonMaterial({ map: this.tex.checker })
    );
    plaza.position.set(0, 1.15, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Giant Central Gummy Fountain
    const fBase = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 7.0, 1.6, 16),
      new THREE.MeshToonMaterial({ color: 0xf472b6 })
    );
    fBase.position.set(0, 2.0, 0);
    fBase.castShadow = true;
    fBase.receiveShadow = true;
    this.scene.add(fBase);
    this.addCircleCollider(0, 0, 6.8, 2.8, 'fountain');

    const waterPool = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.5, 0.25, 16),
      new THREE.MeshToonMaterial({ color: 0x38bdf8 })
    );
    waterPool.position.set(0, 2.75, 0);
    this.scene.add(waterPool);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 2.2, 5.5, 12),
      new THREE.MeshToonMaterial({ color: 0xfb7185 })
    );
    spire.position.set(0, 5.2, 0);
    spire.castShadow = true;
    this.scene.add(spire);

    // Giant rotating candy star atop the fountain
    const starTop = new THREE.Mesh(
      new THREE.OctahedronGeometry(2.1, 0),
      new THREE.MeshToonMaterial({ color: 0xfacc15 })
    );
    starTop.position.set(0, 9.4, 0);
    this.scene.add(starTop);
    this.animatedProps.push({ mesh: starTop, kind: 'spin', speed: 1.4 });

    // 4 Open-Archway Candy Pavilions around the plaza (walkable cover!)
    const pavColors = [0xf43f5e, 0x38bdf8, 0xa855f7, 0x22c55e];
    const pavCoords = [
      [18, 18], [-18, 18], [-18, -18], [18, -18]
    ];
    pavCoords.forEach(([px, pz], idx) => {
      const y = getTerrainHeight(px, pz);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(6.8, 3.6, 4),
        new THREE.MeshToonMaterial({ color: pavColors[idx] })
      );
      roof.position.set(px, y + 6.6, pz);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      this.scene.add(roof);

      const offsets = [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]];
      for (const [ox, oz] of offsets) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.65, 5.0, 10),
          new THREE.MeshToonMaterial({ map: this.tex.stripe })
        );
        col.position.set(px + ox, y + 2.5, pz + oz);
        col.castShadow = true;
        this.scene.add(col);
        this.addCircleCollider(px + ox, pz + oz, 0.72, y + 5.2, 'pillar');
      }
    });

    // 4 Bouncy Jelly Jump Pads around the plaza & biomes
    const padCoords = [[12, 0], [-12, 0], [0, -44], [52, 8]];
    for (const [jx, jz] of padCoords) {
      const jy = getTerrainHeight(jx, jz);
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(2.3, 2.6, 0.55, 16),
        new THREE.MeshToonMaterial({ color: 0xec4899, emissive: 0x831843, emissiveIntensity: 0.35 })
      );
      pad.position.set(jx, jy + 0.25, jz);
      this.scene.add(pad);
      this.jumpPads.push({ x: jx, z: jz, y: jy, r: 2.5, mesh: pad });
    }
  }

  buildWalkableHut(x, z, wallColor, roofColor, label = 'hut') {
    const y = getTerrainHeight(x, z);
    const w = 9.0, d = 8.0, h = 4.6, t = 0.75;
    const wallMat = new THREE.MeshToonMaterial({ color: wallColor });
    const roofMat = new THREE.MeshToonMaterial({ color: roofColor });

    // Back wall
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wallMat);
    back.position.set(x, y + h / 2, z - d / 2);
    back.castShadow = true;
    back.receiveShadow = true;
    this.scene.add(back);
    this.addBoxCollider(x, z - d / 2, w / 2, t / 2, y + h, label);

    // Left wall
    const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), wallMat);
    left.position.set(x - w / 2, y + h / 2, z);
    left.castShadow = true;
    this.scene.add(left);
    this.addBoxCollider(x - w / 2, z, t / 2, d / 2, y + h, label);

    // Right wall
    const right = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), wallMat);
    right.position.set(x + w / 2, y + h / 2, z);
    right.castShadow = true;
    this.scene.add(right);
    this.addBoxCollider(x + w / 2, z, t / 2, d / 2, y + h, label);

    // Front wall with wide 3.8-unit open doorway in center
    const sideW = (w - 3.8) / 2;
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, t), wallMat);
    fLeft.position.set(x - w / 2 + sideW / 2, y + h / 2, z + d / 2);
    fLeft.castShadow = true;
    this.scene.add(fLeft);
    this.addBoxCollider(x - w / 2 + sideW / 2, z + d / 2, sideW / 2, t / 2, y + h, label);

    const fRight = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, t), wallMat);
    fRight.position.set(x + w / 2 - sideW / 2, y + h / 2, z + d / 2);
    fRight.castShadow = true;
    this.scene.add(fRight);
    this.addBoxCollider(x + w / 2 - sideW / 2, z + d / 2, sideW / 2, t / 2, y + h, label);

    // Pitched cartoon roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.6, 3.8, 4), roofMat);
    roof.position.set(x, y + h + 1.8, z);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.scene.add(roof);
  }

  buildCitrusBeach() {
    // Tiki Juice Huts (walkable!)
    this.buildWalkableHut(-22, 64, 0xfef08a, 0xf97316, 'citrus-hut');
    this.buildWalkableHut(26, 68, 0xfed7aa, 0xea580c, 'citrus-hut');

    // Giant Citrus Beach Umbrellas
    const umbCoords = [[-42, 74, 0xf97316], [-6, 86, 0xfacc15], [14, 88, 0xec4899], [46, 72, 0x22c55e]];
    for (const [ux, uz, uc] of umbCoords) {
      const uy = getTerrainHeight(ux, uz);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.35, 6.2, 8),
        new THREE.MeshToonMaterial({ color: 0xfef3c7 })
      );
      pole.position.set(ux, uy + 3.1, uz);
      this.scene.add(pole);
      this.addCircleCollider(ux, uz, 0.55, uy + 6.2, 'umbrella');

      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(5.2, 2.0, 10),
        new THREE.MeshToonMaterial({ color: uc })
      );
      cap.position.set(ux, uy + 6.2, uz);
      cap.castShadow = true;
      this.scene.add(cap);
    }

    // Palm Trees along Citrus Beach
    const palms = [[-54, 62], [-34, 84], [-14, 52], [6, 76], [36, 84], [56, 58], [0, 96]];
    for (const [px, pz] of palms) {
      const py = getTerrainHeight(px, pz);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.8, 9.5, 8),
        new THREE.MeshToonMaterial({ color: 0xb45309 })
      );
      trunk.position.set(px, py + 4.7, pz);
      trunk.castShadow = true;
      this.scene.add(trunk);
      this.addCircleCollider(px, pz, 0.9, py + 9.5, 'palm-tree');

      for (let f = 0; f < 6; f++) {
        const ang = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(
          new THREE.ConeGeometry(1.4, 5.2, 5),
          new THREE.MeshToonMaterial({ color: 0x22c55e })
        );
        frond.position.set(px + Math.cos(ang) * 2.2, py + 9.3, pz + Math.sin(ang) * 2.2);
        frond.rotation.z = Math.PI / 2 - 0.35;
        frond.rotation.y = -ang;
        frond.castShadow = true;
        this.scene.add(frond);
      }
    }
  }

  buildBerryWoods() {
    // Forest Log Cabins
    this.buildWalkableHut(-62, -14, 0xd97706, 0x7e22ce, 'berry-cabin');
    this.buildWalkableHut(-56, 28, 0xb45309, 0xdb2777, 'berry-cabin');

    // Cartoon Berry Pine Trees & Giant Berry Bushes
    const trees = [
      [-42, -32], [-58, -40], [-78, -24], [-86, 4], [-74, 34],
      [-46, 12], [-42, -8], [-68, 8], [-92, -18], [-82, 46]
    ];
    for (const [tx, tz] of trees) {
      const ty = getTerrainHeight(tx, tz);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.9, 4.0, 8),
        new THREE.MeshToonMaterial({ color: 0x78350f })
      );
      trunk.position.set(tx, ty + 2.0, tz);
      trunk.castShadow = true;
      this.scene.add(trunk);
      this.addCircleCollider(tx, tz, 1.05, ty + 8, 'berry-tree');

      const leaf1 = new THREE.Mesh(
        new THREE.ConeGeometry(4.0, 5.6, 8),
        new THREE.MeshToonMaterial({ color: 0x16a34a })
      );
      leaf1.position.set(tx, ty + 5.8, tz);
      leaf1.castShadow = true;
      this.scene.add(leaf1);

      const leaf2 = new THREE.Mesh(
        new THREE.ConeGeometry(2.8, 4.5, 8),
        new THREE.MeshToonMaterial({ color: 0x22c55e })
      );
      leaf2.position.set(tx, ty + 8.8, tz);
      leaf2.castShadow = true;
      this.scene.add(leaf2);

      // Giant colorful berries hanging on tree
      const berry = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 10, 10),
        new THREE.MeshToonMaterial({ color: (tx + tz) % 2 === 0 ? 0x6366f1 : 0xec4899 })
      );
      berry.position.set(tx + 2.2, ty + 4.4, tz + 1.0);
      this.scene.add(berry);
    }
  }

  buildBroccoliCliffs() {
    // Watchtower Platform on the northern high ground
    const wx = 0, wz = -72;
    const wy = getTerrainHeight(wx, wz);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(11, 2.2, 11),
      new THREE.MeshToonMaterial({ map: this.tex.wood })
    );
    base.position.set(wx, wy + 1.1, wz);
    base.receiveShadow = true;
    this.scene.add(base);

    // Giant Broccoli Trees!
    const brocs = [[-28, -56], [-16, -84], [24, -58], [38, -74], [-42, -72], [12, -92]];
    for (const [bx, bz] of brocs) {
      const by = getTerrainHeight(bx, bz);
      const stalk = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.5, 6.2, 10),
        new THREE.MeshToonMaterial({ color: 0x86efac })
      );
      stalk.position.set(bx, by + 3.1, bz);
      stalk.castShadow = true;
      this.scene.add(stalk);
      this.addCircleCollider(bx, bz, 1.6, by + 10, 'broccoli-tree');

      const crownMat = new THREE.MeshToonMaterial({ color: 0x15803d });
      const puffs = [[0, 7.6, 0, 3.6], [2.2, 6.6, 1.1, 2.4], [-2.1, 6.8, -1.0, 2.5], [0.4, 6.5, -2.2, 2.3]];
      for (const [ox, oy, oz, rad] of puffs) {
        const p = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), crownMat);
        p.position.set(bx + ox, by + oy, bz + oz);
        p.castShadow = true;
        this.scene.add(p);
      }
    }

    // Cover boulders on the cliffs
    const rocks = [[-14, -46], [16, -48], [-22, -70], [22, -78]];
    for (const [rx, rz] of rocks) {
      const ry = getTerrainHeight(rx, rz);
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.3, 0),
        new THREE.MeshToonMaterial({ color: 0x94a3b8 })
      );
      rock.position.set(rx, ry + 1.4, rz);
      rock.scale.set(1.2, 0.85, 1.0);
      rock.castShadow = true;
      this.scene.add(rock);
      this.addCircleCollider(rx, rz, 2.4, ry + 2.6, 'cliff-rock');
    }
  }

  buildCandyOrchard() {
    // Orchard Barn Hut
    this.buildWalkableHut(64, -10, 0xfbcfe8, 0xe11d48, 'orchard-hut');
    this.buildWalkableHut(56, 32, 0xe0e7ff, 0x7c3aed, 'orchard-hut');

    // Giant Lollipop Trees
    const lollis = [
      [44, -34, 0xf43f5e], [74, -36, 0x38bdf8], [86, -4, 0xa855f7],
      [82, 26, 0xfacc15], [46, 16, 0xec4899], [70, 52, 0x22c55e], [94, -26, 0xfb923c]
    ];
    for (const [lx, lz, lc] of lollis) {
      const ly = getTerrainHeight(lx, lz);
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.48, 7.6, 8),
        new THREE.MeshToonMaterial({ color: 0xffffff })
      );
      stick.position.set(lx, ly + 3.8, lz);
      stick.castShadow = true;
      this.scene.add(stick);
      this.addCircleCollider(lx, lz, 0.72, ly + 8, 'lollipop-tree');

      const candy = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.2, 1.3, 18),
        new THREE.MeshToonMaterial({ color: lc })
      );
      candy.rotation.x = Math.PI / 2;
      candy.position.set(lx, ly + 8.6, lz);
      candy.castShadow = true;
      this.scene.add(candy);

      const swirl = new THREE.Mesh(
        new THREE.TorusGeometry(1.7, 0.32, 8, 18),
        new THREE.MeshToonMaterial({ color: 0xffffff })
      );
      swirl.position.set(lx, ly + 8.6, lz + 0.68);
      this.scene.add(swirl);
    }
  }

  buildLootCrates() {
    // 24 well-spaced interactive in-match Loot Crates across all 5 biomes
    const spots = [
      [0, 14], [14, 0], [-14, 0], [0, -14],
      [22, 22], [-22, -22], [-22, 22], [22, -22],
      [-22, 64], [26, 68], [0, 74], [-38, 56],
      [-62, -14], [-56, 28], [-46, -20], [-74, 14],
      [0, -72], [-24, -62], [24, -64], [0, -48],
      [64, -10], [56, 32], [48, -20], [74, 14]
    ];

    spots.forEach(([cx, cz], idx) => {
      const safe = this.findSafeSpawn(cx, cz, 1.6);
      const cy = getTerrainHeight(safe.x, safe.z);
      const group = new THREE.Group();
      group.position.set(safe.x, cy, safe.z);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 1.6, 1.9),
        new THREE.MeshToonMaterial({ map: this.tex.crate })
      );
      box.position.y = 0.8;
      box.castShadow = true;
      box.receiveShadow = true;
      group.add(box);

      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(2.05, 0.35, 2.05),
        new THREE.MeshToonMaterial({ color: 0xfef08a })
      );
      lid.position.y = 1.68;
      group.add(lid);

      // Glowing beacon beam so crates are exciting & easy to spot from across the island
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.45, 7.5, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.34, side: THREE.DoubleSide })
      );
      beam.position.y = 4.6;
      group.add(beam);

      this.scene.add(group);
      const collider = { type: 'box', x: safe.x, z: safe.z, hx: 1.0, hz: 1.0, topY: cy + 1.8, label: 'loot-crate' };
      this.colliders.push(collider);

      this.crates.push({
        id: idx,
        x: safe.x,
        y: cy,
        z: safe.z,
        opened: false,
        group,
        lid,
        beam,
        collider
      });
    });
  }

  resetCrates() {
    for (const c of this.crates) {
      c.opened = false;
      c.lid.position.set(0, 1.68, 0);
      c.lid.rotation.set(0, 0, 0);
      c.beam.visible = true;
    }
  }

  openCrate(crate) {
    if (crate.opened) return false;
    crate.opened = true;
    crate.lid.position.set(0, 2.35, -0.85);
    crate.lid.rotation.x = -1.1;
    crate.beam.visible = false;
    return true;
  }

  update(dt, time) {
    updateVisuals(this, time);
    if (this.waterTex) {
      this.waterTex.offset.x = (time * 0.012) % 1;
      this.waterTex.offset.y = (time * 0.008) % 1;
    }
    for (const p of this.animatedProps) {
      if (p.kind === 'spin') {
        p.mesh.rotation.y += dt * p.speed;
        p.mesh.position.y += Math.sin(time * 2.4) * dt * 0.35;
      } else if (p.kind === 'cloud') {
        const ang = p.baseAng + time * p.speed;
        p.mesh.position.set(Math.cos(ang) * p.dist, p.h, Math.sin(ang) * p.dist);
      }
    }
    for (const c of this.crates) {
      if (!c.opened) {
        c.beam.rotation.y = time * 1.4;
      }
    }
  }

  // Verify a spawn coordinate does not overlap any solid collider
  findSafeSpawn(x, z, radius = 1.2) {
    let sx = x, sz = z;
    for (let attempt = 0; attempt < 24; attempt++) {
      let ok = true;
      for (const c of this.colliders) {
        if (c.type === 'circle') {
          if (Math.hypot(sx - c.x, sz - c.z) < c.r + radius + 0.35) { ok = false; break; }
        } else {
          const dx = Math.max(Math.abs(sx - c.x) - c.hx, 0);
          const dz = Math.max(Math.abs(sz - c.z) - c.hz, 0);
          if (Math.hypot(dx, dz) < radius + 0.35) { ok = false; break; }
        }
      }
      if (ok && lagoonAt(sx, sz, 1)) ok = false;
      if (ok && Math.hypot(sx, sz) < PLAYABLE_RADIUS - 4) return { x: sx, z: sz };
      const ang = attempt * 1.1;
      const dist = 2.2 + attempt * 0.85;
      sx = x + Math.cos(ang) * dist;
      sz = z + Math.sin(ang) * dist;
    }
    return { x: 0, z: 16 };
  }

  // Zero-stick sliding collision resolution with step-up, tangent sliding, and unstick
  moveWithSlidingCollision(entity, dx, dz, radius = 0.85) {
    const stepUpMax = 0.72;
    let x = entity.x + dx;
    let z = entity.z + dz;
    let groundY = getTerrainHeight(x, z);
    let slid = false;
    let hitLabel = null;

    // 4-iteration MTV depenetration so corners & multiple obstacles always slide smoothly
    for (let iter = 0; iter < 4; iter++) {
      let pushed = false;
      for (const c of this.colliders) {
        if (c.built && entity.y + 2 < c.bottomY) continue;
        // Allow stepping onto or jumping over low obstacles
        if (entity.y >= c.topY - stepUpMax) {
          // If player is above obstacle footprint, support standing on it
          const inside = c.type === 'circle'
            ? Math.hypot(x - c.x, z - c.z) < c.r + radius * 0.55
            : (Math.abs(x - c.x) < c.hx + radius * 0.55 && Math.abs(z - c.z) < c.hz + radius * 0.55);
          if (inside && c.topY > groundY) groundY = c.topY;
          continue;
        }

        if (c.type === 'circle') {
          const vx = x - c.x;
          const vz = z - c.z;
          const dist = Math.hypot(vx, vz);
          const minDist = c.r + radius;
          if (dist < minDist) {
            const nx = dist > 0.0001 ? vx / dist : 1;
            const nz = dist > 0.0001 ? vz / dist : 0;
            const pen = minDist - dist + 0.004;
            x += nx * pen;
            z += nz * pen;
            pushed = true;
            slid = true;
            hitLabel = c.label;
          }
        } else {
          // Circle vs AABB minimum translation vector
          const closestX = Math.max(c.x - c.hx, Math.min(x, c.x + c.hx));
          const closestZ = Math.max(c.z - c.hz, Math.min(z, c.z + c.hz));
          const vx = x - closestX;
          const vz = z - closestZ;
          const distSq = vx * vx + vz * vz;
          if (distSq < radius * radius) {
            if (distSq > 0.00001) {
              const dist = Math.sqrt(distSq);
              const pen = radius - dist + 0.004;
              x += (vx / dist) * pen;
              z += (vz / dist) * pen;
            } else {
              // Deep inside box (emergency unstick along shortest axis)
              const px = c.hx + radius - Math.abs(x - c.x);
              const pz = c.hz + radius - Math.abs(z - c.z);
              if (px < pz) x += (x >= c.x ? px : -px);
              else z += (z >= c.z ? pz : -pz);
            }
            pushed = true;
            slid = true;
            hitLabel = c.label;
          }
        }
      }

      // Smooth circular island edge slide (never traps player at water's edge)
      const r = Math.hypot(x, z);
      if (r > PLAYABLE_RADIUS) {
        const scale = PLAYABLE_RADIUS / r;
        x *= scale;
        z *= scale;
        pushed = true;
        slid = true;
        hitLabel = 'map-edge';
      }

      if (!pushed) break;
    }

    const built = builtGround(this, entity, x, z);
    if (built > groundY) groundY = built;

    entity.x = x;
    entity.z = z;
    return { groundY, slid, hitLabel };
  }

  // Ray/point hit check for projectiles against world obstacles
  hitsObstacle(x, y, z, r = 0.25) {
    if (y <= getTerrainHeight(x, z) + 0.05) return true;
    for (const c of this.colliders) {
      if (y > c.topY) continue;
      if (c.built && y < c.bottomY) continue;
      if (c.type === 'circle') {
        if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true;
      } else {
        if (Math.abs(x - c.x) < c.hx + r && Math.abs(z - c.z) < c.hz + r) return true;
      }
    }
    return false;
  }
}
