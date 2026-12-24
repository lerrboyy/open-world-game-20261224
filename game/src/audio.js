// audio.js — tiny WebAudio synth: footsteps, coin chimes, a soft engine,
// delivery fanfares and a gentle pentatonic pad. No audio files at all.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startPad();
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  coin() { this.tone(1180, 0.12, 'triangle', 0.16); this.tone(1760, 0.2, 'triangle', 0.12, null, 0.06); }
  pickup() { this.tone(520, 0.14, 'triangle', 0.18, 780); }
  deliver() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.18, null, i * 0.11)); }
  splash() { this.tone(300, 0.25, 'sine', 0.10, 140); }
  step(run) { this.tone(run ? 150 : 120, 0.06, 'sine', 0.045, 80); }
  door() { this.tone(220, 0.1, 'square', 0.06, 160); }

  startPad() {
    // Slow wandering chords under everything, quiet enough to ignore.
    const roots = [220, 174.6, 196, 261.6];
    let bar = 0;
    const playBar = () => {
      if (!this.ctx) return;
      const root = roots[bar++ % roots.length];
      [1, 1.5, 2].forEach((m) => this.tone(root * m, 3.6, 'sine', 0.028));
      this.padTimer = setTimeout(playBar, 3600);
    };
    playBar();
  }

  setEngine(on, speedRatio) {
    if (!this.ctx) return;
    if (on && !this.engineOsc) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engineOsc.type = 'sawtooth';
      this.engineGain.gain.value = 0.0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
    }
    if (this.engineOsc) {
      const t = this.ctx.currentTime;
      this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 95, t, 0.08);
      this.engineGain.gain.setTargetAtTime(on && !this.muted ? 0.05 + speedRatio * 0.05 : 0, t, 0.1);
      if (!on) {
        const osc = this.engineOsc;
        this.engineOsc = null;
        setTimeout(() => { try { osc.stop(); } catch (e) { /* already stopped */ } }, 400);
      }
    }
  }
}
