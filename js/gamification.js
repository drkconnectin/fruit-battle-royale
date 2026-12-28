// Gamification & progression engine for Fruit Royale
// Owner: Dr. Michael Kanevsky — Sandbox cosmetics only (no real charges, no paid loot boxes)

const STORAGE_KEY = 'fruit_royale_fps_save_v1';

export const COSTUMES = [
  { id: 'classic', name: 'Fresh Leaf', icon: '🌿', unlockLevel: 1, color: '#22c55e', desc: 'Crisp orchard sprout' },
  { id: 'crown', name: 'Snack Crown', icon: '👑', unlockLevel: 2, color: '#fbbf24', desc: 'Unlocked at Level 2' },
  { id: 'chef', name: 'Chef Toque', icon: '👨‍🍳', unlockLevel: 3, color: '#f8fafc', desc: 'Unlocked at Level 3' },
  { id: 'visor', name: 'Sunburst Visor', icon: '🕶️', unlockLevel: 4, color: '#38bdf8', desc: 'Unlocked at Level 4' },
  { id: 'party', name: 'Fiesta Cone', icon: '🎉', unlockLevel: 5, color: '#f43f5e', desc: 'Unlocked at Level 5' },
  { id: 'royal_glaze', name: 'Golden Glaze Skin', icon: '✨', sandboxPrice: '$0.99 (Sandbox)', color: '#facc15', desc: 'Optional cosmetic skin — Sandbox test only, $0 charged' },
  { id: 'tropical_pack', name: 'Tropical Fiesta Pack', icon: '🌺', sandboxPrice: '$0.99 (Sandbox)', color: '#fb7185', desc: 'Optional cosmetic pack (Hat + Glider + Trail) — Sandbox only' }
];

export const GLIDERS = [
  { id: 'citrus', name: 'Citrus Para-Slice', icon: '🍊', unlockLevel: 1, color: '#fb923c' },
  { id: 'melon', name: 'Melon Canopy', icon: '🍉', unlockLevel: 2, color: '#ef4444' },
  { id: 'waffle', name: 'Waffle Wing', icon: '🧇', unlockLevel: 3, color: '#f59e0b' },
  { id: 'rainbow', name: 'Rainbow Ribbon', icon: '🌈', unlockLevel: 4, color: '#a855f7' }
];

const DAILY_CHALLENGES = [
  { id: 'crates_3', title: 'Crate Crusher', desc: 'Open 3 in-match Loot Crates', target: 3, stat: 'crates', rewardXp: 250, rewardStars: 3 },
  { id: 'elims_4', title: 'Juicy Sharpshooter', desc: 'Score 4 Eliminations', target: 4, stat: 'elims', rewardXp: 300, rewardStars: 3 },
  { id: 'combo_2', title: 'Combo Streaker', desc: 'Hit a 2x+ Combo Streak', target: 2, stat: 'combo', rewardXp: 250, rewardStars: 2 },
  { id: 'win_1', title: 'Island Champion', desc: 'Win a Battle Royale match', target: 1, stat: 'wins', rewardXp: 400, rewardStars: 4 }
];

const STREAK_REWARDS = [
  { day: 1, xp: 100, stars: 1, label: '+100 XP · 1★' },
  { day: 2, xp: 150, stars: 2, label: '+150 XP · 2★' },
  { day: 3, xp: 200, stars: 2, label: '+200 XP · 2★' },
  { day: 4, xp: 250, stars: 3, label: '+250 XP · 3★' },
  { day: 5, xp: 300, stars: 3, label: '+300 XP · 3★' },
  { day: 6, xp: 400, stars: 4, label: '+400 XP · 4★' },
  { day: 7, xp: 600, stars: 5, label: '+600 XP · 5★' }
];

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function dayIndex(str) {
  const [y, m, d] = str.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function xpForLevel(lvl) {
  return 200 + (lvl - 1) * 140;
}

export class Progression {
  constructor() {
    this.data = this.load();
    this.refreshDaily();
  }

  defaultData() {
    const today = todayStr();
    return {
      xp: 0,
      level: 1,
      stars: 0,
      equippedCostume: 'classic',
      equippedGlider: 'citrus',
      sandboxUnlocked: [],
      streakDays: 1,
      lastStreakClaim: '',
      lastVisitDate: today,
      dailyDate: today,
      dailyProgress: 0,
      dailyClaimed: false,
      bests: {
        mostElims: 0,
        bestCombo: 0,
        fastestWinSec: 0,
        totalWins: 0,
        totalCrates: 0,
        totalMatches: 0
      }
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.defaultData();
      const parsed = JSON.parse(raw);
      return {
        ...this.defaultData(),
        ...parsed,
        bests: { ...this.defaultData().bests, ...(parsed.bests || {}) }
      };
    } catch {
      return this.defaultData();
    }
  }

  save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data)); } catch {}
  }

  refreshDaily() {
    const today = todayStr();
    if (this.data.dailyDate !== today) {
      const diff = dayIndex(today) - dayIndex(this.data.lastVisitDate || today);
      if (diff === 1) {
        this.data.streakDays = Math.min(7, (this.data.streakDays || 1) + 1);
      } else if (diff > 1) {
        this.data.streakDays = 1;
      }
      this.data.dailyDate = today;
      this.data.dailyProgress = 0;
      this.data.dailyClaimed = false;
      this.data.lastVisitDate = today;
      this.save();
    }
  }

  getDailyChallenge() {
    const idx = Math.abs(dayIndex(this.data.dailyDate || todayStr())) % DAILY_CHALLENGES.length;
    return DAILY_CHALLENGES[idx];
  }

  canClaimDailyStreak() {
    return this.data.lastStreakClaim !== todayStr();
  }

  claimDailyStreak() {
    if (!this.canClaimDailyStreak()) return null;
    const reward = STREAK_REWARDS[(this.data.streakDays - 1) % STREAK_REWARDS.length];
    this.data.lastStreakClaim = todayStr();
    const res = this.addXp(reward.xp, reward.stars);
    this.save();
    return { ...reward, ...res };
  }

  getStreakRewards() {
    return STREAK_REWARDS;
  }

  isCostumeUnlocked(id) {
    const c = COSTUMES.find(x => x.id === id);
    if (!c) return false;
    if (c.sandboxPrice) return this.data.sandboxUnlocked.includes(id);
    return this.data.level >= c.unlockLevel;
  }

  isGliderUnlocked(id) {
    const g = GLIDERS.find(x => x.id === id);
    return g ? this.data.level >= g.unlockLevel : false;
  }

  unlockSandboxItem(id) {
    if (!this.data.sandboxUnlocked.includes(id)) {
      this.data.sandboxUnlocked.push(id);
    }
    this.data.equippedCostume = id;
    this.save();
  }

  equipCostume(id) {
    if (this.isCostumeUnlocked(id)) {
      this.data.equippedCostume = id;
      this.save();
    }
  }

  equipGlider(id) {
    if (this.isGliderUnlocked(id)) {
      this.data.equippedGlider = id;
      this.save();
    }
  }

  addXp(amount, stars = 0) {
    this.data.xp += amount;
    this.data.stars += stars;
    let leveledUp = false;
    while (this.data.xp >= xpForLevel(this.data.level)) {
      this.data.xp -= xpForLevel(this.data.level);
      this.data.level += 1;
      leveledUp = true;
    }
    this.save();
    return { leveledUp, level: this.data.level, xp: this.data.xp, nextXp: xpForLevel(this.data.level) };
  }

  recordMatch({ won, elims, maxCombo, cratesOpened, durationSec }) {
    const b = this.data.bests;
    b.totalMatches += 1;
    b.totalCrates += cratesOpened;
    if (elims > b.mostElims) b.mostElims = elims;
    if (maxCombo > b.bestCombo) b.bestCombo = maxCombo;
    if (won) {
      b.totalWins += 1;
      if (!b.fastestWinSec || durationSec < b.fastestWinSec) {
        b.fastestWinSec = Math.max(1, Math.round(durationSec));
      }
    }

    // Update daily challenge
    const ch = this.getDailyChallenge();
    let inc = 0;
    if (ch.stat === 'crates') inc = cratesOpened;
    else if (ch.stat === 'elims') inc = elims;
    else if (ch.stat === 'combo') inc = maxCombo >= ch.target ? ch.target : 0;
    else if (ch.stat === 'wins') inc = won ? 1 : 0;

    let dailyJustCompleted = false;
    if (!this.data.dailyClaimed && inc > 0) {
      if (ch.stat === 'combo') {
        this.data.dailyProgress = Math.max(this.data.dailyProgress, inc);
      } else {
        this.data.dailyProgress = Math.min(ch.target, this.data.dailyProgress + inc);
      }
      if (this.data.dailyProgress >= ch.target) {
        this.data.dailyClaimed = true;
        dailyJustCompleted = true;
      }
    }

    // Compute stars (1 to 3) and XP
    let stars = 1;
    if (won || elims >= 3 || cratesOpened >= 2) stars = 2;
    if (won && (elims >= 2 || maxCombo >= 2)) stars = 3;

    let earnedXp = 80 + elims * 45 + cratesOpened * 25 + maxCombo * 30 + (won ? 160 : 0);
    let bonusStars = stars;
    if (dailyJustCompleted) {
      earnedXp += ch.rewardXp;
      bonusStars += ch.rewardStars;
    }

    const lvlRes = this.addXp(earnedXp, bonusStars);
    this.save();
    return {
      earnedXp,
      stars,
      dailyJustCompleted,
      dailyChallenge: ch,
      ...lvlRes
    };
  }
}
