/** Shared routing and pitched instruments for the intro and occasional cues. */
export type Bus = { ctx: BaseAudioContext; out: AudioNode; room: AudioNode; noise: AudioBuffer };

/** Build the bus into `dest` (the speakers by default). */
export function makeBus(ctx: BaseAudioContext, dest: AudioNode = ctx.destination): Bus {
  const out = ctx.createGain();
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 7000;
  tone.Q.value = 0.3;
  // a hair of low cut: laptop speakers can't play below it anyway, and it keeps thumps from booming on headphones
  const floor = ctx.createBiquadFilter();
  floor.type = "highpass";
  floor.frequency.value = 70;
  floor.Q.value = 0.5;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -26;
  comp.knee.value = 14;
  comp.ratio.value = 5;
  comp.attack.value = 0.002;
  comp.release.value = 0.14;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  out.connect(tone);
  tone.connect(floor);
  floor.connect(comp);
  comp.connect(master);
  master.connect(dest);

  // the room: one soft, darkening echo, spread a little wider than the dry sound
  const room = ctx.createGain();
  const delay = ctx.createDelay(0.5);
  delay.delayTime.value = 0.11;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 2800;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.26;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  room.connect(delay);
  delay.connect(damp);
  damp.connect(feedback);
  feedback.connect(delay);
  damp.connect(wet);
  wet.connect(out);

  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
  const data = noise.getChannelData(0);
  // a fixed sequence (not Math.random): the same grain every time, and pure
  let s = 0x2f6b;
  for (let i = 0; i < data.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (s / 0x3fffffff - 1) * 0.9;
  }
  return { ctx, out, room, noise };
}

/** the same bus, heard from a little to the left or right (-1…1) */
export function panned(b: Bus, pan: number): Bus {
  if (!pan || !b.ctx.createStereoPanner) return b;
  const p = b.ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(b.out);
  return { ...b, out: p };
}

/** a small seeded random: the same seed, the same variation (offline renders and tests stay exact) */
export function rng(seed: number) {
  let s = (Math.floor(seed * 0x7fffffff) ^ 0x5bd1e995) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 0x100000000;
  };
}

function send(b: Bus, from: AudioNode, amount?: number) {
  if (!amount) return;
  const g = b.ctx.createGain();
  g.gain.value = amount;
  from.connect(g);
  g.connect(b.room);
}

export type Pluck = {
  f: number;
  at: number;
  level: number;
  decay: number;
  type?: OscillatorType;
  /** a quick second partial (the octave) for a bit of shine */
  bright?: number;
  /** send to the room */
  room?: number;
  /** pitch at the end, as a ratio (a fall below 1) */
  glide?: number;
  /** a low-pass for duller voices */
  cutoff?: number;
  /** attack, for softer onsets (seconds) */
  attack?: number;
};

/** a plucked tone: the OS's own voice */
export function pluck(b: Bus, p: Pluck) {
  const { ctx } = b;
  const env = ctx.createGain();
  env.gain.value = 0;
  const atk = p.attack ?? 0.005;
  env.gain.setValueAtTime(0.0001, p.at);
  env.gain.exponentialRampToValueAtTime(p.level, p.at + atk);
  env.gain.exponentialRampToValueAtTime(0.0001, p.at + Math.max(atk + 0.01, p.decay));
  let tail: AudioNode = env;
  if (p.cutoff) {
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = p.cutoff;
    lp.Q.value = 0.4;
    env.connect(lp);
    tail = lp;
  }
  tail.connect(b.out);
  send(b, tail, p.room);
  const osc = ctx.createOscillator();
  osc.type = p.type ?? "sine";
  osc.frequency.setValueAtTime(p.f, p.at);
  if (p.glide) osc.frequency.exponentialRampToValueAtTime(p.f * p.glide, p.at + p.decay * 0.8);
  osc.connect(env);
  osc.start(p.at);
  osc.stop(p.at + p.decay + 0.03);
  if (p.bright) {
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.frequency.setValueAtTime(p.f * 2, p.at);
    o2.detune.value = 3;
    g2.gain.setValueAtTime(p.bright, p.at);
    g2.gain.exponentialRampToValueAtTime(0.0001, p.at + Math.min(0.06, p.decay));
    o2.connect(g2);
    g2.connect(env);
    o2.start(p.at);
    o2.stop(p.at + Math.min(0.06, p.decay) + 0.03);
  }
}

export type Breath = {
  at: number;
  dur: number;
  level: number;
  f0: number;
  f1?: number;
  q?: number;
  type?: BiquadFilterType;
  room?: number;
  offset?: number;
  /** where the swell peaks, as a share of the length (0.35 of 30 ms by default: a quick onset) */
  peak?: number;
};

/** a breath of filtered noise: paper, air, something sliding */
export function breath(b: Bus, n: Breath) {
  const { ctx } = b;
  const src = ctx.createBufferSource();
  src.buffer = b.noise;
  const f = ctx.createBiquadFilter();
  f.type = n.type ?? "bandpass";
  f.Q.value = n.q ?? 0.9;
  f.frequency.setValueAtTime(n.f0, n.at);
  if (n.f1) f.frequency.exponentialRampToValueAtTime(n.f1, n.at + n.dur);
  const env = ctx.createGain();
  env.gain.value = 0;
  const rise = n.peak != null ? n.dur * n.peak : Math.min(0.03, n.dur * 0.35);
  env.gain.setValueAtTime(0.0001, n.at);
  env.gain.linearRampToValueAtTime(n.level, n.at + Math.max(0.002, rise));
  env.gain.exponentialRampToValueAtTime(0.0001, n.at + n.dur);
  src.connect(f);
  f.connect(env);
  env.connect(b.out);
  send(b, env, n.room);
  const len = b.noise.duration;
  // long breaths loop the grain; short ones start somewhere in it
  if (n.dur + 0.05 > len - 0.4) src.loop = true;
  src.start(n.at, (((n.offset ?? 0) % 0.4) + 0.4) % 0.4);
  src.stop(n.at + n.dur + 0.02);
}

/** partials of a struck body, as [ratio to the fundamental, level, decay ratio] */
export type Partials = readonly (readonly [number, number, number])[];

/** a small handbell / a typewriter's margin bell: bright, quick to fade */
export const BELL: Partials = [
  [1, 1, 1],
  [2.76, 0.42, 0.55],
  [5.4, 0.2, 0.32],
  [8.93, 0.08, 0.2],
];
/** a wine glass: nearly harmonic, long, pure */
export const GLASS: Partials = [
  [1, 1, 1],
  [2.32, 0.28, 0.7],
  [4.25, 0.1, 0.45],
  [6.63, 0.04, 0.3],
];
export type Bell = {
  at: number;
  f: number;
  level: number;
  decay: number;
  partials?: Partials;
  room?: number;
  cutoff?: number;
  detune?: number;
};

/** a struck bell, glass or bar: partials that don't line up, each fading at its own pace */
export function bell(b: Bus, p: Bell) {
  const { ctx } = b;
  const sum = ctx.createGain();
  let tail: AudioNode = sum;
  if (p.cutoff) {
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = p.cutoff;
    lp.Q.value = 0.3;
    sum.connect(lp);
    tail = lp;
  }
  tail.connect(b.out);
  send(b, tail, p.room);
  for (const [ratio, amp, dk] of p.partials ?? BELL) {
    const f = p.f * ratio;
    if (f > 12000) continue;
    const osc = ctx.createOscillator();
    osc.frequency.value = f;
    if (p.detune) osc.detune.value = p.detune * (ratio > 1 ? 1 : -1);
    const env = ctx.createGain();
    env.gain.value = 0;
    const d = Math.max(0.03, p.decay * dk);
    env.gain.setValueAtTime(0.0001, p.at);
    env.gain.exponentialRampToValueAtTime(p.level * amp, p.at + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, p.at + d);
    osc.connect(env);
    env.connect(sum);
    osc.start(p.at);
    osc.stop(p.at + d + 0.02);
  }
}
