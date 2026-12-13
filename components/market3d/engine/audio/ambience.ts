/*
 * Fresh Market 3D — procedural soundscape (no audio files).
 * A directional fountain, a crowd around the stalls, footsteps and a santur-like melody in
 * the Persian Shur mode (Karplus–Strong strings through a synthetic hall reverb).
 * Must be started from a user gesture (browser autoplay policy).
 */
export class Ambience {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private water!: GainNode;
  private waterFilter!: BiquadFilterNode;
  private waterPan?: StereoPannerNode;
  private crowd!: GainNode;
  private crowdPan?: StereoPannerNode;
  private texture!: AudioBuffer;
  private music!: GainNode;
  private reverb!: ConvolverNode;
  private timer?: ReturnType<typeof setInterval>;
  private noteTime = 0;
  private splashTime = 0;
  private nextSpatialUpdate = 0;
  private phrase: number[] = [];
  private muted = false;
  private narrating = false;
  private suspended = false;
  private degree = 0;
  private phase = Math.PI / 2;
  private strideVariation = 1;
  private lastFootfall = -1;

  get started() {
    return !!this.ctx;
  }

  start() {
    if (this.ctx) return;
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    let ctx: AudioContext;
    try {
      ctx = new AC();
    } catch {
      // Some mobile browsers limit the number of active contexts. Keep input usable.
      return;
    }
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.master.gain.setTargetAtTime(this.volume, ctx.currentTime, 0.45);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(3.2, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);

    // The fountain and short, non-looping contact sounds share one noise buffer.
    this.water = ctx.createGain();
    this.water.gain.value = 0.0;
    this.texture = this.noise(4, "white");
    const wn = ctx.createBufferSource();
    wn.buffer = this.texture;
    wn.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1400;
    bp.Q.value = 0.6;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 400;
    wn.connect(bp).connect(hp).connect(this.water);
    this.waterFilter = ctx.createBiquadFilter();
    this.waterFilter.type = "lowpass";
    this.waterFilter.frequency.value = 3600;
    this.water.connect(this.waterFilter);
    this.waterPan = this.panToMaster(this.waterFilter);
    wn.start();

    // A diffuse low murmur with a second, more distant group at a different tempo.
    this.crowd = ctx.createGain();
    this.crowd.gain.value = 0.05;
    this.crowdPan = this.panToMaster(this.crowd);
    const murmur = this.noise(6, "brown");
    for (const [pitch, tempo, rate] of [[380, 0.217, 1], [730, 0.143, 0.91]]) {
      const source = ctx.createBufferSource();
      source.buffer = murmur;
      source.loop = true;
      source.playbackRate.value = rate;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = pitch;
      band.Q.value = 1.1;
      const level = ctx.createGain();
      const lfo = ctx.createOscillator();
      lfo.frequency.value = tempo;
      const depth = ctx.createGain();
      depth.gain.value = 0.44;
      lfo.connect(depth).connect(level.gain);
      lfo.start();
      source.connect(band).connect(level).connect(this.crowd);
      source.start(0, Math.random() * 5);
    }

    // santur
    this.music = ctx.createGain();
    this.music.gain.value = 0.14;
    this.music.connect(this.master);
    this.music.connect(this.reverb);
    this.noteTime = ctx.currentTime + 1.2;
    this.splashTime = ctx.currentTime + 0.3;
    this.timer = setInterval(() => this.schedule(), 120);
  }

  setMuted(m: boolean) {
    if (m === this.muted) return;
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, m ? 0.02 : 0.25);
  }

  setNarrating(active: boolean) {
    this.narrating = active;
    if (this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, active ? 0.09 : 0.45);
  }

  private get volume() {
    return this.muted ? 0 : this.narrating ? 0.24 : 0.9;
  }

  private panToMaster(input: AudioNode, pan = 0) {
    const node = this.ctx!.createStereoPanner?.();
    if (node) {
      node.pan.value = pan;
      input.connect(node).connect(this.master);
    } else input.connect(this.master);
    return node;
  }

  /**
   * Distance moved on foot after collisions drives the camera and sound together.
   * One stride is 2π radians, with ground contacts at 0 and π even when muted.
   */
  update(x: number, z = 0, yaw = 0, walked = 0, dt = 1 / 60): number {
    const ctx = this.ctx;
    if (walked > 0 && dt > 0) {
      const speed = Math.min(5, walked / dt);
      const step = (0.44 + 0.19 * speed) * this.strideVariation;
      const old = this.phase;
      this.phase = (old + Math.PI * walked / step) % (2 * Math.PI);
      if ((old < Math.PI) !== (this.phase < Math.PI)) {
        this.strideVariation = 0.965 + Math.random() * 0.07;
        if (ctx && !this.muted && !this.suspended && ctx.state === "running" && ctx.currentTime - this.lastFootfall > 0.16) {
          this.lastFootfall = ctx.currentTime;
          this.footfall(this.phase < Math.PI ? -1 : 1, speed);
        }
      }
    }

    if (!ctx || this.muted || this.suspended || ctx.currentTime < this.nextSpatialUpdate) return this.phase;
    const t = ctx.currentTime;
    this.nextSpatialUpdate = t + 0.045;
    const distance = Math.max(1, Math.hypot(x, z));
    const near = 1 / (1 + (distance / 3.4) ** 2);
    // Project the direction to the pool onto the listener's right and forward axes.
    const side = (z * Math.sin(yaw) - x * Math.cos(yaw)) / distance;
    const front = (z * Math.cos(yaw) + x * Math.sin(yaw)) / distance;
    this.waterPan?.pan.setTargetAtTime(0.63 * side, t, 0.09);
    this.water.gain.setTargetAtTime(0.012 + near * 0.21, t, 0.16);
    this.waterFilter.frequency.setTargetAtTime(1700 + 3000 * near + 1050 * front, t, 0.12);
    // The stalls encircle the pool. Keep their sound broad, just off centre.
    this.crowdPan?.pan.setTargetAtTime(-0.25 * side, t, 0.2);
    this.crowd.gain.setTargetAtTime(0.058 - 0.034 * near, t, 0.26);
    return this.phase;
  }

  private footfall(side: number, speed: number) {
    const t = this.ctx!.currentTime;
    const weight = (0.62 + 0.15 * speed) * (0.85 + 0.25 * Math.random());
    const output = this.ctx!.createGain();
    output.gain.value = weight;
    this.panToMaster(output, side * 0.13);
    // Heel on paving, then a short, softer scrape as the sole rolls forward.
    this.grain(output, t, 0.13, 135 + Math.random() * 45, 0.74);
    this.grain(output, t + 0.025 + Math.random() * 0.034, 0.12, 980 + Math.random() * 850, 0.14);
  }

  /** Tactile feedback only after the backend has confirmed the basket mutation. */
  basketAdded() {
    const ctx = this.ctx;
    if (!ctx || this.muted || this.suspended || ctx.state !== "running") return;
    const t = ctx.currentTime;
    this.grain(this.master, t + 0.09, 0.22, 185, 0.66);
    for (let i = 0; i < 6; i++) {
      const time = t + i * 0.046 + Math.random() * 0.024;
      this.grain(this.master, time, 0.09 + Math.random() * 0.085, 1100 + Math.random() * 2600, 0.16 - i * 0.018);
    }
  }

  /** A brief filtered slice of noise with a rounded attack and a tapered tail. */
  private grain(output: AudioNode, time: number, duration: number, frequency: number, gain: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.texture;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = frequency;
    band.Q.value = 1.35;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + duration * 0.09);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    src.connect(band).connect(env).connect(output);
    src.start(time, Math.random() * (this.texture.duration - duration), duration);
  }

  suspend() {
    this.suspended = true;
    this.setNarrating(false);
    this.ctx?.suspend();
  }

  resume() {
    this.suspended = false;
    this.ctx?.resume();
  }

  dispose() {
    clearInterval(this.timer);
    this.ctx?.close();
    this.ctx = null;
  }

  // ───────────────────────────── music ─────────────────────────────

  /** Shur on D with the koron (≈ quarter-flat) second; cents above the tonic. */
  private static SHUR = [0, 150, 300, 500, 700, 800, 1000, 1200, 1350, 1500, 1700];

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || this.muted || this.suspended || ctx.state !== "running") return;
    // Occasional irregular splashes ride on the same positional bed as the jet.
    if (this.splashTime < ctx.currentTime + 0.2) {
      const t = Math.max(ctx.currentTime, this.splashTime);
      this.grain(this.water, t, 0.18, 460 + Math.random() * 820, 0.85);
      this.grain(this.water, t + 0.075, 0.12, 1600 + Math.random() * 900, 0.45);
      this.splashTime = t + 0.21 + Math.random() ** 2 * 1.4;
    }
    // Do not play a backlog of notes on return from mute or a throttled tab.
    if (this.noteTime < ctx.currentTime) this.noteTime = ctx.currentTime + 0.12;
    while (this.noteTime < ctx.currentTime + 0.4) {
      if (!this.phrase.length) this.phrase = this.makePhrase();
      const step = this.phrase.shift()!;
      if (step >= 0) {
        const cents = Ambience.SHUR[step];
        const f = 293.66 * Math.pow(2, cents / 1200);
        this.pluck(f, this.noteTime, 0.55 + Math.random() * 0.25);
        // santur tremolo on long notes
        if (Math.random() < 0.18) for (let k = 1; k < 4; k++) this.pluck(f, this.noteTime + k * 0.07, 0.3);
        if (Math.random() < 0.12) this.pluck(f / 2, this.noteTime, 0.35);
      }
      this.noteTime += step === -2 ? 1.6 : 0.24 + (Math.random() < 0.3 ? 0.24 : 0);
    }
  }

  private makePhrase(): number[] {
    // gentle random walk around the tonic and the shahed (3rd/4th degree), ending on the tonic
    const out: number[] = [];
    const len = 6 + Math.floor(Math.random() * 6);
    for (let i = 0; i < len; i++) {
      const r = Math.random();
      this.degree += r < 0.35 ? -1 : r < 0.7 ? 1 : r < 0.85 ? 2 : -2;
      this.degree = Math.max(0, Math.min(9, this.degree));
      out.push(this.degree);
    }
    out.push(Math.random() < 0.5 ? 3 : 0, -2); // cadence + rest
    if (Math.random() < 0.35) out.push(-2);
    return out;
  }

  /** Karplus–Strong plucked string. */
  private pluck(freq: number, when: number, vel: number) {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const dur = 2.2;
    const n = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const period = Math.max(2, Math.round(sr / freq));
    for (let i = 0; i < period; i++) d[i] = (Math.random() * 2 - 1) * vel;
    for (let i = period; i < n; i++) d[i] = 0.4985 * (d[i - period] + d[i - period + 1]);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hammer = ctx.createBiquadFilter();
    hammer.type = "peaking";
    hammer.frequency.value = freq * 3;
    hammer.gain.value = 5;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) pan.pan.value = (Math.random() - 0.5) * 0.6;
    const g = ctx.createGain();
    g.gain.value = 0.9;
    src.connect(hammer);
    (pan ? hammer.connect(pan).connect(g) : hammer.connect(g)).connect(this.music);
    src.start(when);
    src.stop(when + dur);
  }

  private noise(seconds: number, kind: "white" | "brown") {
    const ctx = this.ctx!;
    const n = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w * 0.5;
    }
    return buf;
  }

  private impulse(seconds: number, decay: number) {
    const ctx = this.ctx!;
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return buf;
  }
}
