// audio.js — every sound is synthesized with the Web Audio API.
// No audio files, no network. Everything is guarded so the game runs
// fine (and screenshots render) with no audio at all.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.musicTimer = null;
    this.musicStep = 0;
    this.muted = false;
  }

  // Call from a user gesture (click / keydown). Safe to call repeatedly.
  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.16;
        this.musicGain.connect(this.master);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { /* audio is optional */ }
  }

  get ok() { return !!this.ctx && !this.muted; }

  _osc(type, freq, t0, dur, vol, slideTo) {
    if (!this.ok) return;
    try {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }

  _noise(t0, dur, vol, filterFreq, type = 'lowpass') {
    if (!this.ok) return;
    try {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = type; f.frequency.value = filterFreq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0);
    } catch (e) { /* ignore */ }
  }

  _now() { return this.ctx ? this.ctx.currentTime : 0; }

  shot() { // Vex pistol crack
    if (!this.ok) return;
    const t = this._now();
    this._noise(t, 0.12, 0.55, 3200, 'highpass');
    this._osc('square', 220, t, 0.07, 0.22, 55);
  }

  bolt() { // Umbra arcane bolt — eerie zap
    if (!this.ok) return;
    const t = this._now();
    this._osc('sawtooth', 880, t, 0.22, 0.16, 180);
    this._osc('sine', 1320, t, 0.18, 0.10, 320);
    this._noise(t, 0.15, 0.08, 2400, 'bandpass');
  }

  meteor() {
    if (!this.ok) return;
    const t = this._now();
    this._osc('sawtooth', 160, t, 0.6, 0.22, 45);
    this._noise(t, 0.5, 0.22, 500);
  }

  super() { // super activation: rising sting + deep boom
    if (!this.ok) return;
    const t = this._now();
    this._osc('sawtooth', 110, t, 0.35, 0.2, 660);
    this._osc('square', 440, t + 0.05, 0.3, 0.1, 880);
    this._noise(t + 0.28, 0.5, 0.4, 300);
    this._osc('sine', 90, t + 0.28, 0.55, 0.4, 38);
  }

  hit(heavy) { // impact thud + crunch
    if (!this.ok) return;
    const t = this._now();
    this._noise(t, heavy ? 0.16 : 0.09, heavy ? 0.5 : 0.32, 900);
    this._osc('triangle', heavy ? 140 : 180, t, 0.12, 0.3, 60);
  }

  block() { // metallic clang
    if (!this.ok) return;
    const t = this._now();
    this._osc('square', 1240, t, 0.1, 0.12, 1180);
    this._osc('square', 1860, t, 0.08, 0.07, 1800);
    this._noise(t, 0.06, 0.12, 5000, 'highpass');
  }

  jump() { if (!this.ok) return; this._osc('sine', 300, this._now(), 0.12, 0.08, 520); }
  dodge() { if (!this.ok) return; this._noise(this._now(), 0.18, 0.14, 1200, 'bandpass'); }
  ko() {
    if (!this.ok) return;
    const t = this._now();
    this._osc('sawtooth', 220, t, 0.5, 0.25, 40);
    this._noise(t, 0.4, 0.3, 700);
  }

  win() { // little noir victory sting
    if (!this.ok) return;
    const t = this._now();
    const notes = [220, 261.6, 329.6, 440];
    notes.forEach((f, i) => this._osc('triangle', f, t + i * 0.13, 0.35, 0.18));
    this._osc('sine', 110, t, 0.8, 0.14, 108);
  }

  round() { // "FIGHT!" bell
    if (!this.ok) return;
    const t = this._now();
    this._osc('square', 660, t, 0.1, 0.14);
    this._osc('square', 880, t + 0.1, 0.22, 0.14);
  }

  crowd() { // brief crowd swell
    if (!this.ok) return;
    const t = this._now();
    this._noise(t, 0.9, 0.1, 800, 'bandpass');
    this._noise(t + 0.15, 0.7, 0.07, 1200, 'bandpass');
  }

  // --- Dark jazzy noir loop: slow Am swing, walking bass, soft ride. ---
  startMusic() {
    if (!this.ok || this.musicTimer) return;
    // Am - Dm - E7 - Am (one bar each, 4 beats, ~92bpm swing)
    const chords = [
      [57, 60, 64],   // Am
      [50, 53, 57],   // Dm
      [52, 56, 59],   // E7
      [57, 60, 64],   // Am
    ];
    const roots = [45, 38, 40, 45];
    const beat = 60 / 92;
    const barLen = beat * 4;
    this.musicStep = 0;
    const tick = () => {
      if (!this.ok) return;
      try {
        const t0 = this.ctx.currentTime + 0.08;
        const bar = Math.floor(this.musicStep / 4) % 4;
        const stepInBar = this.musicStep % 4;
        const chord = chords[bar];
        const root = roots[bar];
        // walking bass on beats
        const bassNote = [0, 7, 5, 7][stepInBar];
        this._note('triangle', this._midi(root + bassNote), t0, beat * 0.9, 0.22, this.musicGain);
        // chord stab on beat 1 and the "and" of 2
        if (stepInBar === 0 || stepInBar === 2) {
          chord.forEach(m => this._note('sine', this._midi(m + 12), t0, beat * 0.7, 0.05, this.musicGain));
        }
        // ride tick
        this._hat(t0, 0.03);
        if (stepInBar === 1 || stepInBar === 3) this._hat(t0 + beat * 0.5, 0.02);
        // sparse noir melody note every other bar
        if (this.musicStep % 8 === 6) {
          const mel = [76, 74, 72, 71][Math.floor(this.musicStep / 8) % 4];
          this._note('sine', this._midi(mel), t0, beat * 1.6, 0.07, this.musicGain);
        }
        this.musicStep++;
      } catch (e) { /* ignore */ }
    };
    tick();
    this.musicTimer = setInterval(tick, (60 / 92) * 1000);
  }

  _midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  _note(type, freq, t0, dur, vol, dest) {
    try {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(dest || this.master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }

  _hat(t0, dur) {
    try {
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
      const g = this.ctx.createGain(); g.gain.value = 0.12;
      src.connect(f); f.connect(g); g.connect(this.musicGain);
      src.start(t0);
    } catch (e) { /* ignore */ }
  }

  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  }
}
