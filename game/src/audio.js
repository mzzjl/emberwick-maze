// Tiny WebAudio synth: every sound is an oscillator envelope, no audio files.
// The context is created on the first user gesture, as browsers require.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  wake() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  tone(freq, seconds, type = "sine", gain = 0.08, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  step() {
    this.tone(180 + Math.random() * 40, 0.06, "triangle", 0.025);
  }

  bump() {
    this.tone(90, 0.09, "square", 0.03, 0, 60);
  }

  seed(count) {
    const base = 523 * Math.pow(1.122, count);
    this.tone(base, 0.16, "sine", 0.09);
    this.tone(base * 1.5, 0.22, "sine", 0.07, 0.09);
  }

  gateOpen() {
    [392, 523, 659, 784].forEach((freq, i) => this.tone(freq, 0.3, "triangle", 0.08, i * 0.11));
  }

  hurt() {
    this.tone(220, 0.25, "sawtooth", 0.06, 0, 110);
  }

  flare() {
    this.tone(880, 0.4, "sine", 0.07, 0, 1760);
    this.tone(1320, 0.3, "triangle", 0.05, 0.08, 2200);
  }

  chalk() {
    this.tone(1200, 0.05, "square", 0.02);
  }

  levelClear() {
    [523, 659, 784, 1047].forEach((freq, i) => this.tone(freq, 0.35, "triangle", 0.09, i * 0.13));
  }

  gameOver() {
    [392, 330, 262, 196].forEach((freq, i) => this.tone(freq, 0.4, "triangle", 0.08, i * 0.18));
  }
}
