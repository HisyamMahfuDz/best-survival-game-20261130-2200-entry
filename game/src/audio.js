// Emberhold — all sound is synthesized with WebAudio, no audio files: a tiny
// synth with named sounds (chop, pickup, bite, craft, dawn, wolf howl, win,
// lose) plus a soft wind-and-crickets bed that follows day and night.
export class SoundFX {
  constructor() {
    this.context = null;
    this.muted = false;
    this.bed = null;
  }

  ensure() {
    if (!this.context) {
      try {
        const Ctor = window.AudioContext ?? window.webkitAudioContext;
        this.context = new Ctor();
      } catch {
        this.context = null;
      }
    }
    if (this.context && this.context.state === 'suspended') void this.context.resume();
    return this.context;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type, vol, slideTo) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  noise(dur, vol, lowpass) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  chop() { this.noise(0.09, 0.25, 900); this.tone(140, 0.08, 'square', 0.08, 70); }
  pickup() { this.tone(620, 0.09, 'sine', 0.16, 940); }
  eat() { this.tone(300, 0.12, 'triangle', 0.18, 180); this.tone(420, 0.1, 'triangle', 0.12, 260); }
  craft() { this.tone(392, 0.12, 'triangle', 0.16); setTimeout(() => this.tone(523, 0.16, 'triangle', 0.16), 90); }
  hurt() { this.tone(180, 0.22, 'sawtooth', 0.2, 60); this.noise(0.15, 0.18, 500); }
  wolfDie() { this.tone(320, 0.3, 'sawtooth', 0.14, 60); }
  howl() { this.tone(520, 0.9, 'sine', 0.07, 780); setTimeout(() => this.tone(780, 0.7, 'sine', 0.05, 520), 350); }
  dawn() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'triangle', 0.14), i * 110)); }
  nightfall() { this.tone(220, 0.5, 'sine', 0.12, 110); }
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 'triangle', 0.16), i * 130)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.45, 'sine', 0.15), i * 150)); }
  click() { this.tone(880, 0.05, 'sine', 0.1); }
}
