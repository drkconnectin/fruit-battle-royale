// Fruit Royale — First-Person Split-Screen 3D Battle Royale
// Created for docbeatz
import * as THREE from '../vendor/three.module.min.js';
import { World, getTerrainHeight, getBiomeName, PLAYABLE_RADIUS } from './world.js';
import { WEAPONS, WEAPON_MAP, createWeaponViewModel } from './weapons.js';
import { SNACK_ROSTER, createSnackFighter, animateSnackFighter } from './characters.js';
import { SoundFX } from './audio.js';
import { Progression, COSTUMES, GLIDERS, xpForLevel } from './gamification.js';
import {
  BASE_FOV, ZOOM_FOV, PUBLIC_GAME_URL, MISSIONS,
  spawnCars, clearCars, nearestCar, toggleCar, driveCar, updateIdleCars,
  spawnMonsters, clearMonsters, updateMonsters, projectileHitsMonster, damageMonster,
  startRoamState, updateRoam, clearRoam, addHeat,
  OnlineRoom, onlineParam, makeRoomCode, cleanTrashTalk, speak, createRecognizer
} from './features.js';

import { spawnAdventureVehicles, clearAdventure, updateAdventure, setSpecialCamera, createChocolateBar, releaseVehicle, fireChocolate, callAdventureVehicle } from './adventure.js';
import { Duels } from './duels.js';
import { Building } from './building.js';
import { AdventureUI } from './adventure-ui.js';
import { LAGOONS } from './world.js';

const GRAVITY = 28;
const JUMP_VEL = 11.8;
const PLAYER_EYE_HEIGHT = 1.68;
const PLAYER_SPEED = 14.2;
const DROP_SPEED = 10.5;
const COMBO_WINDOW = 6.5;

const BOT_NAMES = [
  'Zesty Ziggy', 'Peachy Pete', 'Kiwi Kid', 'Mango Max',
  'Limo Lou', 'Plum Pop', 'Tangerine Tim', 'Cantaloupe Cal',
  'Guava Gus', 'Cherry Chip'
];

// Compute normalized viewport rectangles (top-left origin for CSS, converted to bottom-left for WebGL)
function getPaneLayout(count) {
  if (count <= 1) return [{ x: 0, y: 0, w: 1, h: 1 }];
  if (count === 2) {
    return [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 }
    ];
  }
  if (count === 3) {
    return [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 }
    ];
  }
  if (count === 4) {
    return [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }
    ];
  }
  if (count === 5) {
    return [
      { x: 0, y: 0, w: 1 / 3, h: 0.5 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 0.5 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }
    ];
  }
  // 6 players: 3 x 2 grid
  return [
    { x: 0, y: 0, w: 1 / 3, h: 0.5 },
    { x: 1 / 3, y: 0, w: 1 / 3, h: 0.5 },
    { x: 2 / 3, y: 0, w: 1 / 3, h: 0.5 },
    { x: 0, y: 0.5, w: 1 / 3, h: 0.5 },
    { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
    { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 }
  ];
}

class FruitRoyaleGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.hudLayer = document.getElementById('hud-layer');
    this.feedEl = document.getElementById('elim-feed');
    this.lobbyEl = document.getElementById('lobby-screen');
    this.summaryEl = document.getElementById('summary-screen');
    this.wardrobeEl = document.getElementById('wardrobe-modal');

    this.sound = new SoundFX();
    this.prog = new Progression();
    this.state = 'lobby'; // 'lobby' | 'playing' | 'summary'
    this.playerCount = 2;
    this.matchTime = 0;
    this.stormRadius = PLAYABLE_RADIUS + 8;
    this.stormTargetRadius = 18;
    this.stormDuration = 145; // crisp ~2.5 min action round

    this.keys = new Set();
    this.mouseDown = false;
    this.pointerLocked = false;
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.dragging = false;
    this.lastMouse = { x: 0, y: 0 };

    this.fighters = [];
    this.humans = [];
    this.remotes = [];
    this.projectiles = [];
    this.particles = [];
    this.paneEls = [];
    this.elimFeed = [];
    this.phoneHost = null;
    this.cars = [];
    this.monsters = [];
    this.sugarGlobs = [];
    this.remotes = [];
    this.mode = 'royale'; // 'royale' | 'roam'
    this.rightMouseDown = false;
    this.touchZoom = new Set();
    this.online = null;
    this.onlineRole = null;
    this.onlineGuests = new Map();
    this.guestFighterId = null;
    this.trashTalkOn = true;
    this.talkLog = [];

    this.initThree();
    this.initInput();
    this.initPhoneBridge();
    this.initUI();
    this.refreshLobbyGamification();
    this.duels = new Duels(this);
    this.building = new Building(this);
    this.adventureUI = new AdventureUI(this);
    this.initOnlineAndSocial();
    this.adventureUI.addLobbyButtons();

    this.lastTime = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);

    // Expose inspection & test handle
    window.__FRUIT_ROYALE__ = {
      getState: () => ({
        state: this.state,
        playerCount: this.playerCount,
        cameraMode: 'first-person',
        matchTime: this.matchTime,
        stormRadius: this.stormRadius,
        aliveCount: this.fighters.filter(f => f.alive).length,
        weaponsCount: WEAPONS.length,
        weapons: WEAPONS.map(w => w.name),
        cratesTotal: this.world.crates.length,
        cratesOpened: this.world.crates.filter(c => c.opened).length,
        humans: this.humans.map(h => ({
          id: h.id,
          name: h.name,
          x: +h.x.toFixed(2),
          y: +h.y.toFixed(2),
          z: +h.z.toFixed(2),
          yaw: +h.yaw.toFixed(2),
          pitch: +h.pitch.toFixed(2),
          hp: h.hp,
          shield: h.shield,
          dropping: h.dropping,
          alive: h.alive,
          weapon: WEAPON_MAP[h.weaponId]?.name,
          ammo: h.ammo,
          elims: h.elims,
          cratesOpened: h.cratesOpened,
          combo: h.combo,
          biome: getBiomeName(h.x, h.z),
          cameraPos: {
            x: +h.camera.position.x.toFixed(2),
            y: +h.camera.position.y.toFixed(2),
            z: +h.camera.position.z.toFixed(2)
          }
        }))
      }),
      startMatch: (count = this.playerCount) => {
        this.setPlayerCount(count);
        this.startMatch();
      },
      landAllHumans: () => {
        for (const h of this.humans) {
          h.dropping = false;
          const safe = this.world.findSafeSpawn(h.x, h.z, 1.1);
          h.x = safe.x;
          h.z = safe.z;
          h.y = getTerrainHeight(h.x, h.z);
          h.vy = 0;
          h.pitch = 0;
          h.bannerTimer = 0;
        }
      },
      teleportHuman: (idx, x, z, yaw = 0) => {
        const h = this.humans[idx];
        if (!h) return;
        h.dropping = false;
        h.x = x;
        h.z = z;
        h.y = getTerrainHeight(x, z);
        h.vy = 0;
        h.yaw = yaw;
        h.pitch = 0;
      },
      getColliders: () => this.world.colliders,
      getCrates: () => this.world.crates.map(c => ({ id: c.id, x: c.x, y: c.y, z: c.z, opened: c.opened })),
      stepMoveHuman: (idx, dx, dz) => {
        const h = this.humans[idx];
        if (!h) return null;
        return this.world.moveWithSlidingCollision(h, dx, dz, 0.85);
      },
      openNearestCrate: (idx = 0) => {
        const h = this.humans[idx];
        if (!h) return false;
        return this.tryOpenNearbyCrate(h, 6.0);
      },
      fireHuman: (idx = 0) => {
        const h = this.humans[idx];
        if (!h) return false;
        h.fireCd = 0;
        this.fireWeapon(h);
        return true;
      },
      getExtras: () => ({
        mode: this.mode,
        playerCount: this.playerCount,
        humans: this.humans.length,
        fovs: this.humans.map(h => +h.camera.fov.toFixed(1)),
        zoom: this.humans.map(h => +(h.zoomT || 0).toFixed(2)),
        cars: this.cars.map(c => ({ id: c.id, name: c.name, x: +c.x.toFixed(2), z: +c.z.toFixed(2), yaw: +c.yaw.toFixed(2), speed: +c.speed.toFixed(2), driver: c.driver ? c.driver.id : null })),
        monsters: this.monsters.map(m => ({ id: m.id, name: m.name, x: +m.x.toFixed(2), z: +m.z.toFixed(2), alive: m.alive, hp: m.hp, vomiting: m.vomiting > 0, vomitCount: m.vomitCount, speed: +(m.lastSpeed || 0).toFixed(2) })),
        sugarGlobs: this.sugarGlobs.length,
        sugarHits: this.sugarHits || 0,
        inCar: this.humans.map(h => h.car ? h.car.id : null),
        driven: this.humans.map(h => +(h.drivenDistance || 0).toFixed(1)),
        wanted: this.humans.map(h => h.wanted || 0),
        missions: this.humans.map(h => ({ index: h.mission || 0, title: MISSIONS[(h.mission || 0) % MISSIONS.length].title, done: h.missionsDone || 0, progress: h.missionProgress || 0, target: h.missionTarget })),
        remotes: this.remotes.map(r => ({ id: r.id, x: +r.x.toFixed(2), z: +r.z.toFixed(2), alive: r.alive })),
        online: this.online ? { role: this.onlineRole, code: this.online.code, guests: this.onlineGuests.size, relay: !!(this.online.relay && this.online.relay.ok) } : null,
        guestFighterId: this.guestFighterId,
        talkLog: this.talkLog.slice(-5),
        trashTalkOn: this.trashTalkOn
      }),
      setMode: (m) => { this.mode = m === 'roam' ? 'roam' : 'royale'; },
      toggleCarHuman: (idx = 0) => toggleCar(this, this.humans[idx]),
      monsterVomitNow: (idx = 0) => { const m = this.monsters[idx]; if (m) m.vomitCd = 0; },
      placeMonsterNear: (mIdx, hIdx, dist = 10) => {
        const m = this.monsters[mIdx], h = this.humans[hIdx];
        if (!m || !h) return null;
        const safe = this.world.findSafeSpawn(h.x - Math.sin(h.yaw) * dist, h.z - Math.cos(h.yaw) * dist, 1.4);
        m.x = safe.x; m.z = safe.z; m.y = getTerrainHeight(safe.x, safe.z); m.vomitCd = 0.3;
        return { x: m.x, z: m.z };
      },
      placeCarNear: (cIdx, hIdx, dist = 4) => {
        const c = this.cars[cIdx], h = this.humans[hIdx];
        if (!c || !h) return null;
        const safe = this.world.findSafeSpawn(h.x - Math.sin(h.yaw) * dist, h.z - Math.cos(h.yaw) * dist, 2.4);
        c.x = safe.x; c.z = safe.z; c.y = getTerrainHeight(safe.x, safe.z); c.collider.x = c.x; c.collider.z = c.z;
        return { x: c.x, z: c.z };
      },
      giveWeapon: (idx, weaponId) => {
        const h = this.humans[idx];
        if (!h || !WEAPON_MAP[weaponId]) return;
        if (!h.inventory.includes(weaponId)) h.inventory.push(weaponId);
        this.equipWeapon(h, weaponId);
      }
    };
    window.__FRUIT_ROYALE__.adventure = {
      game: this,
      duels: this.duels,
      building: this.building,
      ui: this.adventureUI
    };
  }

  initThree() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.world = new World(this.scene);

    // Lobby flyover camera
    this.lobbyCamera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 460);

    // Shrinking Sour Cloud (Storm Wall)
    const stormGeo = new THREE.CylinderGeometry(1, 1, 80, 48, 1, true);
    const stormMat = new THREE.MeshBasicMaterial({
      color: 0xa3e635,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.stormMesh = new THREE.Mesh(stormGeo, stormMat);
    this.stormMesh.position.y = 32;
    this.stormMesh.visible = false;
    this.scene.add(this.stormMesh);

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.lobbyCamera.aspect = w / h;
    this.lobbyCamera.updateProjectionMatrix();
  }

  initInput() {
    window.addEventListener('keydown', e => {
      this.sound.unlock();
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
        if (this.state === 'playing') e.preventDefault();
      }
      if (this.state === 'playing') {
        // Weapon switching hotkeys for P1 (1-6 or Tab) and P2 (BracketRight)
        if (e.code.startsWith('Digit') && this.humans[0]) {
          const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
          if (idx >= 0 && idx < this.humans[0].inventory.length) {
            this.equipWeapon(this.humans[0], this.humans[0].inventory[idx]);
          }
        }
        if (e.code === 'Tab' && this.humans[0]) this.cycleWeapon(this.humans[0]);
        if (e.code === 'BracketRight' && this.humans[1]) this.cycleWeapon(this.humans[1]);
        if (e.code === 'KeyR' && this.humans[0]) this.tryOpenNearbyCrate(this.humans[0]);
        if (e.code === 'Quote' && this.humans[1]) this.tryOpenNearbyCrate(this.humans[1]);
        if (e.code === 'KeyH' && this.humans[0]) this.useHealingSnack(this.humans[0]);
      }
    });

    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.rightMouseDown = false;
      this.touchZoom.clear();
      this.dragging = false;
    });

    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    this.canvas.addEventListener('mousedown', e => {
      this.sound.unlock();
      if (this.state !== 'playing') return;
      if (e.button === 2) { this.rightMouseDown = true; return; }
      if (e.button === 0) {
        this.mouseDown = true;
        this.dragging = true;
        this.lastMouse = { x: e.clientX, y: e.clientY };
      }
    });

    window.addEventListener('mouseup', e => {
      this.mouseDown = false;
      this.dragging = false;
      if (!e || e.button === 2 || e.button === undefined) this.rightMouseDown = false;
    });
    window.addEventListener('keydown', e => {
      if (this.state !== 'playing' || e.repeat) return;
      if (e.code === 'KeyG' && this.onlineRole === 'guest') {
        this.online?.send({ type: 'adventure', to: 'host', action: 'car' });
        return;
      }
      if (e.code === 'KeyG' && this.humans[0]) toggleCar(this, this.humans[0]);
      if (e.code === 'Semicolon' && this.humans[1]) toggleCar(this, this.humans[1]);
    });

    window.addEventListener('mousemove', e => {
      if (this.state !== 'playing') return;
      if (document.pointerLockElement === this.canvas) {
        this.mouseDeltaX += e.movementX;
        this.mouseDeltaY += e.movementY;
      } else if (this.dragging) {
        this.mouseDeltaX += e.clientX - this.lastMouse.x;
        this.mouseDeltaY += e.clientY - this.lastMouse.y;
        this.lastMouse = { x: e.clientX, y: e.clientY };
      }
    });

    this.canvas.addEventListener('dblclick', () => {
      if (this.state === 'playing' && this.canvas.requestPointerLock) {
        try { this.canvas.requestPointerLock(); } catch {}
      }
    });
  }

  initPhoneBridge() {
    if (!window.PhoneBridge) return;
    const mode = window.PhoneBridge.isControllerMode();
    if (mode.active) {
      document.body.classList.add('controller-only');
      const root = document.getElementById('phone-controller-root');
      root.hidden = false;
      window.PhoneBridge.mountController(root, mode.roomCode);
      return;
    }

    const qrBox = document.getElementById('qr-code-box');
    const codeEl = document.getElementById('room-code-text');
    const urlEl = document.getElementById('join-url-text');
    const statusEl = document.getElementById('phone-players-list');

    this.phoneHost = window.PhoneBridge.createHost({
      onPlayersChange: (players, status) => {
        if (!statusEl) return;
        if (players.length === 0) {
          statusEl.textContent = status === 'ready'
            ? 'Ready — scan QR with any phone to join as a wireless controller'
            : 'Connecting wireless bridge…';
        } else {
          statusEl.textContent = players.map(p => 'P' + (p.slot + 1) + ': ' + p.name).join(' · ');
          if (players.length > this.playerCount && this.state === 'lobby') {
            this.setPlayerCount(Math.min(6, Math.max(2, players.length)));
          }
        }
      }
    });

    if (codeEl) codeEl.textContent = this.phoneHost.roomCode;
    if (urlEl) urlEl.textContent = this.phoneHost.joinUrl;
    if (qrBox) {
      try { window.PhoneBridge.renderQRCode(qrBox, this.phoneHost.joinUrl); } catch {}
    }
  }

  initUI() {
    document.querySelectorAll('[data-pcount]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.setPlayerCount(parseInt(btn.dataset.pcount, 10));
      });
    });

    document.getElementById('btn-drop-in')?.addEventListener('click', () => {
      this.sound.unlock();
      this.startMatch();
    });

    document.getElementById('btn-rematch')?.addEventListener('click', () => {
      this.sound.unlock();
      this.startMatch();
    });

    document.getElementById('btn-back-lobby')?.addEventListener('click', () => {
      this.showLobby();
    });

    document.getElementById('btn-claim-streak')?.addEventListener('click', () => {
      this.sound.unlock();
      const res = this.prog.claimDailyStreak();
      if (res) {
        this.sound.crateOpen();
        this.refreshLobbyGamification();
      }
    });

    document.getElementById('btn-open-wardrobe')?.addEventListener('click', () => {
      this.renderWardrobe();
      this.wardrobeEl.hidden = false;
    });

    document.getElementById('btn-close-wardrobe')?.addEventListener('click', () => {
      this.wardrobeEl.hidden = true;
      this.refreshLobbyGamification();
    });

    document.getElementById('btn-mute')?.addEventListener('click', e => {
      this.sound.muted = !this.sound.muted;
      e.target.textContent = this.sound.muted ? '🔇 Muted' : '🔊 Sound On';
    });
  }

  setPlayerCount(n) {
    this.playerCount = Math.max(1, Math.min(6, n));
    document.querySelectorAll('[data-pcount]').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.dataset.pcount, 10) === this.playerCount);
    });
  }

  refreshLobbyGamification() {
    const d = this.prog.data;
    const nextXp = xpForLevel(d.level);
    const pct = Math.min(100, Math.round((d.xp / nextXp) * 100));

    const el = id => document.getElementById(id);
    if (el('stat-level')) el('stat-level').textContent = 'LVL ' + d.level;
    if (el('stat-xp-text')) el('stat-xp-text').textContent = d.xp + ' / ' + nextXp + ' XP';
    if (el('stat-xp-fill')) el('stat-xp-fill').style.width = pct + '%';
    if (el('stat-stars')) el('stat-stars').textContent = '★ ' + d.stars;

    // Daily Challenge
    const ch = this.prog.getDailyChallenge();
    if (el('daily-title')) el('daily-title').textContent = ch.title + ' — ' + ch.desc;
    if (el('daily-progress')) {
      el('daily-progress').textContent = d.dailyClaimed
        ? 'COMPLETED! (+' + ch.rewardXp + ' XP · +' + ch.rewardStars + '★)'
        : d.dailyProgress + ' / ' + ch.target + ' · Reward: +' + ch.rewardXp + ' XP, ' + ch.rewardStars + '★';
    }
    if (el('daily-fill')) {
      el('daily-fill').style.width = Math.min(100, Math.round((d.dailyProgress / ch.target) * 100)) + '%';
    }

    // Daily Streak
    if (el('streak-days')) el('streak-days').textContent = 'Day ' + d.streakDays + ' / 7 Streak';
    const claimBtn = el('btn-claim-streak');
    if (claimBtn) {
      const can = this.prog.canClaimDailyStreak();
      claimBtn.disabled = !can;
      claimBtn.textContent = can ? '🎁 Claim Day ' + d.streakDays + ' Bonus' : '✅ Claimed Today';
    }

    // Personal Bests
    const b = d.bests;
    if (el('bests-text')) {
      el('bests-text').textContent =
        'Wins: ' + b.totalWins +
        ' · Best Elims: ' + b.mostElims +
        ' · Best Combo: ' + b.bestCombo + 'x' +
        ' · Crates: ' + b.totalCrates +
        (b.fastestWinSec ? ' · Fastest Win: ' + b.fastestWinSec + 's' : '');
    }
  }

  renderWardrobe() {
    const costGrid = document.getElementById('costume-list');
    const glideGrid = document.getElementById('glider-list');
    if (!costGrid || !glideGrid) return;

    costGrid.innerHTML = COSTUMES.map(c => {
      const unlocked = this.prog.isCostumeUnlocked(c.id);
      const equipped = this.prog.data.equippedCostume === c.id;
      const btnLabel = equipped ? 'Equipped ✓' : unlocked ? 'Equip' : (c.sandboxPrice ? 'Unlock Free (Sandbox)' : 'Lvl ' + c.unlockLevel);
      const disabled = !unlocked && !c.sandboxPrice;
      return '<div class="cos-card ' + (equipped ? 'equipped' : '') + '">' +
        '<div class="cos-icon">' + c.icon + '</div>' +
        '<div class="cos-name">' + c.name + '</div>' +
        '<div class="cos-desc">' + c.desc + '</div>' +
        (c.sandboxPrice ? '<div class="cos-badge">' + c.sandboxPrice + '</div>' : '') +
        '<button class="cos-btn" data-cos="' + c.id + '"' + (disabled ? ' disabled' : '') + '>' + btnLabel + '</button>' +
      '</div>';
    }).join('');

    glideGrid.innerHTML = GLIDERS.map(g => {
      const unlocked = this.prog.isGliderUnlocked(g.id);
      const equipped = this.prog.data.equippedGlider === g.id;
      return '<div class="cos-card ' + (equipped ? 'equipped' : '') + '">' +
        '<div class="cos-icon">' + g.icon + '</div>' +
        '<div class="cos-name">' + g.name + '</div>' +
        '<div class="cos-desc">Level ' + g.unlockLevel + ' Glider</div>' +
        '<button class="cos-btn" data-glider="' + g.id + '"' + (!unlocked ? ' disabled' : '') + '>' +
          (equipped ? 'Equipped ✓' : unlocked ? 'Equip' : 'Lvl ' + g.unlockLevel) +
        '</button>' +
      '</div>';
    }).join('');

    costGrid.querySelectorAll('[data-cos]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.cos;
        const item = COSTUMES.find(x => x.id === id);
        if (item?.sandboxPrice && !this.prog.isCostumeUnlocked(id)) {
          this.prog.unlockSandboxItem(id);
          this.sound.crateOpen();
        } else {
          this.prog.equipCostume(id);
        }
        this.renderWardrobe();
      });
    });

    glideGrid.querySelectorAll('[data-glider]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.prog.equipGlider(btn.dataset.glider);
        this.renderWardrobe();
      });
    });
  }

  clearMatchEntities() {
    this.duels?.clear();
    this.building?.clear();
    this.adventureUI?.clear();
    clearAdventure(this);
    if (this.world) {
      clearCars(this);
      clearMonsters(this);
      clearRoam(this);
    }
    for (const f of this.fighters) {
      this.scene.remove(f.rig.root);
      if (f.camera) this.scene.remove(f.camera);
    }
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    this.fighters = [];
    this.humans = [];
    this.projectiles = [];
    this.particles = [];
    this.elimFeed = [];
    this.feedEl.innerHTML = '';
    this.hudLayer.innerHTML = '';
    this.paneEls = [];
  }

  showLobby() {
    this.clearMatchEntities();
    this.state = 'lobby';
    this.stormMesh.visible = false;
    this.lobbyEl.hidden = false;
    this.summaryEl.hidden = true;
    this.refreshLobbyGamification();
  }

  startMatch() {
    this.clearMatchEntities();
    this.world.resetCrates();
    this.state = 'playing';
    this.matchTime = 0;
    this.stormRadius = PLAYABLE_RADIUS + 8;
    this.stormMesh.visible = true;
    this.lobbyEl.hidden = true;
    this.summaryEl.hidden = true;
    this.wardrobeEl.hidden = true;

    const totalFighters = Math.max(10, this.playerCount + 6);
    const costume = this.prog.data.equippedCostume;
    const glider = this.prog.data.equippedGlider;

    // Spawn Human Players in Sky Drop above different biomes
    const layout = getPaneLayout(this.playerCount);
    for (let i = 0; i < this.playerCount; i++) {
      const roster = SNACK_ROSTER[i % SNACK_ROSTER.length];
      const ang = (i / this.playerCount) * Math.PI * 2 + 0.35;
      const dist = 24 + (i % 2) * 14;
      const safe = this.world.findSafeSpawn(Math.cos(ang) * dist, Math.sin(ang) * dist, 1.2);
      const rig = createSnackFighter(roster, costume, glider, i);
      this.scene.add(rig.root);

      const cam = new THREE.PerspectiveCamera(74, 1, 0.12, 420);
      cam.rotation.order = 'YXZ';
      this.scene.add(cam);

      // Viewmodel container attached to player's first-person camera
      const vmRoot = new THREE.Group();
      vmRoot.position.set(0.36, -0.30, -0.58);
      cam.add(vmRoot);

      // Sleek curved citrus glider canopy rim at top edge of FP view during sky-drop
      const fpGlider = new THREE.Group();
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.045, 8, 20, Math.PI * 0.7),
        new THREE.MeshToonMaterial({ color: 0xfb923c })
      );
      rim.rotation.z = Math.PI * 0.15;
      rim.position.set(0, 0.32, -0.95);
      fpGlider.add(rim);
      cam.add(fpGlider);

      const wheelRig = new THREE.Group();
      const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 8, 20), new THREE.MeshToonMaterial({ color: 0x7c2d12 }));
      wheelRig.add(wheelRing);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.03), new THREE.MeshToonMaterial({ color: 0xfde68a }));
      wheelRig.add(spoke);
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 0.3), new THREE.MeshToonMaterial({ color: 0xf9a8d4 }));
      dash.position.set(0, -0.2, -0.12);
      wheelRig.add(dash);
      wheelRig.position.set(-0.22, -0.40, -0.80);
      wheelRig.rotation.x = -0.35;
      wheelRig.visible = false;
      cam.add(wheelRig);

      const fighter = {
        id: 'P' + (i + 1),
        slot: i,
        isHuman: true,
        name: 'P' + (i + 1) + ' ' + roster.name,
        roster,
        rig,
        camera: cam,
        vmRoot,
        vmMesh: null,
        fpGlider,
        x: safe.x,
        y: getTerrainHeight(safe.x, safe.z) + 34, // Start in Sky Drop!
        z: safe.z,
        vy: 0,
        yaw: Math.atan2(safe.x, safe.z), // face inward toward Gummy Plaza
        pitch: -0.22,
        hp: 100,
        maxHp: 100,
        shield: 50,
        maxShield: 100,
        alive: true,
        dropping: true,
        weaponId: 'grape_popper',
        inventory: ['grape_popper'],
        ammo: WEAPON_MAP.grape_popper.maxAmmo,
        fireCd: 0,
        recoil: 0,
        bobPhase: 0,
        hitFlash: 0,
        hitMarkerTimer: 0,
        hitMarkerCrit: false,
        shake: 0,
        elims: 0,
        cratesOpened: 0,
        combo: 0,
        maxCombo: 0,
        comboTimer: 0,
        touchCrateTimer: 0,
        bannerText: 'SKY DROP! Steer your landing!',
        wheelRig,
        bannerTimer: 3.2
      };

      this.equipWeapon(fighter, 'grape_popper');
      this.fighters.push(fighter);
      this.humans.push(fighter);
      this.createPaneHUD(fighter, layout[i]);
    }

    // Spawn Bot Snack Fighters to populate all 5 biomes
    const botCount = totalFighters - this.playerCount;
    for (let b = 0; b < botCount; b++) {
      const roster = SNACK_ROSTER[(b + 2) % SNACK_ROSTER.length];
      const ang = (b / botCount) * Math.PI * 2 + 0.7;
      const dist = 36 + (b % 3) * 20;
      const safe = this.world.findSafeSpawn(Math.cos(ang) * dist, Math.sin(ang) * dist, 1.2);
      const rig = createSnackFighter(roster, COSTUMES[b % 5].id, GLIDERS[b % 4].id);
      this.scene.add(rig.root);

      const startWeap = WEAPONS[b % WEAPONS.length].id;
      const bot = {
        id: 'B' + b,
        slot: -1,
        isHuman: false,
        name: BOT_NAMES[b % BOT_NAMES.length],
        roster,
        rig,
        x: safe.x,
        y: getTerrainHeight(safe.x, safe.z) + 28 + (b % 3) * 4,
        z: safe.z,
        vy: 0,
        yaw: Math.random() * Math.PI * 2,
        pitch: 0,
        hp: 85,
        maxHp: 85,
        shield: 25,
        maxShield: 100,
        alive: true,
        dropping: true,
        weaponId: startWeap,
        inventory: [startWeap],
        ammo: WEAPON_MAP[startWeap].maxAmmo,
        fireCd: 0.6 + Math.random() * 0.8,
        hitFlash: 0,
        elims: 0,
        cratesOpened: 0,
        combo: 0,
        maxCombo: 0,
        comboTimer: 0,
        aiTimer: 0,
        aiDirX: 0,
        aiDirZ: 0
      };
      this.fighters.push(bot);
    }

    spawnCars(this);
    spawnAdventureVehicles(this);
    this.building?.start();
    spawnMonsters(this);
    if (this.mode === 'roam') this.stormMesh.visible = false;

    if (this.onlineRole === 'host') {
      let k = 0;
      for (const [gid, g] of this.onlineGuests) {
        const rf = this.createRemoteFighter(gid, g.name, k++);
        g.fighterId = rf.id;
      }
      this.online.send({ type: 'start', to: 'all', mode: this.mode, ids: [...this.onlineGuests].map(([gid, g]) => ({ gid, fid: g.fighterId })) });
    }
    if (this.mode === 'roam') startRoamState(this);
  }

  createRemoteFighter(gid, name, k) {
    const roster = SNACK_ROSTER[(k + 3) % SNACK_ROSTER.length];
    const base = this.humans[0] || { x: 0, z: 20 };
    const safe = this.world.findSafeSpawn(base.x + 4 + k * 3, base.z + 3, 1.2);
    const rig = createSnackFighter(roster, COSTUMES[k % 5].id, GLIDERS[k % 4].id);
    this.scene.add(rig.root);
    const cam = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.12, 420);
    cam.rotation.order = 'YXZ';
    this.scene.add(cam);
    const rf = {
      id: 'R' + gid, gid, slot: -1, isHuman: true, isRemote: true, remoteInput: null,
      name: (name || 'Online Guest').slice(0, 16),
      roster, rig, camera: cam, vmRoot: null, fpGlider: null,
      x: safe.x, y: getTerrainHeight(safe.x, safe.z), z: safe.z, vy: 0,
      yaw: Math.atan2(safe.x, safe.z), pitch: 0,
      hp: 100, maxHp: 100, shield: 50, maxShield: 100, alive: true, dropping: false,
      weaponId: 'grape_popper', inventory: ['grape_popper'], ammo: 28,
      fireCd: 0, recoil: 0, bobPhase: 0, hitFlash: 0, hitMarkerTimer: 0, shake: 0,
      elims: 0, cratesOpened: 0, combo: 0, maxCombo: 0, comboTimer: 0, touchCrateTimer: 0,
      bannerText: '', bannerTimer: 0, carLatch: false
    };
    this.fighters.push(rf);
    this.remotes.push(rf);
    return rf;
  }

  createPaneHUD(fighter, rect) {
    const pane = document.createElement('div');
    pane.className = 'pane-hud' + (this.playerCount >= 5 ? ' compact' : '');
    pane.style.left = (rect.x * 100) + '%';
    pane.style.top = (rect.y * 100) + '%';
    pane.style.width = (rect.w * 100) + '%';
    pane.style.height = (rect.h * 100) + '%';

    pane.innerHTML =
      '<div class="pane-top">' +
        '<div class="pane-pill pname">' + fighter.name + '</div>' +
        '<div class="pane-pill pbiome">Gummy Plaza</div>' +
        '<div class="pane-pill palive">Alive: 10 · ⏱ 2:25</div>' +
      '</div>' +
      '<div class="pane-crosshair"><span class="ch-dot"></span><span class="ch-hit">✕</span></div>' +
      '<div class="pane-banner"></div>' +
      '<div class="pane-combo"></div>' +
      '<div class="pane-crate-prompt" hidden>Press R / OPEN — Loot Crate!</div>' +
      '<canvas class="pane-minimap" width="96" height="96"></canvas>' +
      '<div class="pane-bottom">' +
        '<div class="bars">' +
          '<div class="bar shield"><div class="fill" style="width:50%"></div><span>🛡 50</span></div>' +
          '<div class="bar hp"><div class="fill" style="width:100%"></div><span>❤ 100</span></div>' +
        '</div>' +
        '<div class="weapon-box">' +
          '<div class="w-name">🍇 Grape Popper</div>' +
          '<div class="w-ammo">28 / 28 · Elims: 0</div>' +
        '</div>' +
      '</div>' +
      '<div class="pane-ko" hidden>JUICED! Watching Island…</div>' +
      '<div class="pane-zoom-tag" hidden>🔍 ZOOM</div>' +
      '<div class="pane-wanted"></div>' +
      '<div class="pane-mission" hidden></div>' +
      '<div class="pane-touch">' +
        '<button type="button" class="pt-btn pt-zoom">🔍 ZOOM</button>' +
        '<button type="button" class="pt-btn pt-car">🚗 CAR</button>' +
      '</div>';

    this.hudLayer.appendChild(pane);
    const refs = {
      root: pane,
      biome: pane.querySelector('.pbiome'),
      alive: pane.querySelector('.palive'),
      hit: pane.querySelector('.ch-hit'),
      banner: pane.querySelector('.pane-banner'),
      combo: pane.querySelector('.pane-combo'),
      cratePrompt: pane.querySelector('.pane-crate-prompt'),
      minimap: pane.querySelector('.pane-minimap'),
      minimapCtx: pane.querySelector('.pane-minimap').getContext('2d'),
      shieldFill: pane.querySelector('.bar.shield .fill'),
      shieldText: pane.querySelector('.bar.shield span'),
      hpFill: pane.querySelector('.bar.hp .fill'),
      hpText: pane.querySelector('.bar.hp span'),
      wName: pane.querySelector('.w-name'),
      wAmmo: pane.querySelector('.w-ammo'),
      ko: pane.querySelector('.pane-ko'),
      zoomTag: pane.querySelector('.pane-zoom-tag'),
      wanted: pane.querySelector('.pane-wanted'),
      mission: pane.querySelector('.pane-mission'),
      zoomBtn: pane.querySelector('.pt-zoom'),
      carBtn: pane.querySelector('.pt-car')
    };
    const slot = fighter.slot;
    const zb = refs.zoomBtn;
    zb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.touchZoom.add(slot); zb.classList.add('on'); });
    const zup = () => { this.touchZoom.delete(slot); zb.classList.remove('on'); };
    zb.addEventListener('pointerup', zup); zb.addEventListener('pointercancel', zup); zb.addEventListener('pointerleave', zup);
    refs.carBtn.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (this.state === 'playing' && fighter.alive) toggleCar(this, fighter);
    });
    fighter.hud = refs;
    this.paneEls.push(refs);
    this.adventureUI?.attach(fighter);
  }

  equipWeapon(fighter, weaponId) {
    const w = WEAPON_MAP[weaponId];
    if (!w) return;
    fighter.weaponId = weaponId;
    fighter.ammo = w.maxAmmo;
    if (fighter.isHuman && fighter.vmRoot) {
      if (fighter.vmMesh) fighter.vmRoot.remove(fighter.vmMesh);
      fighter.vmMesh = createWeaponViewModel(weaponId);
      fighter.vmRoot.add(fighter.vmMesh);
    }
  }

  cycleWeapon(fighter) {
    if (fighter.inventory.length <= 1) return;
    const idx = fighter.inventory.indexOf(fighter.weaponId);
    const next = fighter.inventory[(idx + 1) % fighter.inventory.length];
    this.equipWeapon(fighter, next);
  }

  useHealingSnack(fighter) {
    if (!fighter.alive) return;
    if (fighter.hp < fighter.maxHp) {
      fighter.hp = Math.min(fighter.maxHp, fighter.hp + 35);
      this.sound.heal();
      this.showBanner(fighter, '🧃 Berry Juice +35 HP!');
    }
  }

  showBanner(fighter, text, dur = 2.1) {
    if (!fighter.isHuman) return;
    fighter.bannerText = text;
    fighter.bannerTimer = dur;
  }

  pushFeed(text) {
    this.elimFeed.unshift({ text, t: 5.5 });
    if (this.elimFeed.length > 4) this.elimFeed.pop();
    this.feedEl.innerHTML = this.elimFeed.map(e => '<div class="feed-item">' + e.text + '</div>').join('');
  }

  readHumanInput(fighter) {
    let moveX = 0, moveZ = 0, lookX = 0, lookY = 0;
    let jump = false, shoot = false, interact = false;
    const i = fighter.slot;

    // Keyboard P1
    if (i === 0) {
      if (this.keys.has('KeyW')) moveZ += 1;
      if (this.keys.has('KeyS')) moveZ -= 1;
      if (this.keys.has('KeyA')) moveX -= 1;
      if (this.keys.has('KeyD')) moveX += 1;
      if (this.keys.has('KeyQ')) lookX -= 1;
      if (this.keys.has('KeyE')) lookX += 1;
      if (this.keys.has('Space')) jump = true;
      if (this.keys.has('KeyF') || this.mouseDown) shoot = true;
      if (this.keys.has('KeyR')) interact = true;
      lookX += this.mouseDeltaX * 0.08;
      lookY += this.mouseDeltaY * 0.08;
    }
    // Keyboard P2
    if (i === 1) {
      if (this.keys.has('ArrowUp')) moveZ += 1;
      if (this.keys.has('ArrowDown')) moveZ -= 1;
      if (this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('ArrowRight')) moveX += 1;
      if (this.keys.has('KeyN') || this.keys.has('Comma')) lookX -= 1;
      if (this.keys.has('KeyM') || this.keys.has('Period')) lookX += 1;
      if (this.keys.has('ShiftRight')) jump = true;
      if (this.keys.has('Enter') || this.keys.has('Slash')) shoot = true;
      if (this.keys.has('Quote')) interact = true;
    }

    // Bluetooth / USB Gamepad support
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads[i];
    if (gp) {
      if (Math.abs(gp.axes[0]) > 0.14) moveX += gp.axes[0];
      if (Math.abs(gp.axes[1]) > 0.14) moveZ -= gp.axes[1];
      if (Math.abs(gp.axes[2]) > 0.14) lookX += gp.axes[2] * 1.4;
      if (Math.abs(gp.axes[3]) > 0.14) lookY += gp.axes[3] * 1.1;
      if (gp.buttons[0]?.pressed) jump = true;
      if (gp.buttons[7]?.pressed || gp.buttons[5]?.pressed) shoot = true;
      if (gp.buttons[2]?.pressed) interact = true;
    }

    // QR Phone Controller input
    const ph = this.phoneHost?.getInput(i);
    if (ph && ph.connected) {
      moveX += ph.mx || 0;
      moveZ -= ph.my || 0;
      lookX += (ph.ax || 0) * 1.5;
      lookY += (ph.ay || 0) * 1.1;
      if (ph.jump) jump = true;
      if (ph.shoot) shoot = true;
      if (ph.use) interact = true;
    }

    let zoom = false, carBtn = false;
    if (i === 0) {
      if (this.keys.has('KeyC') || this.keys.has('ShiftLeft') || this.rightMouseDown) zoom = true;
    }
    if (i === 1) {
      if (this.keys.has('KeyK') || this.keys.has('ControlRight')) zoom = true;
    }
    if (this.touchZoom.has(i)) zoom = true;
    if (gp) {
      if (gp.buttons[6]?.pressed || (gp.buttons[6]?.value || 0) > 0.3) zoom = true;
      if (gp.buttons[4]?.pressed) zoom = true;
      if (gp.buttons[3]?.pressed) carBtn = true;
    }
    if (ph && ph.connected) {
      if (ph.zoom) zoom = true;
      if (ph.car) carBtn = true;
    }
    if (fighter.isRemote && fighter.remoteInput) {
      const ri = fighter.remoteInput;
      moveX = ri.moveX || 0; moveZ = ri.moveZ || 0; lookX = ri.lookX || 0; lookY = ri.lookY || 0;
      jump = !!ri.jump; shoot = !!ri.shoot; interact = !!ri.interact; zoom = !!ri.zoom; carBtn = !!ri.car;
    }
    if (carBtn && !fighter.carLatch && this.state === 'playing' && !fighter.dropping) toggleCar(this, fighter);
    fighter.carLatch = carBtn;

    const result = { moveX, moveZ, lookX, lookY, jump, shoot, interact, zoom };
    return this.adventureUI ? this.adventureUI.input(fighter, result) : result;
  }

  tryOpenNearbyCrate(fighter, maxDist = 4.0) {
    let best = null, bestD = maxDist;
    for (const c of this.world.crates) {
      if (c.opened) continue;
      const d = Math.hypot(fighter.x - c.x, fighter.z - c.z);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (!best) return false;
    if (!this.world.openCrate(best)) return false;

    fighter.cratesOpened += 1;
    this.sound.crateOpen();
    this.spawnBurst(best.x, best.y + 1.8, best.z, 0xfacc15, 16);
    this.spawnBurst(best.x, best.y + 1.8, best.z, 0xf43f5e, 10);

    // Grant an exciting weapon from the 6-gun arsenal + Berry Juice or Shield Snack
    const pool = WEAPONS.filter(w => w.id !== fighter.weaponId);
    const pick = pool[Math.floor(Math.random() * pool.length)] || WEAPONS[1];
    if (!fighter.inventory.includes(pick.id)) fighter.inventory.push(pick.id);
    this.equipWeapon(fighter, pick.id);

    const giveShield = fighter.shield < fighter.maxShield;
    if (giveShield) {
      fighter.shield = Math.min(fighter.maxShield, fighter.shield + 40);
      this.showBanner(fighter, '🎁 ' + pick.icon + ' ' + pick.name + ' + 🛡 Shield Snack!', 2.5);
    } else {
      fighter.hp = Math.min(fighter.maxHp, fighter.hp + 40);
      this.showBanner(fighter, '🎁 ' + pick.icon + ' ' + pick.name + ' + 🧃 Berry Juice!', 2.5);
    }
    return true;
  }

  fireWeapon(fighter) {
    if (!fighter.alive || fighter.dropping || fighter.fireCd > 0 || fighter.duel) return;
    const w = WEAPON_MAP[fighter.weaponId] || WEAPONS[0];
    fighter.fireCd = w.fireRate;
    fighter.recoil = 1.0;

    if (fighter.ammo <= 0) {
      fighter.ammo = w.maxAmmo; // snappy auto-reload
    } else {
      fighter.ammo -= 1;
    }

    if (fighter.isHuman) {
      this.sound.shoot(w.id);
      fighter.shake = Math.max(fighter.shake, w.splash > 0 ? 0.12 : 0.04);
    }

    const eyeY = fighter.y + PLAYER_EYE_HEIGHT - 0.12;
    const fwdX = -Math.sin(fighter.yaw) * Math.cos(fighter.pitch);
    const fwdY = Math.sin(fighter.pitch);
    const fwdZ = -Math.cos(fighter.yaw) * Math.cos(fighter.pitch);

    for (let p = 0; p < w.pellets; p++) {
      const sx = (Math.random() - 0.5) * w.spread;
      const sy = (Math.random() - 0.5) * w.spread;
      const sz = (Math.random() - 0.5) * w.spread;
      const dir = new THREE.Vector3(fwdX + sx, fwdY + sy, fwdZ + sz).normalize();

      let geo;
      if (w.id === 'banana_boomerang') {
        geo = new THREE.TorusGeometry(0.32, 0.1, 6, 12, Math.PI * 0.9);
      } else if (w.id === 'gummy_grenade') {
        geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
      } else {
        geo = new THREE.SphereGeometry(w.projRadius, 10, 10);
      }

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshToonMaterial({ color: w.color, emissive: w.accent, emissiveIntensity: 0.25 })
      );
      mesh.position.set(fighter.x + dir.x * 1.1, eyeY + dir.y * 0.8, fighter.z + dir.z * 1.1);
      this.scene.add(mesh);

      this.projectiles.push({
        owner: fighter,
        weapon: w,
        mesh,
        x: mesh.position.x,
        y: mesh.position.y,
        z: mesh.position.z,
        vx: dir.x * w.speed,
        vy: dir.y * w.speed + (w.id === 'gummy_grenade' ? 7.5 : 0),
        vz: dir.z * w.speed,
        life: w.boomerang ? 1.4 : 2.6,
        age: 0,
        bouncesLeft: w.bounces
      });
    }
  }

  spawnBurst(x, y, z, colorHex, count = 10) {
    const geo = new THREE.DodecahedronGeometry(0.22, 0);
    const mat = new THREE.MeshToonMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 14,
        vy: 3 + Math.random() * 9,
        vz: (Math.random() - 0.5) * 14,
        life: 0.45 + Math.random() * 0.45
      });
    }
  }

  applyDamage(target, amount, attacker, weapon, isCrit = false) {
    if (!target.alive || target.duel) return;
    let dmg = amount;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, dmg);
      target.shield -= absorbed;
      dmg -= absorbed;
    }
    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlash = 0.28;
    target.rig.squash = 0.72; // Squash on hit!

    if (this.mode === 'roam' && attacker && attacker.isHuman && attacker !== target) addHeat(attacker, target.isHuman ? 0.6 : 0.34);
    if (attacker && attacker.isHuman) {
      attacker.hitMarkerTimer = 0.22;
      attacker.hitMarkerCrit = isCrit;
      this.sound.hit(isCrit);
    }

    this.spawnBurst(target.x, target.y + 1.3, target.z, target.roster.bodyColor, 6);

    if (target.hp <= 0 && this.mode === 'roam' && target.isHuman) {
      this.pushFeed(target.name + ' got juiced and respawned in Gummy Plaza!');
      this.respawnRoamer(target);
      return;
    }
    if (target.hp <= 0) {
      releaseVehicle(target);
      target.alive = false;
      target.rig.root.visible = false;
      this.spawnBurst(target.x, target.y + 1.3, target.z, target.roster.bodyColor, 20);
      this.spawnBurst(target.x, target.y + 1.3, target.z, 0xfacc15, 12);

      if (attacker && attacker !== target) {
        attacker.elims += 1;
        attacker.combo = attacker.comboTimer > 0 ? attacker.combo + 1 : 1;
        attacker.comboTimer = COMBO_WINDOW;
        if (attacker.combo > attacker.maxCombo) attacker.maxCombo = attacker.combo;

        if (attacker.isHuman) {
          this.sound.elim(attacker.combo);
          const labels = ['', 'JUICED!', '2x DOUBLE JUICE!', '3x TRIPLE SPLAT!', '4x FRUIT RAMPAGE!', '5x LEGEND!'];
          const tag = labels[Math.min(attacker.combo, labels.length - 1)];
          this.showBanner(attacker, tag + ' (' + target.name + ')', 2.4);
        }
        const verb = weapon ? weapon.elimVerb : 'juiced';
        const wName = weapon ? weapon.name : 'Sour Cloud';
        this.pushFeed(attacker.name + ' ' + verb + ' ' + target.name + ' with ' + wName + '!');
      } else {
        this.pushFeed(target.name + ' got tangled in the Sour Cloud!');
      }
      this.checkMatchEnd();
    }
  }

  updateWantedPatrol(dt) {
    const wantedPlayers = [...this.humans, ...this.remotes].filter(h => h.alive && (h.wanted || 0) > 0);
    for (const bot of this.fighters) {
      if (bot.isHuman || !bot.alive || bot.dropping) continue;
      let best = null, bd = 60;
      for (const h of wantedPlayers) {
        const d = Math.hypot(h.x - bot.x, h.z - bot.z);
        if (d < bd) { bd = d; best = h; }
      }
      bot.patrolTarget = best;
      if (best && bd > 3) {
        bot.aiDirX = (best.x - bot.x) / bd;
        bot.aiDirZ = (best.z - bot.z) / bd;
        bot.aiTimer = 0.5;
      }
    }
  }

  respawnRoamer(f) {
    if (f.car) { f.car.driver = null; f.car = null; }
    const safe = this.world.findSafeSpawn(0, 18, 1.2);
    f.x = safe.x; f.z = safe.z; f.y = getTerrainHeight(safe.x, safe.z); f.vy = 0;
    f.hp = f.maxHp; f.shield = 50; f.alive = true; f.dropping = false;
    f.rig.root.visible = true;
    f.heat = 0; f.wanted = 0;
    if (f.hud) f.hud.ko.hidden = true;
    this.showBanner(f, '🍬 Back in Gummy Plaza! Wanted stars cleared.', 2.2);
  }


  // ---------------- online group play + trash talk ----------------
  initOnlineAndSocial() {
    const code = onlineParam();
    this.onlineCode = code || makeRoomCode();
    const shareUrl = PUBLIC_GAME_URL + '?online=' + this.onlineCode;
    this.shareUrl = shareUrl;

    const lobbyCard = document.querySelector('.lobby-card');
    const bar = document.createElement('div');
    bar.id = 'social-bar';
    bar.innerHTML =
      '<div class="mode-row"><b>Mode:</b> ' +
        '<button type="button" class="pill-btn mode-btn active" data-mode="royale">🏝 Battle Royale</button>' +
        '<button type="button" class="pill-btn mode-btn" data-mode="roam">🚗 Free Roam · Missions · Wanted</button>' +
      '</div>' +
      '<div class="share-row">' +
        '<button type="button" id="btn-share-link" class="pill-btn accent">💬 Text Game Link (Online Group Play)</button>' +
        '<span id="online-status" class="online-status">Online room <b>' + this.onlineCode + '</b></span>' +
        '<button type="button" id="btn-trash-toggle" class="pill-btn">🗣 Trash Talk: On</button>' +
      '</div>' +
      '<div class="share-link" id="share-link-text">' + shareUrl + '</div>';
    const grid = lobbyCard?.querySelector('.lobby-grid'); if (grid) lobbyCard.insertBefore(bar, grid); else lobbyCard?.appendChild(bar);

    bar.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
      this.mode = b.dataset.mode;
      bar.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === b));
    }));

    document.getElementById('btn-share-link').addEventListener('click', async () => {
      this.sound.unlock();
      if (!this.online) this.hostOnline();
      const text = 'Join my Fruit Royale online match! Room ' + this.onlineCode + ' — ' + this.shareUrl;
      const status = document.getElementById('online-status');
      if (navigator.share) {
        try { await navigator.share({ title: 'Fruit Royale', text, url: this.shareUrl }); status.textContent = 'Share sheet opened · Room ' + this.onlineCode; return; } catch {}
      }
      try { await navigator.clipboard?.writeText(this.shareUrl); } catch {}
      status.innerHTML = 'Link copied · opening Messages… <a href="sms:?&body=' + encodeURIComponent(text) + '">Text it</a>';
      // sms: link lets the player send the text themselves; nothing is sent automatically
      window.__FRUIT_ROYALE_LAST_SMS__ = 'sms:?&body=' + encodeURIComponent(text);
    });

    const talk = document.createElement('div');
    talk.id = 'trash-talk';
    talk.innerHTML =
      '<div id="talk-feed"></div>' +
      '<div class="talk-controls">' +
        '<button type="button" id="btn-talk-mic" class="pill-btn">🎙 Talk</button>' +
        '<input id="talk-input" maxlength="120" placeholder="Type trash talk (family friendly)" />' +
        '<button type="button" id="btn-talk-send" class="pill-btn">Send</button>' +
      '</div>';
    document.body.appendChild(talk);
    const input = document.getElementById('talk-input');
    const sendTyped = () => { if (input.value.trim()) { this.sendTalk(input.value, 'P1'); input.value = ''; } };
    document.getElementById('btn-talk-send').addEventListener('click', sendTyped);
    input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') sendTyped(); });
    input.addEventListener('keyup', e => e.stopPropagation());
    const micStatus = t => { if (t !== 'idle') document.getElementById('btn-talk-mic').title = t; };
    this.recognizer = createRecognizer(t => this.sendTalk(t, 'P1'), micStatus);
    document.getElementById('btn-talk-mic').addEventListener('click', () => {
      if (!this.recognizer) { input.placeholder = 'Speech recognition not available here — type instead'; input.focus(); return; }
      try { this.recognizer.start(); } catch {}
    });
    document.getElementById('btn-trash-toggle').addEventListener('click', e => {
      this.trashTalkOn = !this.trashTalkOn;
      e.target.textContent = this.trashTalkOn ? '🗣 Trash Talk: On' : '🤫 Trash Talk: Off';
      talk.classList.toggle('off', !this.trashTalkOn);
      if (!this.trashTalkOn) { try { window.speechSynthesis?.cancel(); } catch {} }
    });

    if (code) this.joinOnline(code);
    const fromSplash = [location.search, location.hash.slice(1)].some(src => (new URLSearchParams(src).get('from') || '').toLowerCase() === 'splash');
    if (fromSplash) {
      this.fromSplash = true;
      this.mode = 'royale';
      this.setPlayerCount(1);
      const note = document.createElement('div');
      note.id = 'splash-next-level';
      note.textContent = 'Next level after Splash Blasters: Fruit Royale first-person shooter!';
      const grid2 = document.querySelector('.lobby-grid');
      grid2?.parentNode.insertBefore(note, grid2);
      this.startMatch();
      const h = this.humans[0];
      if (h) { h.bannerText = 'NEXT LEVEL after Splash Blasters - Fruit Royale FPS!'; h.bannerTimer = 6; }
    }
  }

  hostOnline() {
    if (this.online) return;
    this.onlineRole = 'host';
    this.online = new OnlineRoom(this.onlineCode, 'host', { onMessage: (m) => this.onOnlineMessage(m) });
    const st = document.getElementById('online-status');
    if (st) st.innerHTML = 'Hosting online room <b>' + this.onlineCode + '</b> · guests: 0';
  }

  joinOnline(code) {
    this.onlineRole = 'guest';
    this.onlineCode = code;
    this.online = new OnlineRoom(code, 'guest', { onMessage: (m) => this.onOnlineMessage(m) });
    const hello = () => { if (this.onlineRole === 'guest' && !this.guestWelcomed) this.online.send({ type: 'join', to: 'host', name: 'Online Friend' }); };
    hello();
    this.guestHelloTimer = setInterval(hello, 1000);
    const st = document.getElementById('online-status');
    if (st) st.innerHTML = 'Joining online room <b>' + code + '</b>…';
    this.setPlayerCount(1);
  }

  onOnlineMessage(m) {
    const st = document.getElementById('online-status');
    if (m.type === 'talk') { this.showTalk(m.name, m.text, false); return; }
    if (this.onlineRole === 'host' && (m.type === 'duel' || m.type === 'adventure' || m.type === 'build')) {
      const guest = this.onlineGuests.get(m.from);
      const rf = guest && this.remotes.find(r => r.id === guest.fighterId);
      if (!rf || this.state !== 'playing') return;
      guest.last = Date.now();
      if (m.type === 'duel') this.duels.act(rf, m.action);
      else if (m.type === 'build') {
        if (m.action && m.action.type !== 'city') this.building.command(rf, m.action);
      } else if (!rf.duel && rf.alive) {
        if (m.action === 'chocolate') fireChocolate(this, rf);
        else if (m.action === 'fly' || m.action === 'sub') callAdventureVehicle(this, rf, m.action);
        else if (m.action === 'car') toggleCar(this, rf);
        else if (m.action === 'switch') this.cycleWeapon(rf);
      }
      return;
    }
    if (this.onlineRole === 'guest' && m.type === 'duelView') {
      this.duels.receiveGuest(m);
      return;
    }
    if (this.onlineRole === 'host') {
      if (m.type === 'join') {
        if (!this.onlineGuests.has(m.from) && this.onlineGuests.size < 5) this.onlineGuests.set(m.from, { name: m.name || 'Online Friend', fighterId: null, last: Date.now() });
        const g = this.onlineGuests.get(m.from);
        if (g) g.last = Date.now();
        let fid = g?.fighterId || null;
        if (g && this.state === 'playing' && !fid) {
          const rf = this.createRemoteFighter(m.from, g.name, this.remotes.length);
          g.fighterId = rf.id; fid = rf.id;
        }
        this.online.send({ type: 'welcome', to: m.from, fid, state: this.state, mode: this.mode });
        if (st) st.innerHTML = 'Hosting online room <b>' + this.onlineCode + '</b> · guests: ' + this.onlineGuests.size;
      } else if (m.type === 'ginput') {
        const g = this.onlineGuests.get(m.from);
        if (!g) return;
        g.last = Date.now();
        const rf = this.remotes.find(r => r.id === g.fighterId);
        if (rf) rf.remoteInput = m.input;
      } else if (m.type === 'bye') {
        this.onlineGuests.delete(m.from);
      }
      return;
    }
    // guest
    if (m.type === 'welcome' && m.to === this.online.id) {
      this.guestWelcomed = true;
      clearInterval(this.guestHelloTimer);
      if (st) st.innerHTML = 'Joined online room <b>' + this.onlineCode + '</b> · waiting for host to start';
      if (m.fid) this.guestFighterId = m.fid;
    } else if (m.type === 'start') {
      const mine = (m.ids || []).find(x => x.gid === this.online.id);
      if (mine) this.guestFighterId = mine.fid;
      this.mode = m.mode === 'roam' ? 'roam' : 'royale';
      this.guestNeedsStart = true;
    } else if (m.type === 'snap') {
      this.applySnapshot(m);
    }
  }

  guestSendInput() {
    if (!this.online) return;
    const f = { slot: 0 };
    const inp = this.readHumanInput(f);
    this.guestInputAcc = (this.guestInputAcc || 0) + 1;
    const me = this.fighters.find(x => x.id === this.guestFighterId);
    const blocked = this.duels?.blocked(me);
    this.online.send({ type: 'ginput', to: 'host', input: blocked
      ? { moveX: 0, moveZ: 0, lookX: 0, lookY: 0, jump: false, shoot: false, interact: false, zoom: false, car: false }
      : { moveX: inp.moveX, moveZ: inp.moveZ, lookX: inp.lookX, lookY: inp.lookY, jump: inp.jump, shoot: inp.shoot, interact: inp.interact, zoom: inp.zoom, car: false, down: !!inp.down, sprint: !!inp.sprint } });
  }

  applySnapshot(snap) {
    if (this.guestNeedsStart || this.state !== 'playing') {
      this.guestNeedsStart = false;
      this.setPlayerCount(Math.max(1, snap.humans.length));
      this.startMatch();
      this.lobbyEl.hidden = true;
    }
    this.matchTime = snap.matchTime;
    this.stormRadius = snap.stormRadius;
    // sync fighters by id
    for (const sf of snap.fighters) {
      let f = this.fighters.find(x => x.id === sf.id);
      if (!f) {
        if (sf.id.startsWith('R')) {
          f = this.createRemoteFighter(sf.id.slice(1), sf.name, this.remotes.length);
          f.id = sf.id;
        } else continue;
      }
      Object.assign(f, { x: sf.x, y: sf.y, z: sf.z, yaw: sf.yaw, pitch: sf.pitch, hp: sf.hp, shield: sf.shield, alive: sf.alive, dropping: sf.dropping });
      f.rig.root.position.set(f.x, f.y, f.z);
      f.rig.root.rotation.y = f.yaw;
      f.rig.root.visible = f.alive;
      if (f.camera) {
        f.camera.position.set(f.x, f.y + PLAYER_EYE_HEIGHT, f.z);
        f.camera.rotation.y = f.yaw;
        f.camera.rotation.x = f.pitch;
        if (sf.fov && Math.abs(f.camera.fov - sf.fov) > 0.05) { f.camera.fov = sf.fov; f.camera.updateProjectionMatrix(); }
      }
    }
    snap.cars.forEach((sc, i) => {
      const c = this.cars[i];
      if (!c) return;
      c.x = sc.x; c.z = sc.z; c.yaw = sc.yaw; c.speed = sc.speed;
      c.y = Number.isFinite(sc.y) ? sc.y : getTerrainHeight(c.x, c.z);
      c.occupied = !!sc.occupied;
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.y = c.yaw;
    });
    snap.monsters.forEach((sm, i) => {
      const m = this.monsters[i];
      if (!m) return;
      m.x = sm.x; m.z = sm.z; m.alive = sm.alive; m.vomiting = sm.vomiting ? 0.5 : 0;
      m.y = getTerrainHeight(m.x, m.z);
      m.mesh.visible = m.alive;
      m.mesh.position.set(m.x, m.y, m.z);
      m.mesh.rotation.y = sm.yaw;
    });
    // sugar globs visual sync
    while (this.sugarGlobs.length > snap.globs.length) { const g = this.sugarGlobs.pop(); this.scene.remove(g.mesh); }
    snap.globs.forEach((sg, i) => {
      let g = this.sugarGlobs[i];
      if (!g) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshToonMaterial({ color: 0xf9a8d4 }));
        this.scene.add(mesh);
        g = { mesh };
        this.sugarGlobs.push(g);
      }
      g.mesh.position.set(sg[0], sg[1], sg[2]);
    });
    this.building?.apply(snap.building);
    if (Array.isArray(snap.chocolates)) {
      if (!this.chocolates) this.chocolates = [];
      while (this.chocolates.length > snap.chocolates.length) {
        const c = this.chocolates.pop(); this.scene.remove(c.mesh);
      }
      snap.chocolates.forEach((sc, i) => {
        let c = this.chocolates[i];
        if (!c) {
          const mesh = createChocolateBar(); this.scene.add(mesh);
          c = { mesh }; this.chocolates.push(c);
        }
        c.mesh.position.set(sc[0], sc[1], sc[2]);
        c.mesh.rotation.set(sc[3], sc[4], 0, 'YXZ');
      });
    }
    const guestMe = this.fighters.find(f => f.id === this.guestFighterId);
    if (guestMe) {
      const driven = this.cars.find((c, i) => snap.cars[i]?.driver === guestMe.id);
      guestMe.car = driven || null;
      if (driven?.kind) setSpecialCamera(this, guestMe);
    }
    if (snap.state === 'summary' && this.state === 'playing') { this.state = 'summary'; }
    const me = this.humans[0];
    if (me) this.updatePaneHUD(me, 0.016);
  }

  hostBroadcast(dt) {
    this.snapAcc = (this.snapAcc || 0) + dt;
    if (this.snapAcc < 0.066) return;
    this.snapAcc = 0;
    const r2 = v => +v.toFixed(2);
    this.online.send({
      type: 'snap', to: 'all', state: this.state, mode: this.mode,
      matchTime: r2(this.matchTime), stormRadius: r2(this.stormRadius),
      humans: this.humans.map(h => h.id),
      fighters: this.fighters.map(f => ({ id: f.id, name: f.name, x: r2(f.x), y: r2(f.y), z: r2(f.z), yaw: r2(f.yaw), pitch: r2(f.pitch || 0), hp: Math.round(f.hp), shield: Math.round(f.shield), alive: f.alive, dropping: !!f.dropping, fov: f.camera ? r2(f.camera.fov) : 74 })),
      cars: this.cars.map(c => ({ x: r2(c.x), y: r2(c.y), z: r2(c.z), yaw: r2(c.yaw), speed: r2(c.speed), occupied: !!c.driver, driver: c.driver ? c.driver.id : null })),
      building: this.building?.snapshot(),
      chocolates: (this.chocolates || []).map(c => [r2(c.mesh.position.x), r2(c.mesh.position.y), r2(c.mesh.position.z), r2(c.mesh.rotation.x), r2(c.mesh.rotation.y)]),
      monsters: this.monsters.map(m => ({ x: r2(m.x), z: r2(m.z), yaw: r2(m.yaw), alive: m.alive, vomiting: m.vomiting > 0 })),
      globs: this.sugarGlobs.map(g => [r2(g.x), r2(g.y), r2(g.z)])
    });
  }

  sendTalk(raw, who) {
    if (!this.trashTalkOn) return;
    const text = cleanTrashTalk(raw);
    if (!text) return;
    this.showTalk(who, text, true);
    if (this.online) this.online.send({ type: 'talk', to: this.onlineRole === 'host' ? 'all' : 'host', name: who, text });
  }

  showTalk(name, text, local) {
    if (!this.trashTalkOn) return;
    const clean = cleanTrashTalk(text);
    const key = name + '|' + clean;
    if (this.lastTalkKey === key && performance.now() - (this.lastTalkAt || 0) < 1500) return;
    this.lastTalkKey = key; this.lastTalkAt = performance.now();
    this.talkLog.push({ name, text: clean });
    const feed = document.getElementById('talk-feed');
    if (feed) {
      const el = document.createElement('div');
      el.className = 'talk-line';
      el.textContent = '🗣 ' + name + ': ' + clean;
      feed.appendChild(el);
      while (feed.children.length > 4) feed.removeChild(feed.firstChild);
      setTimeout(() => el.remove(), 8000);
    }
    speak(name + ' says: ' + clean);
    // host relays guest talk to the rest of the group
    if (!local && this.onlineRole === 'host') this.online.send({ type: 'talk', to: 'all', name, text: clean });
  }

  checkMatchEnd() {
    if (this.state !== 'playing') return;
    if (this.mode === 'roam') return;
    const alive = this.fighters.filter(f => f.alive);
    const aliveHumans = this.humans.filter(h => h.alive);
    if (alive.length <= 1 || aliveHumans.length === 0) {
      const winner = alive[0] || this.humans[0];
      this.finishMatch(winner);
    }
  }

  finishMatch(winner) {
    this.state = 'summary';
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch {}
    }

    const humanWon = !!winner?.isHuman;
    const totalElims = this.humans.reduce((s, h) => s + h.elims, 0);
    const maxCombo = this.humans.reduce((s, h) => Math.max(s, h.maxCombo), 0);
    const cratesOpened = this.humans.reduce((s, h) => s + h.cratesOpened, 0);

    const res = this.prog.recordMatch({
      won: humanWon,
      elims: totalElims,
      maxCombo,
      cratesOpened,
      durationSec: this.matchTime
    });

    if (humanWon) this.sound.victory();

    document.getElementById('sum-title').textContent = humanWon
      ? '🏆 ' + winner.name + ' WINS!'
      : '🍋 ' + (winner?.name || 'Island') + ' Takes the Crown!';
    document.getElementById('sum-stars').textContent = '★'.repeat(res.stars) + '☆'.repeat(3 - res.stars);
    document.getElementById('sum-stats').innerHTML =
      '<div>Eliminations: <b>' + totalElims + '</b></div>' +
      '<div>Best Combo: <b>' + maxCombo + 'x</b></div>' +
      '<div>Loot Crates: <b>' + cratesOpened + '</b></div>' +
      '<div>XP Earned: <b>+' + res.earnedXp + ' XP</b>' + (res.leveledUp ? ' 🎉 LEVEL ' + res.level + '!' : '') + '</div>' +
      (res.dailyJustCompleted ? '<div class="daily-pop">🌟 Daily Challenge Complete!</div>' : '');

    this.summaryEl.hidden = false;
  }

  updateBot(bot, dt) {
    if (!bot.alive) return;
    if (bot.duel) return;
    if (bot.dropping) {
      bot.y -= DROP_SPEED * dt;
      const gy = getTerrainHeight(bot.x, bot.z);
      if (bot.y <= gy) {
        bot.y = gy;
        bot.dropping = false;
        bot.rig.squash = 0.78;
      }
      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      animateSnackFighter(bot.rig, dt, 0, true, 0);
      return;
    }

    bot.aiTimer -= dt;
    // Find nearest living opponent
    let target = null, bestD = 55;
    for (const other of this.fighters) {
      if (other === bot || !other.alive || other.dropping || other.duel) continue;
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (d < bestD) { bestD = d; target = other; }
    }

    const rFromCenter = Math.hypot(bot.x, bot.z);
    if (rFromCenter > this.stormRadius - 10) {
      // Head safely inward away from Sour Cloud
      const ang = Math.atan2(-bot.z, -bot.x);
      bot.aiDirX = Math.cos(ang);
      bot.aiDirZ = Math.sin(ang);
    } else if (bot.aiTimer <= 0) {
      bot.aiTimer = 1.4 + Math.random() * 1.8;
      const ang = Math.random() * Math.PI * 2;
      bot.aiDirX = Math.cos(ang);
      bot.aiDirZ = Math.sin(ang);
    }

    const spd = PLAYER_SPEED * 0.62;
    const res = this.world.moveWithSlidingCollision(bot, bot.aiDirX * spd * dt, bot.aiDirZ * spd * dt, 0.85);
    if (res.slid) {
      // Bounce AI wander direction smoothly
      const ang = Math.random() * Math.PI * 2;
      bot.aiDirX = Math.cos(ang);
      bot.aiDirZ = Math.sin(ang);
    }

    bot.y = res.groundY;
    if (target) {
      const dx = target.x - bot.x;
      const dz = target.z - bot.z;
      bot.yaw = Math.atan2(-dx, -dz);
      bot.pitch = Math.atan2((target.y + 1.2) - (bot.y + 1.5), Math.hypot(dx, dz));
      if (bestD < 40 && bot.fireCd <= 0) {
        this.fireWeapon(bot);
        bot.fireCd = 1.05 + Math.random() * 0.7;
      }
    } else {
      bot.yaw = Math.atan2(-bot.aiDirX, -bot.aiDirZ);
    }

    bot.rig.root.position.set(bot.x, bot.y, bot.z);
    bot.rig.root.rotation.y = bot.yaw;
    animateSnackFighter(bot.rig, dt, spd, false, bot.hitFlash);
  }

  updateHuman(h, dt) {
    if (!h.alive) {
      if (h.hud) h.hud.ko.hidden = false;
      return;
    }

    const inp = this.readHumanInput(h);
    if (h.duel || this.duels?.menus.has(h.id) || this.building?.cityPlayer === h) {
      Object.assign(inp, { moveX: 0, moveZ: 0, lookX: 0, lookY: 0, jump: false, shoot: false, interact: false, zoom: false, down: false, sprint: false });
    }
    const turnSpeed = 2.45;
    h.yaw -= inp.lookX * turnSpeed * dt;
    h.pitch = Math.max(-1.15, Math.min(1.15, h.pitch - inp.lookY * turnSpeed * dt));

    // Forward & right vectors in XZ plane
    const fwdX = -Math.sin(h.yaw);
    const fwdZ = -Math.cos(h.yaw);
    const rightX = Math.cos(h.yaw);
    const rightZ = -Math.sin(h.yaw);

    let mx = fwdX * inp.moveZ + rightX * inp.moveX;
    let mz = fwdZ * inp.moveZ + rightZ * inp.moveX;
    const mLen = Math.hypot(mx, mz);
    if (mLen > 1) { mx /= mLen; mz /= mLen; }

    if (h.dropping) {
      // Steerable First-Person Sky Drop
      const glideSpd = PLAYER_SPEED * 1.45;
      this.world.moveWithSlidingCollision(h, mx * glideSpd * dt, mz * glideSpd * dt, 0.85);
      h.y -= (inp.jump ? DROP_SPEED * 1.9 : DROP_SPEED) * dt;
      const gy = getTerrainHeight(h.x, h.z);
      if (h.y <= gy) {
        h.y = gy;
        h.vy = 0;
        h.pitch = 0;
        h.dropping = false;
        h.rig.squash = 0.76;
        this.sound.jump();
        this.showBanner(h, 'LANDED IN ' + getBiomeName(h.x, h.z).toUpperCase() + '!', 2.2);
      }
      h.fpGlider.visible = true;
      h.vmRoot.visible = false;
    } else if (h.car) {
      if (h.fpGlider) h.fpGlider.visible = false;
      if (h.vmRoot) h.vmRoot.visible = false;
      if (h.hud) h.hud.cratePrompt.hidden = true;
      driveCar(this, h, inp, dt);
    } else {
      if (h.fpGlider) h.fpGlider.visible = false;
      if (h.vmRoot) h.vmRoot.visible = true;

      // Ground & air movement with zero-stick sliding collision
      const walkSpeed = PLAYER_SPEED * (inp.sprint ? 1.65 : 1);
      const moveRes = this.world.moveWithSlidingCollision(h, mx * walkSpeed * dt, mz * walkSpeed * dt, 0.85);
      const groundY = moveRes.groundY;

      h.vy -= GRAVITY * dt;
      h.y += h.vy * dt;

      if (h.y <= groundY) {
        if (h.vy < -5) h.rig.squash = 0.82;
        h.y = groundY;
        h.vy = 0;
        if (inp.jump) {
          h.vy = JUMP_VEL;
          h.rig.squash = 1.24;
          this.sound.jump();
        }
      }

      // Bouncy Jelly Jump Pads!
      for (const pad of this.world.jumpPads) {
        if (Math.hypot(h.x - pad.x, h.z - pad.z) < pad.r && Math.abs(h.y - pad.y) < 1.5) {
          h.vy = 22.5;
          h.rig.squash = 1.35;
          this.sound.bouncePad();
          this.showBanner(h, '🫧 JELLY BOOST!', 1.2);
        }
      }

      // Nearby loot crate detection (open with button OR quick bump)
      let nearCrate = null;
      for (const c of this.world.crates) {
        if (!c.opened && Math.hypot(h.x - c.x, h.z - c.z) < 3.6) {
          nearCrate = c;
          break;
        }
      }
      if (h.hud) h.hud.cratePrompt.hidden = !nearCrate;
      const nearCar = nearestCar(this, h, 5.0);
      if (nearCar && !nearCar.driver && h.hud) {
        h.hud.cratePrompt.hidden = false;
        h.hud.cratePrompt.textContent = '🚗 ' + nearCar.name + ' — press CAR / G to drive';
      }
      if (nearCrate) {
        if (h.hud) h.hud.cratePrompt.textContent = 'Press R / OPEN — Loot Crate!';
        if (inp.interact) {
          this.tryOpenNearbyCrate(h, 4.2);
        } else if (Math.hypot(h.x - nearCrate.x, h.z - nearCrate.z) < 2.2) {
          h.touchCrateTimer += dt;
          if (h.touchCrateTimer > 0.35) {
            h.touchCrateTimer = 0;
            this.tryOpenNearbyCrate(h, 4.2);
          }
        }
      } else {
        h.touchCrateTimer = 0;
      }

      if (inp.shoot) this.fireWeapon(h);
    }

    // Update First-Person Camera (with subtle screen shake & walk bob)
    const speedMag = Math.min(1, mLen);
    if (!h.dropping && speedMag > 0.1 && h.vy === 0) {
      h.bobPhase += dt * 11;
    }
    h.recoil = Math.max(0, h.recoil - dt * 6.5);
    h.shake = Math.max(0, h.shake - dt * 1.4);

    const shakeX = (Math.random() - 0.5) * h.shake;
    const shakeY = (Math.random() - 0.5) * h.shake;
    h.camera.position.set(h.x + shakeX, h.y + PLAYER_EYE_HEIGHT + Math.sin(h.bobPhase) * 0.04 + shakeY, h.z);
    h.camera.rotation.y = h.yaw;
    h.camera.rotation.x = h.pitch + h.recoil * 0.06;

    const wantZoom = inp.zoom && !h.dropping ? 1 : 0;
    h.zoomT = (h.zoomT || 0) + (wantZoom - (h.zoomT || 0)) * Math.min(1, dt * 16);
    const fov = BASE_FOV + (ZOOM_FOV - BASE_FOV) * h.zoomT;
    if (Math.abs(h.camera.fov - fov) > 0.01) {
      h.camera.fov = fov;
      h.camera.updateProjectionMatrix();
    }
    if (h.wheelRig) {
      h.wheelRig.visible = !!h.car && h.alive;
      if (h.car) h.wheelRig.rotation.z = THREE.MathUtils.clamp((h.yaw - h.car.yaw) * 0.5, -0.6, 0.6) + (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 0.4 : 0) - (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 0.4 : 0);
    }
    if (h.car) {
      // Driver's-seat view: sit toward the back of the cabin, above the hood, looking forward
      h.camera.position.set(
        h.x + Math.sin(h.car.yaw) * 0.7,
        h.y + 2.45,
        h.z + Math.cos(h.car.yaw) * 0.7
      );
    }

    if (h.car?.kind) setSpecialCamera(this, h);

    // Animate 3D first-person weapon viewmodel
    if (h.vmRoot) {
      h.vmRoot.position.set(
        0.36 + Math.cos(h.bobPhase * 0.5) * 0.02,
        -0.30 + Math.abs(Math.sin(h.bobPhase)) * 0.02 - h.recoil * 0.03,
        -0.58 + h.recoil * 0.14
      );
      h.vmRoot.rotation.x = h.recoil * 0.25;
    }

    // Update third-person body (visible to OTHER split-screen players!)
    h.rig.root.position.set(h.x, h.y, h.z);
    h.rig.root.rotation.y = h.yaw;
    animateSnackFighter(h.rig, dt, speedMag * PLAYER_SPEED, h.dropping, h.hitFlash);

    // Update Pane HUD
    this.updatePaneHUD(h, dt);
  }

  updatePaneHUD(h, dt) {
    const hud = h.hud;
    if (!hud) return;

    if (h.hitMarkerTimer > 0) {
      h.hitMarkerTimer -= dt;
      hud.hit.style.opacity = '1';
      hud.hit.style.color = h.hitMarkerCrit ? '#facc15' : '#ffffff';
    } else {
      hud.hit.style.opacity = '0';
    }

    if (h.bannerTimer > 0) {
      h.bannerTimer -= dt;
      hud.banner.textContent = h.bannerText;
      hud.banner.style.opacity = '1';
    } else {
      hud.banner.style.opacity = '0';
    }

    if (h.combo >= 2 && h.comboTimer > 0) {
      hud.combo.textContent = '🔥 ' + h.combo + 'x COMBO!';
      hud.combo.style.opacity = '1';
    } else {
      hud.combo.style.opacity = '0';
    }

    const aliveCount = this.fighters.filter(f => f.alive).length;
    const remSec = Math.max(0, Math.ceil(this.stormDuration - this.matchTime));
    const min = Math.floor(remSec / 60);
    const sec = String(remSec % 60).padStart(2, '0');

    hud.biome.textContent = getBiomeName(h.x, h.z);
    hud.alive.textContent = 'Alive: ' + aliveCount + ' · ☁ ' + min + ':' + sec;

    hud.shieldFill.style.width = Math.round((h.shield / h.maxShield) * 100) + '%';
    hud.shieldText.textContent = '🛡 ' + Math.ceil(h.shield);
    hud.hpFill.style.width = Math.round((h.hp / h.maxHp) * 100) + '%';
    hud.hpText.textContent = '❤ ' + Math.ceil(h.hp);

    const w = WEAPON_MAP[h.weaponId] || WEAPONS[0];
    if (hud.zoomTag) hud.zoomTag.hidden = !((h.zoomT || 0) > 0.5);
    if (hud.carBtn) hud.carBtn.textContent = h.car ? '🚪 EXIT' : '🚗 CAR';
    if (hud.wanted) {
      const stars = this.mode === 'roam' ? (h.wanted || 0) : 0;
      hud.wanted.textContent = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(5 - stars) : '';
    }
    if (hud.mission) {
      if (this.mode === 'roam') {
        const m = MISSIONS[(h.mission || 0) % MISSIONS.length];
        let extra = '';
        if (m.need) extra = ' (' + Math.min(m.need, h.missionProgress || 0) + '/' + m.need + ')';
        if (m.kind === 'tour') extra = ' (' + (h.missionProgress || 0) + '/5)';
        if (m.kind === 'drive' && h.missionTarget) extra = ' · ' + Math.round(Math.hypot(h.x - h.missionTarget.x, h.z - h.missionTarget.z)) + 'm';
        hud.mission.textContent = '📋 ' + m.title + ': ' + m.text + extra;
        hud.mission.hidden = false;
      } else {
        hud.mission.hidden = true;
      }
    }
    if (h.car) {
      hud.wName.textContent = '🚗 ' + h.car.name;
      hud.wAmmo.textContent = Math.round(Math.abs(h.car.speed) * 3.6) + ' km/h · Elims: ' + h.elims;
      return;
    }
    hud.wName.textContent = w.icon + ' ' + w.name;
    hud.wAmmo.textContent = h.ammo + ' / ' + w.maxAmmo + ' · Elims: ' + h.elims;

    // Draw crisp minimap
    const ctx = hud.minimapCtx;
    const s = 96, cx = 48, cy = 48, scale = 42 / PLAYABLE_RADIUS;
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(6, 182, 212, 0.72)';
    ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath(); ctx.arc(cx, cy, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill();

    // Storm ring
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, this.stormRadius * scale), 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#22b8dc';
    for (const l of LAGOONS) {
      ctx.beginPath(); ctx.arc(cx + l.x * scale, cy + l.y * 0 + l.z * scale, Math.max(3, l.r * scale), 0, Math.PI * 2); ctx.fill();
    }

    // Unopened crates (gold dots)
    ctx.fillStyle = '#facc15';
    for (const c of this.world.crates) {
      if (c.opened) continue;
      ctx.fillRect(cx + c.x * scale - 1.5, cy + c.z * scale - 1.5, 3, 3);
    }

    // Other alive fighters (red dots)
    ctx.fillStyle = '#ef4444';
    for (const f of this.fighters) {
      if (f === h || !f.alive) continue;
      ctx.beginPath();
      ctx.arc(cx + f.x * scale, cy + f.z * scale, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const c of this.cars) {
      ctx.fillStyle = c.kind === 'fly' ? '#a855f7' : c.kind === 'sub' ? '#facc15' : '#22d3ee';
      ctx.fillRect(cx + c.x * scale - 2.5, cy + c.z * scale - 2.5, 5, 5);
    }
    ctx.fillStyle = '#a21caf';
    for (const m of this.monsters) {
      if (!m.alive) continue;
      ctx.beginPath(); ctx.arc(cx + m.x * scale, cy + m.z * scale, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    if (this.mode === 'roam' && h.missionTarget && MISSIONS[(h.mission || 0) % MISSIONS.length].kind === 'drive') {
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx + h.missionTarget.x * scale, cy + h.missionTarget.z * scale, 4.5, 0, Math.PI * 2); ctx.stroke();
    }

    // Self arrow (white)
    const px = cx + h.x * scale, py = cy + h.z * scale;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - Math.sin(h.yaw) * 8, py - Math.cos(h.yaw) * 8);
    ctx.stroke();
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.life -= dt;
      p.vy -= p.weapon.gravity * dt;

      // Banana Boomerang curves back toward owner after 0.55s!
      if (p.weapon.boomerang && p.age > 0.5) {
        const dx = p.owner.x - p.x;
        const dy = (p.owner.y + 1.4) - p.y;
        const dz = p.owner.z - p.z;
        const d = Math.hypot(dx, dy, dz) || 1;
        p.vx += (dx / d) * 140 * dt;
        p.vy += (dy / d) * 140 * dt;
        p.vz += (dz / d) * 140 * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.y += dt * 12;
      p.mesh.rotation.x += dt * 8;

      let explode = false;

      // Hit fighter check
      for (const f of this.fighters) {
        if (!f.alive || f.dropping || f === p.owner || f.duel) continue;
        const dx = f.x - p.x;
        const dz = f.z - p.z;
        const dy = (f.y + 1.25) - p.y;
        if (Math.hypot(dx, dz) < 1.15 + p.weapon.projRadius && Math.abs(dy) < 1.35) {
          const isCrit = p.y > f.y + 1.65;
          this.applyDamage(f, isCrit ? Math.round(p.weapon.damage * 1.35) : p.weapon.damage, p.owner, p.weapon, isCrit);
          explode = true;
          break;
        }
      }

      if (!explode && projectileHitsMonster(this, p)) explode = true;

      // World / ground hit check
      if (!explode && this.world.hitsObstacle(p.x, p.y, p.z, p.weapon.projRadius)) {
        if (p.bouncesLeft > 0) {
          p.bouncesLeft -= 1;
          p.vy = Math.abs(p.vy) * 0.65 + 4;
          p.vx *= 0.78;
          p.vz *= 0.78;
          p.y = Math.max(p.y, getTerrainHeight(p.x, p.z) + 0.4);
        } else {
          explode = true;
        }
      }

      if (explode || p.life <= 0) {
        if (p.weapon.splash > 0) {
          this.sound.explosion();
          this.spawnBurst(p.x, p.y + 0.4, p.z, p.weapon.color, 18);
          this.spawnBurst(p.x, p.y + 0.4, p.z, p.weapon.accent, 12);
          for (const f of this.fighters) {
            if (!f.alive || f.dropping) continue;
            const d = Math.hypot(f.x - p.x, f.z - p.z);
            if (d < p.weapon.splash && f !== p.owner) {
              const falloff = 1 - d / p.weapon.splash;
              this.applyDamage(f, Math.max(10, Math.round(p.weapon.damage * falloff)), p.owner, p.weapon, false);
            }
          }
        } else if (explode) {
          this.spawnBurst(p.x, p.y, p.z, p.weapon.color, 5);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 22 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 1.4));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  renderSplitScreen() {
    if (this.building?.renderCity()) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (this.onlineRole === 'guest') {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      const me = this.fighters.find(f => f.id === this.guestFighterId);
      for (const o of this.humans) {
        o.rig.root.visible = o.alive;
        if (o.vmRoot) o.vmRoot.visible = false;
        if (o.fpGlider) o.fpGlider.visible = false;
      }
      for (const r of this.remotes) r.rig.root.visible = r.alive && r !== me;
      const cam = me ? me.camera : (this.humans[0] ? this.humans[0].camera : this.lobbyCamera);
      cam.aspect = w / Math.max(1, h);
      cam.updateProjectionMatrix();
      if(this.world) this.world.__cam=cam.position;
      this.renderer.render(this.scene, cam);
      return;
    }
    const layout = getPaneLayout(this.humans.length);

    this.renderer.setScissorTest(true);
    for (let i = 0; i < this.humans.length; i++) {
      const player = this.humans[i];
      const rect = layout[i];

      const vx = Math.floor(rect.x * w);
      const vw = Math.ceil(rect.w * w);
      const vh = Math.ceil(rect.h * h);
      // WebGL Y=0 is at bottom
      const vy = Math.floor((1 - rect.y - rect.h) * h);

      this.renderer.setViewport(vx, vy, vw, vh);
      this.renderer.setScissor(vx, vy, vw, vh);

      player.camera.aspect = Math.max(0.2, vw / Math.max(1, vh));
      player.camera.updateProjectionMatrix();

      // Hide own 3rd-person body & other players' FP viewmodels for THIS camera!
      for (const other of this.humans) {
        other.rig.root.visible = other.alive && other !== player && !other.car?.kind;
        if (other.vmRoot) other.vmRoot.visible = !other.dropping && other === player && other.alive && !other.car;
        if (other.fpGlider) other.fpGlider.visible = other.dropping && other === player && other.alive;
      }

      this.world.__cam=player.camera.position;
      this.renderer.render(this.scene, player.camera);
    }
    this.renderer.setScissorTest(false);
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const elapsed = Math.max(0, (now - this.lastTime) / 1000);
    const dt = Math.min(0.05, elapsed);
    this.realDt = Math.min(0.5, elapsed);
    this.lastTime = now;
    const time = now * 0.001;
    this.lastDt = dt;

    this.world.update(dt, time);

    if (this.state === 'lobby') {
      const ang = time * 0.14;
      this.lobbyCamera.position.set(Math.cos(ang) * 76, 32 + Math.sin(time * 0.4) * 4, Math.sin(ang) * 76);
      this.lobbyCamera.lookAt(0, 5, 0);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, this.canvas.clientWidth || window.innerWidth, this.canvas.clientHeight || window.innerHeight);
      this.world.__cam=this.lobbyCamera.position;
      this.renderer.render(this.scene, this.lobbyCamera);
      return;
    }

    if (this.state === 'playing') {
      this.matchTime += dt;

      // Shrink Sour Cloud smoothly
      const progress = this.mode === 'roam' ? 0 : Math.min(1, this.matchTime / this.stormDuration);
      this.stormRadius = (PLAYABLE_RADIUS + 8) * (1 - progress) + this.stormTargetRadius * progress;
      this.stormMesh.scale.set(this.stormRadius, 1, this.stormRadius);

      for (const f of this.fighters) {
        if (f.fireCd > 0) f.fireCd -= dt;
        if (f.hitFlash > 0) f.hitFlash -= dt;
        if (f.comboTimer > 0) {
          f.comboTimer -= dt;
          if (f.comboTimer <= 0) f.combo = 0;
        }
        // Storm tick damage outside the Sour Cloud
        if (f.alive && !f.dropping && Math.hypot(f.x, f.z) > this.stormRadius) {
          this.applyDamage(f, 8 * dt, null, null, false);
        }
      }

      if (this.onlineRole === 'guest') {
        this.guestSendInput();
      } else {
        for (const h of this.humans) this.updateHuman(h, dt);
        for (const r of this.remotes) this.updateHuman(r, dt);
        for (const f of this.fighters) {
          if (!f.isHuman) this.updateBot(f, dt);
        }
        updateIdleCars(this);
        updateMonsters(this, dt);
        if (this.mode === 'roam') {
          this.stormRadius = PLAYABLE_RADIUS + 8;
          updateRoam(this, dt, getBiomeName);
          this.updateWantedPatrol(dt);
        }
        if (this.onlineRole === 'host') this.hostBroadcast(dt);
      }

      this.updateProjectiles(dt);
      this.updateParticles(dt);
      updateAdventure(this, dt);
      this.duels.update(this.realDt ?? dt);
      this.building.update(dt);
      this.adventureUI.update(dt);

      // Expire feed items
      for (let i = this.elimFeed.length - 1; i >= 0; i--) {
        this.elimFeed[i].t -= dt;
        if (this.elimFeed[i].t <= 0) {
          this.elimFeed.splice(i, 1);
          this.feedEl.innerHTML = this.elimFeed.map(e => '<div class="feed-item">' + e.text + '</div>').join('');
        }
      }

      this.mouseDeltaX = 0;
      this.mouseDeltaY = 0;
    }

    if (this.state !== 'playing') {
      this.duels?.render(false);
      this.building?.refresh(false);
    }
    this.renderSplitScreen();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new FruitRoyaleGame();
});
