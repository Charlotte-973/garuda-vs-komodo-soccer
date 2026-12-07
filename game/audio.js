// audio.js — every sound is synthesized with WebAudio. No audio files, no network.
// The context is created lazily on the first user gesture (keyboard / mouse), so
// headless screenshot runs stay silent and never throw.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.crowdLevel = 0; // 0..1, the background murmur follows the excitement
    this._crowdNodes = null;
  }

  /** Call from a user gesture. Safe to call repeatedly; safe with no audio device. */
  unlock() {
    if (this.ctx || this.muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this._startCrowdBed();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  _now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx) return;
    const t0 = this._now();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur, vol, filterFreq, type = 'bandpass') {
    if (!this.ctx) return;
    const t0 = this._now();
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /** A low thump when a foot meets the ball; power 0..1 sets the weight. */
  kick(power = 0.6) {
    this._tone(150, 0.09, 'sine', 0.5 * power + 0.2, 55);
    this._noise(0.06, 0.25 * power, 900, 'lowpass');
  }

  /** Referee whistle: one blast, or three short blasts for full time. */
  whistle(blasts = 1) {
    if (!this.ctx) return;
    for (let i = 0; i < blasts; i++) {
      const delay = i * 0.28;
      setTimeout(() => this._tone(2350, 0.22, 'square', 0.12), delay * 1000);
      setTimeout(() => this._tone(2450, 0.22, 'square', 0.08), delay * 1000);
    }
  }

  /** The crowd erupts: a swelling cheer that fades over two seconds. */
  cheer() {
    this._noise(2.2, 0.55, 1100);
    this._noise(1.4, 0.3, 2400);
    this._tone(660, 0.5, 'sine', 0.05, 990);
  }

  /** A short disappointed groan when a shot misses. */
  groan() {
    this._noise(0.7, 0.16, 500, 'lowpass');
    this._tone(220, 0.6, 'sawtooth', 0.04, 140);
  }

  /** UI click for menus and restart. */
  click() {
    this._tone(880, 0.05, 'triangle', 0.12);
  }

  /** A looping crowd murmur whose volume follows the match excitement. */
  _startCrowdBed() {
    if (!this.ctx || this._crowdNodes) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.4;
    const g = this.ctx.createGain();
    g.gain.value = 0.0;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
    this._crowdNodes = { gain: g };
  }

  /** Call every frame with the match excitement (0..1). */
  setCrowd(level) {
    this.crowdLevel = level;
    if (this._crowdNodes && this.ctx) {
      const target = 0.02 + level * 0.06;
      this._crowdNodes.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
    }
  }
}
