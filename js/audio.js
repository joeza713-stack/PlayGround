/**
 * Fully procedural audio: a gentle Thai-inspired pentatonic score, forest wind,
 * and synthesized combat / UI sound effects. No external audio files needed.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.started = false;
    this.nextNote = 0;
    this.noteIndex = 0;
    this.nextGong = 0;
    this.scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99]; // D major pentatonic
    this.walkDir = 1;
  }

  init() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.62;
      this.master.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.34;
      this.musicGain.connect(this.master);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.72;
      this.sfxGain.connect(this.master);

      // soft stereo-ish feedback delay for plucked melody
      this.delay = this.ctx.createDelay(1.0);
      this.delay.delayTime.value = 0.36;
      this.delayGain = this.ctx.createGain();
      this.delayGain.gain.value = 0.22;
      this.delay.connect(this.delayGain);
      this.delayGain.connect(this.delay);
      this.delayGain.connect(this.musicGain);

      this.startAmbience();
      this.nextNote = this.ctx.currentTime + 0.6;
      this.nextGong = this.ctx.currentTime + 2.0;
      this.started = true;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (err) {
      console.warn('Audio unavailable', err);
    }
  }

  startAmbience() {
    const ctx = this.ctx;
    // warm drone (two detuned low oscillators)
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.055;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.4;
    droneGain.connect(lp);
    lp.connect(this.musicGain);
    for (const [f, det, vol] of [[73.42, -5, 0.55], [110.0, 6, 0.35], [146.83, 4, 0.22]]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.value = vol;
      o.connect(g);
      g.connect(droneGain);
      o.start();
    }
    // slow LFO on drone filter for a breathing pad
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 130;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();

    // forest wind: looping noise buffer through band-pass filter
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620;
    bp.Q.value = 0.55;
    const ng = ctx.createGain();
    ng.gain.value = 0.075;
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.musicGain);
    noise.start();
    const wlfo = ctx.createOscillator();
    wlfo.frequency.value = 0.11;
    const wlg = ctx.createGain();
    wlg.gain.value = 220;
    wlfo.connect(wlg);
    wlg.connect(bp.frequency);
    wlfo.start();
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Called every frame; schedules gentle plucks & occasional gong. */
  update() {
    if (!this.started || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    if (now >= this.nextNote) {
      // random walk over the pentatonic scale, occasional rests
      if (Math.random() < 0.82) {
        if (Math.random() < 0.45) this.walkDir = Math.random() < 0.5 ? 1 : -1;
        this.noteIndex += this.walkDir * (Math.random() < 0.35 ? 2 : 1);
        if (this.noteIndex < 0) { this.noteIndex = 0; this.walkDir = 1; }
        if (this.noteIndex > this.scale.length - 1) { this.noteIndex = this.scale.length - 1; this.walkDir = -1; }
        const f = this.scale[this.noteIndex];
        this.pluck(f, 0.16 + Math.random() * 0.08, now, 1.15);
        if (Math.random() < 0.28) this.pluck(f * 2, 0.06, now + 0.045, 0.8);
      }
      this.nextNote = now + 0.52 + Math.random() * 0.48;
    }
    if (now >= this.nextGong) {
      this.gong(now);
      this.nextGong = now + 13 + Math.random() * 7;
    }
  }

  pluck(freq, vol, when, dur = 1.2) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2.005;
    const g = ctx.createGain();
    const g2 = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
    g2.gain.setValueAtTime(0, when);
    g2.gain.linearRampToValueAtTime(vol * 0.25, when + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0005, when + dur * 0.45);
    o.connect(g); o2.connect(g2);
    g.connect(this.musicGain); g2.connect(this.musicGain);
    g.connect(this.delay); g2.connect(this.delay);
    o.start(when); o2.start(when);
    o.stop(when + dur + 0.05); o2.stop(when + dur + 0.05);
  }

  gong(when) {
    const ctx = this.ctx;
    for (const [f, v] of [[73.42, 0.2], [146.8, 0.07], [221.0, 0.035]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(v, when + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0006, when + 6.5);
      o.connect(g); g.connect(this.musicGain);
      o.start(when); o.stop(when + 6.6);
    }
  }

  /* ---------------- SFX primitives ---------------- */
  tone({ freq = 440, dur = 0.2, type = 'sine', vol = 0.2, when = 0, slideTo = null, slideTime = null, filter = null, filterTo = null, q = 1 }) {
    if (!this.started || !this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + (slideTime || dur));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.018, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    let last = o;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = q;
      f.frequency.setValueAtTime(filter, t0);
      if (filterTo) f.frequency.exponentialRampToValueAtTime(filterTo, t0 + dur);
      o.connect(f);
      last = f;
    }
    last.connect(g);
    g.connect(this.sfxGain);
    o.start(t0);
    o.stop(t0 + dur + 0.04);
  }

  noise({ dur = 0.15, vol = 0.2, freq = 1200, freqTo = null, q = 1.2, type = 'bandpass', when = 0 }) {
    if (!this.started || !this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxGain);
    src.start(t0);
  }

  uiClick() { this.tone({ freq: 660, dur: 0.07, type: 'triangle', vol: 0.12 }); }
  swing(combo = 0) {
    this.noise({ dur: 0.16, vol: 0.28, freq: combo ? 1900 : 1300, freqTo: combo ? 500 : 800, q: 1.4 });
    this.tone({ freq: combo ? 520 : 420, dur: 0.1, type: 'triangle', vol: 0.05, slideTo: 180 });
  }
  hit(crit = false) {
    this.noise({ dur: 0.1, vol: 0.32, freq: 380, freqTo: 120, q: 0.8, type: 'lowpass' });
    this.tone({ freq: crit ? 880 : 660, dur: 0.22, type: 'triangle', vol: 0.17, slideTo: crit ? 440 : 330 });
    if (crit) this.tone({ freq: 1320, dur: 0.16, type: 'sine', vol: 0.1, when: 0.03 });
  }
  hurt() {
    this.tone({ freq: 220, dur: 0.28, type: 'sawtooth', vol: 0.16, slideTo: 80, filter: 900, filterTo: 280 });
    this.noise({ dur: 0.14, vol: 0.2, freq: 260, type: 'lowpass' });
  }
  coin() {
    this.tone({ freq: 1175, dur: 0.11, type: 'triangle', vol: 0.12 });
    this.tone({ freq: 1568, dur: 0.18, type: 'triangle', vol: 0.1, when: 0.055 });
  }
  xp() {
    this.tone({ freq: 587, dur: 0.14, type: 'sine', vol: 0.08 });
    this.tone({ freq: 880, dur: 0.2, type: 'sine', vol: 0.07, when: 0.06 });
  }
  gather() {
    this.noise({ dur: 0.12, vol: 0.13, freq: 2600, freqTo: 1200, q: 0.9 });
    this.tone({ freq: 700, dur: 0.18, type: 'sine', vol: 0.09, slideTo: 1000 });
  }
  chop() {
    this.noise({ dur: 0.09, vol: 0.32, freq: 620, freqTo: 200, q: 0.8, type: 'lowpass' });
    this.tone({ freq: 156, dur: 0.16, type: 'triangle', vol: 0.2, slideTo: 92 });
  }
  plant() {
    this.noise({ dur: 0.13, vol: 0.16, freq: 420, type: 'lowpass' });
    this.tone({ freq: 392, dur: 0.14, type: 'sine', vol: 0.08, slideTo: 523 });
  }
  harvest() {
    this.noise({ dur: 0.16, vol: 0.14, freq: 2400, q: 0.8 });
    this.tone({ freq: 523, dur: 0.14, type: 'triangle', vol: 0.1 });
    this.tone({ freq: 784, dur: 0.2, type: 'triangle', vol: 0.1, when: 0.08 });
  }
  levelUp() {
    [0, 0.1, 0.2, 0.32, 0.46].forEach((when, i) => {
      this.tone({ freq: [440, 554, 659, 880, 1108][i], dur: 0.5, type: 'triangle', vol: 0.14, when });
    });
    this.noise({ dur: 0.6, vol: 0.08, freq: 2500, freqTo: 5200, q: 0.7, type: 'bandpass' });
  }
  dodge() {
    this.noise({ dur: 0.2, vol: 0.2, freq: 520, freqTo: 1600, q: 1.0 });
  }
  tired() {
    this.noise({ dur: 0.16, vol: 0.13, freq: 300, type: 'lowpass' });
    this.tone({ freq: 180, dur: 0.16, type: 'sine', vol: 0.07, slideTo: 110 });
  }
  heal() {
    [659, 880, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.34, type: 'sine', vol: 0.1, when: i * 0.07 }));
  }
  boar() {
    this.tone({ freq: 130, dur: 0.22, type: 'sawtooth', vol: 0.13, slideTo: 82, filter: 520, filterTo: 260 });
    this.noise({ dur: 0.18, vol: 0.13, freq: 320, type: 'lowpass', when: 0.05 });
  }
  ghostCast() {
    this.tone({ freq: 620, dur: 0.55, type: 'sine', vol: 0.1, slideTo: 240 });
    this.tone({ freq: 880, dur: 0.5, type: 'triangle', vol: 0.05, slideTo: 330, when: 0.04 });
  }
  ghostHit() {
    this.tone({ freq: 420, dur: 0.32, type: 'sine', vol: 0.15, slideTo: 620 });
    this.noise({ dur: 0.2, vol: 0.12, freq: 1600, freqTo: 800 });
  }
  ghostDie() {
    [0, 0.08, 0.16, 0.26].forEach((w, i) => this.tone({ freq: [740, 622, 523, 392][i], dur: 0.5, type: 'sine', vol: 0.09, when: w, slideTo: [523, 440, 330, 220][i] }));
  }
  death() {
    [0, 0.18, 0.36].forEach((w, i) => this.tone({ freq: [330, 262, 196][i], dur: 0.7, type: 'triangle', vol: 0.16, when: w, slideTo: [196, 147, 98][i] }));
  }
  quest() {
    [0, 0.12, 0.24, 0.42].forEach((w, i) => this.tone({ freq: [523, 659, 784, 1046][i], dur: 0.7, type: 'triangle', vol: 0.14, when: w }));
    this.gong(this.ctx ? this.ctx.currentTime : 0);
  }
  questReady() {
    this.tone({ freq: 784, dur: 0.25, type: 'triangle', vol: 0.13 });
    this.tone({ freq: 1046, dur: 0.4, type: 'triangle', vol: 0.13, when: 0.16 });
  }
  error() { this.tone({ freq: 160, dur: 0.16, type: 'square', vol: 0.06, filter: 500 }); }
  respawn() {
    [392, 523, 659].forEach((f, i) => this.tone({ freq: f, dur: 0.5, type: 'sine', vol: 0.1, when: i * 0.12 }));
  }
}
