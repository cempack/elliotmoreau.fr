/**
 * The turntable's sound: one <audio> for the extracts, through a volume of
 * our own (iPhones ignore the element's), and what a needle does before and
 * after a song: a thump, and the crackle of the empty groove.
 *
 * The extracts begin and end in the middle of a bar. They fade in under the
 * crackle and out into it, so each sounds put on and taken off on purpose.
 */
export type Heard = "playing" | "waiting" | "paused" | "ended" | "failed";

/** seconds */
const RISE = 1.3;
const FALL = 1.9;
const LIFT = 0.22;

/** the empty groove: a soft hiss, and specks of dust at uneven moments */
function groove(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate;
  const buf = ctx.createBuffer(1, rate * 4, rate);
  const d = buf.getChannelData(0);
  let soft = 0;
  for (let i = 0; i < d.length; i++) d[i] = (soft += ((Math.random() * 2 - 1) * 0.02 - soft) * 0.25);
  for (let n = 0; n < 46; n++) {
    const at = Math.floor(Math.random() * (d.length - 400));
    const loud = 0.08 + Math.random() ** 3 * 0.6;
    const long = 12 + Math.random() * 70;
    for (let i = 0; i < 400; i++) d[at + i] += loud * Math.exp(-i / long) * (Math.random() * 2 - 1);
  }
  return buf;
}

export class Deck {
  private readonly el = new Audio();
  private ctx: AudioContext | null = null;
  private song: GainNode | null = null;
  private dust: GainNode | null = null;
  private quiet = 0;
  /** the pause that is coming is ours */
  private ours = false;
  private src = "";

  constructor(private readonly say: (h: Heard) => void) {
    const { el } = this;
    el.crossOrigin = "anonymous";
    el.preload = "auto";
    el.addEventListener("playing", () => {
      this.shape();
      say("playing");
    });
    el.addEventListener("waiting", () => el.paused || say("waiting"));
    el.addEventListener("pause", () => {
      // (a pause also comes with the end, just before it)
      if (!this.ours && !el.ended) say("paused");
      this.ours = false;
    });
    el.addEventListener("ended", () => say("ended"));
    el.addEventListener("error", () => this.src && say("failed"));
  }

  /** the sound card, on the visitor's own press: no browser opens it before */
  private open() {
    try {
      // music is heard on an iPhone whose switch is on silent, as in any player
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = "playback";
      if (!this.ctx) {
        const ctx = new AudioContext();
        const song = ctx.createGain();
        song.gain.value = 0;
        ctx.createMediaElementSource(this.el).connect(song).connect(ctx.destination);
        const dust = ctx.createGain();
        dust.gain.value = 0;
        const loop = ctx.createBufferSource();
        loop.buffer = groove(ctx);
        loop.loop = true;
        loop.connect(dust).connect(ctx.destination);
        loop.start();
        [this.ctx, this.song, this.dust] = [ctx, song, dust];
      }
      if (this.ctx.state !== "running") void this.ctx.resume();
    } catch {
      // the element plays by itself, without the needle
    }
  }
  private to(g: GainNode | null, v: number, lasts: number, after = 0) {
    if (!g || !this.ctx) return;
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    if (after) g.gain.setValueAtTime(g.gain.value, t + after);
    g.gain.linearRampToValueAtTime(v, t + after + lasts);
  }
  /** up from the crackle, and down again in time for the end */
  private shape() {
    const { ctx, song, el } = this;
    if (!ctx || !song) return;
    const t = ctx.currentTime;
    const left = (el.duration || 30) - el.currentTime;
    const rise = el.currentTime < 0.5 ? RISE : 0.35;
    song.gain.cancelScheduledValues(t);
    song.gain.setValueAtTime(song.gain.value, t);
    song.gain.linearRampToValueAtTime(1, t + rise);
    song.gain.setValueAtTime(1, t + Math.max(rise, left - FALL));
    song.gain.linearRampToValueAtTime(0, t + Math.max(rise + 0.1, left - 0.05));
    if (!this.dust) return;
    this.dust.gain.cancelScheduledValues(t);
    this.dust.gain.setValueAtTime(this.dust.gain.value, t);
    this.dust.gain.linearRampToValueAtTime(0.012, t + rise);
    this.dust.gain.setValueAtTime(0.012, t + Math.max(rise, left - FALL));
    this.dust.gain.linearRampToValueAtTime(0.24, t + Math.max(rise + 0.1, left));
  }
  /** the needle comes down */
  private thump() {
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(92, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.22);
  }

  /** fetched, not heard */
  prepare(src: string) {
    if (this.src === src || !this.el.paused) return;
    this.src = this.el.src = src;
  }
  play(src: string) {
    window.clearTimeout(this.quiet);
    this.open();
    if (this.song && this.ctx) {
      this.song.gain.cancelScheduledValues(this.ctx.currentTime);
      this.song.gain.value = 0;
    }
    if (this.src !== src) this.src = this.el.src = src;
    else {
      // (still on its way out from a moment ago)
      this.ours = !this.el.paused;
      this.el.pause();
      if (this.el.currentTime > 0) this.el.currentTime = 0;
    }
    this.thump();
    this.to(this.dust, 0.24, 0.12);
    this.go();
  }
  resume() {
    window.clearTimeout(this.quiet);
    this.open();
    if (!this.el.paused) {
      // the needle wasn't off yet
      this.shape();
      return this.say("playing");
    }
    this.thump();
    this.go();
  }
  private go() {
    this.el.play().catch((e: DOMException) => {
      // (another song, or a pause, came first)
      if (e.name !== "AbortError") this.say(e.name === "NotAllowedError" ? "paused" : "failed");
    });
  }
  pause() {
    this.to(this.song, 0, LIFT);
    this.to(this.dust, 0, LIFT);
    window.clearTimeout(this.quiet);
    this.quiet = window.setTimeout(() => {
      this.ours = !this.el.paused;
      this.el.pause();
      this.rest();
    }, this.ctx ? LIFT * 1000 + 40 : 0);
  }
  /** off, slowly enough to be a gesture */
  close() {
    this.to(this.song, 0, 0.7);
    this.to(this.dust, 0, 0.8);
    window.clearTimeout(this.quiet);
    this.quiet = window.setTimeout(() => {
      this.ours = !this.el.paused;
      this.el.pause();
      this.rest();
    }, this.ctx ? 850 : 0);
  }
  /** a sound card with nothing to play still costs battery */
  private rest() {
    void this.ctx?.suspend();
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "auto";
  }
  time() {
    const { currentTime: at, duration } = this.el;
    return Number.isFinite(duration) && duration > 0 ? { at, of: duration } : null;
  }
}
