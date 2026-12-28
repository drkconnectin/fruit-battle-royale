// Procedural cartoon sound effects for Fruit Royale (Web Audio API)
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  tone(freq, endFreq, dur, type = 'sine', gain = 0.14, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur, gain = 0.1, filterFreq = 1200, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(filterFreq, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  shoot(weaponId) {
    switch (weaponId) {
      case 'grape_popper':
        this.tone(540, 210, 0.08, 'triangle', 0.12);
        this.tone(820, 420, 0.05, 'sine', 0.06);
        break;
      case 'watermelon_bazooka':
        this.tone(180, 52, 0.28, 'sawtooth', 0.18);
        this.noise(0.2, 0.14, 420);
        break;
      case 'chili_burst':
        this.noise(0.18, 0.16, 1600);
        this.tone(320, 120, 0.16, 'sawtooth', 0.11);
        break;
      case 'jawbreaker_sniper':
        this.tone(1250, 220, 0.14, 'square', 0.12);
        this.noise(0.08, 0.14, 2800);
        break;
      case 'banana_boomerang':
        this.tone(360, 680, 0.14, 'sine', 0.11);
        this.tone(680, 340, 0.14, 'sine', 0.09, 0.1);
        break;
      case 'gummy_grenade':
        this.tone(260, 520, 0.12, 'triangle', 0.13);
        break;
      default:
        this.tone(480, 240, 0.09, 'triangle', 0.1);
    }
  }

  explosion() {
    this.tone(150, 38, 0.34, 'sawtooth', 0.2);
    this.noise(0.32, 0.2, 500);
  }

  hit(crit = false) {
    if (crit) {
      this.tone(1100, 1650, 0.09, 'triangle', 0.15);
      this.tone(1500, 2100, 0.08, 'sine', 0.1, 0.04);
    } else {
      this.tone(680, 920, 0.06, 'triangle', 0.11);
    }
  }

  elim(combo = 1) {
    const base = 440 * Math.pow(1.09, Math.min(combo, 6));
    this.tone(base, base * 1.25, 0.12, 'triangle', 0.15, 0);
    this.tone(base * 1.25, base * 1.5, 0.16, 'triangle', 0.16, 0.09);
    this.tone(base * 1.5, base * 2, 0.22, 'sine', 0.14, 0.18);
  }

  crateOpen() {
    this.tone(392, 523, 0.1, 'triangle', 0.14, 0);
    this.tone(523, 659, 0.1, 'triangle', 0.14, 0.08);
    this.tone(659, 784, 0.16, 'sine', 0.15, 0.16);
    this.tone(784, 1046, 0.22, 'sine', 0.14, 0.24);
  }

  jump() {
    this.tone(240, 560, 0.12, 'sine', 0.09);
  }

  bouncePad() {
    this.tone(220, 880, 0.22, 'sine', 0.16);
    this.tone(330, 1100, 0.18, 'triangle', 0.1, 0.05);
  }

  heal() {
    this.tone(520, 780, 0.14, 'sine', 0.12, 0);
    this.tone(660, 990, 0.18, 'sine', 0.12, 0.1);
  }

  victory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.tone(n, n * 1.02, 0.2, 'triangle', 0.15, i * 0.11));
  }
}
