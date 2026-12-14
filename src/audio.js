// Звук: всё синтезируется в WebAudio, ни одного файла.

export class AudioFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.started = false;
  }

  start() {
    if (this.started) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    this.noiseBuf = this._noise(2.0);
    this.started = true;
    this._ambient();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  _noise(seconds) {
    const n = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _noiseSrc() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    return s;
  }

  _env(gain, t0, peak, attack, decay) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  _tone({ type = 'sine', f0, f1, dur, peak = 0.3, delay = 0, attack = 0.005 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    this._env(g, t0, peak, attack, dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noiseHit({ dur = 0.12, peak = 0.3, freq = 1200, q = 1, type = 'bandpass', sweep = null, delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this._noiseSrc();
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    this._env(g, t0, peak, 0.004, dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  // ---------- выстрелы ----------
  seed() {
    this._noiseHit({ dur: 0.07, peak: 0.26, freq: 2600, q: 2.2, sweep: 900 });
    this._tone({ type: 'square', f0: 480, f1: 160, dur: 0.06, peak: 0.08 });
  }

  goo() {
    this._tone({ type: 'sine', f0: 320, f1: 70, dur: 0.26, peak: 0.42 });
    this._noiseHit({ dur: 0.2, peak: 0.18, freq: 700, q: 0.8, type: 'lowpass', sweep: 200 });
  }

  launch() {
    this._tone({ type: 'sine', f0: 150, f1: 45, dur: 0.28, peak: 0.45 });
    this._noiseHit({ dur: 0.16, peak: 0.2, freq: 900, q: 0.6, type: 'lowpass', sweep: 200 });
  }

  boom() {
    this._noiseHit({ dur: 0.75, peak: 0.55, freq: 420, q: 0.4, type: 'lowpass', sweep: 60 });
    this._tone({ type: 'sine', f0: 110, f1: 28, dur: 0.7, peak: 0.5 });
    this._noiseHit({ dur: 0.3, peak: 0.25, freq: 2400, q: 0.8, sweep: 700, delay: 0.02 });
  }

  // ---------- попадания ----------
  hit() {
    this._tone({ type: 'square', f0: 900, f1: 520, dur: 0.045, peak: 0.12 });
  }

  splat() {
    this._noiseHit({ dur: 0.18, peak: 0.28, freq: 1100, q: 0.5, type: 'lowpass', sweep: 180 });
    this._tone({ type: 'sine', f0: 240, f1: 60, dur: 0.2, peak: 0.22 });
  }

  hurt() {
    this._tone({ type: 'sawtooth', f0: 180, f1: 70, dur: 0.26, peak: 0.3 });
    this._noiseHit({ dur: 0.16, peak: 0.18, freq: 600, q: 0.7, type: 'lowpass', sweep: 140 });
  }

  reload() {
    this._noiseHit({ dur: 0.04, peak: 0.16, freq: 2200, q: 2 });
    this._noiseHit({ dur: 0.05, peak: 0.2, freq: 1300, q: 2, delay: 0.14 });
  }

  switchWeapon() {
    this._noiseHit({ dur: 0.05, peak: 0.14, freq: 1700, q: 2 });
  }

  jump() {
    this._tone({ type: 'triangle', f0: 320, f1: 560, dur: 0.12, peak: 0.1 });
  }

  land() {
    this._noiseHit({ dur: 0.1, peak: 0.16, freq: 320, q: 0.6, type: 'lowpass', sweep: 90 });
  }

  pickup() {
    this._tone({ type: 'triangle', f0: 620, f1: 940, dur: 0.1, peak: 0.16 });
    this._tone({ type: 'triangle', f0: 940, f1: 1320, dur: 0.12, peak: 0.14, delay: 0.08 });
  }

  waveHorn() {
    this._tone({ type: 'sawtooth', f0: 140, f1: 140, dur: 0.42, peak: 0.16, attack: 0.05 });
    this._tone({ type: 'sawtooth', f0: 210, f1: 210, dur: 0.42, peak: 0.12, attack: 0.05, delay: 0.1 });
    this._tone({ type: 'sawtooth', f0: 118, f1: 90, dur: 0.5, peak: 0.14, attack: 0.05, delay: 0.42 });
  }

  waveClear() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this._tone({ type: 'triangle', f0: f, f1: f, dur: 0.16, peak: 0.14, delay: i * 0.09 }));
  }

  death() {
    this._tone({ type: 'sawtooth', f0: 220, f1: 40, dur: 1.1, peak: 0.3 });
    this._noiseHit({ dur: 0.9, peak: 0.2, freq: 500, q: 0.5, type: 'lowpass', sweep: 80, delay: 0.05 });
  }

  _ambient() {
    // низкий гул подвала
    const t0 = this.ctx.currentTime;
    const src = this._noiseSrc();
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 120;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 2.5);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);

    const hum = this.ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 50;
    const hg = this.ctx.createGain();
    hg.gain.value = 0.03;
    hum.connect(hg).connect(this.master);
    hum.start(t0);
  }
}
