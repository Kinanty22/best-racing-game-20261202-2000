// Procedural WebAudio sounds, lazy-initialised on the first gesture so the
// page never tries to play audio before the player interacts. Every sound is
// synthesised (oscillators + filtered noise); no audio files, no network.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.noiseBuf = null;
    this.muted = false;
    this.rumble = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.16;
      this.master.connect(this.ctx.destination);
      // Shared noise buffer (2 s of white noise).
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      // Engine: two detuned saws through a lowpass, pitch follows speed.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 28;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 700;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filt);
      this.engineOsc2.connect(filt);
      filt.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
      this.engineOsc2.start();
      // Lava rumble: looped noise through a very low lowpass.
      const rumbleSrc = this.ctx.createBufferSource();
      rumbleSrc.buffer = this.noiseBuf;
      rumbleSrc.loop = true;
      const rFilt = this.ctx.createBiquadFilter();
      rFilt.type = 'lowpass';
      rFilt.frequency.value = 90;
      this.rumble = this.ctx.createGain();
      this.rumble.gain.value = 0.5;
      rumbleSrc.connect(rFilt);
      rFilt.connect(this.rumble);
      this.rumble.connect(this.master);
      rumbleSrc.start();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.16;
  }

  engine(speed01, boosting, drifting) {
    if (!this.ctx || !this.engineGain) return;
    const t = this.ctx.currentTime;
    const base = 52 + speed01 * 165;
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(base * 0.5 + 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(
      0.05 + speed01 * 0.075 + (boosting ? 0.04 : 0) + (drifting ? 0.02 : 0), t, 0.08);
  }

  blip(freq, dur, type, vol, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  chime() { // checkpoint
    this.blip(880, 0.12, 'sine', 0.22);
    this.blip(1318, 0.18, 'sine', 0.18, 0.09);
  }

  countdown(final) {
    this.blip(final ? 1046 : 659, final ? 0.4 : 0.14, 'square', 0.16);
  }

  boost() { // whoosh: swept band-passed noise
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.55);
  }

  spin() { // lava hit: low thud + noise burst
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.55);
    this.blip(70, 0.4, 'sine', 0.35);
  }

  fanfare() { // finish: little ascending arpeggio
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.blip(n, 0.22, 'triangle', 0.22, i * 0.13));
    this.blip(1318, 0.5, 'triangle', 0.2, 0.55);
  }
}
