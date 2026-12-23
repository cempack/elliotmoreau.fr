import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";

/**
 * Listening along, from end to end: the site's own code between a pretend
 * YouTube player and a pretend status route, on a clock that is moved by hand.
 * The player answers as the real one does: late, and with states in between.
 */

/* ── the clock ── */
mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1_780_000_000_000 });
performance.now = () => Date.now() - 1_779_999_000_000;
const breathe = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
};
async function pass(seconds: number) {
  for (let ms = 0; ms < seconds * 1000; ms += 100) {
    mock.timers.tick(100);
    await breathe();
  }
}

/* ── what Elliot's player does ── */
type Track = { title: string; artist: string; album: string; image: string; url: string; durationMs: number; progressMs: number };
const track = (id: string, title: string, seconds = 240): Track => ({ title, artist: "Someone", album: "", image: "", url: `https://open.spotify.com/track/${id.padEnd(22, "0")}`, durationMs: seconds * 1000, progressMs: 0 });
const [A, B, C, D, E, F] = [track("a", "First"), track("b", "Second", 200), track("c", "Third"), track("d", "Fourth"), track("e", "Fifth"), track("f", "Sixth")];
const elliot = {
  track: null as Track | null,
  playing: false,
  from: 0,
  when: 0,
  at: () => (elliot.playing ? elliot.from + (Date.now() - elliot.when) / 1000 : elliot.from),
  put(t: Track | null, at = 0, playing = true) {
    Object.assign(elliot, { track: t, from: at, when: Date.now(), playing });
  },
  pause: () => elliot.put(elliot.track, elliot.at(), false),
  play: () => elliot.put(elliot.track, elliot.at(), true),
};

/* ── the network ── */
const net = { videos: {} as { [id: string]: string[] }, down: false, matchDown: false, live: 0, /** this clock's error */ skew: 7000 };
globalThis.fetch = (async (u: string) => {
  if (net.down) throw new TypeError("Failed to fetch");
  const late = 120;
  const said = () => {
    if (u.startsWith("/api/listen/match")) {
      if (net.matchDown) return new Response("{}", { status: 503 });
      const id = new URL(u, "http://x").searchParams.get("song")!;
      return Response.json({ picks: (net.videos[id[0]] ?? [`video-${id[0]}`]).map((v) => ({ id: v })) });
    }
    net.live++;
    const clock = Date.now() + net.skew;
    return Response.json({ track: elliot.track && { ...elliot.track, progressMs: elliot.at() * 1000 }, playing: elliot.playing && !!elliot.track, at: clock, clock });
  };
  await new Promise((r) => setTimeout(r, late / 2));
  const answer = said();
  await new Promise((r) => setTimeout(r, late / 2));
  return answer;
}) as typeof fetch;

/* ── YouTube's player ── */
const yt = {
  one: null as Pretend | null,
  /** what happens when a song is put in */
  mode: "ok" as "ok" | "tap" | "ad",
  denied: [] as string[],
  length: {} as { [video: string]: number },
  /** seconds between a jump and hearing it */
  lag: 1.3,
};
type Options = { videoId: string; playerVars: { start?: number }; events: { onReady(): void; onStateChange(e: { data: number }): void; onError(e: { data: number }): void; onAutoplayBlocked(): void } };
class Pretend {
  state = -1;
  video: string;
  private from: number;
  private when = Date.now();
  seeks = 0;
  private turn = 0;
  constructor(
    _el: unknown,
    readonly o: Options
  ) {
    this.video = o.videoId;
    this.from = o.playerVars.start ?? 0;
    yt.one = this;
    setTimeout(() => o.events.onReady(), 400);
  }
  private to(state: number) {
    this.from = this.getCurrentTime();
    this.when = Date.now();
    this.state = state;
    this.o.events.onStateChange({ data: state });
  }
  private begin(after = yt.lag) {
    const mine = ++this.turn;
    if (yt.denied.includes(this.video)) return void setTimeout(() => mine === this.turn && this.o.events.onError({ data: 150 }), 200);
    if (yt.mode === "tap") return void setTimeout(() => this.o.events.onAutoplayBlocked(), 100);
    this.to(yt.mode === "ad" ? -1 : 3);
    setTimeout(() => mine === this.turn && this.to(1), (yt.mode === "ad" ? 15 : after) * 1000);
  }
  /** a finger on the picture */
  press() {
    yt.mode = "ok";
    if (this.state === 1) this.pauseVideo();
    else this.begin(0.2);
  }
  /** the connection drops for a while */
  choke(seconds: number) {
    this.to(3);
    setTimeout(() => this.to(1), seconds * 1000);
  }
  loadVideoById(o: { videoId: string; startSeconds?: number }) {
    this.state = -1;
    this.video = o.videoId;
    this.from = o.startSeconds ?? 0;
    this.begin();
  }
  playVideo() {
    if (this.state === 0) this.from = 0;
    if (this.state !== 1 && this.state !== 3) this.begin(0.2);
  }
  pauseVideo() {
    this.turn++;
    if (this.state === 1 || this.state === 3) setTimeout(() => this.to(2), 50);
  }
  seekTo(s: number) {
    this.seeks++;
    this.from = s;
    this.when = Date.now();
    if (this.state !== 1) return;
    this.to(3);
    this.from = s;
    const mine = ++this.turn;
    setTimeout(() => mine === this.turn && this.to(1), yt.lag * 1000);
  }
  getDuration() {
    return yt.length[this.video] ?? 240;
  }
  getCurrentTime() {
    const t = this.from + (this.state === 1 ? (Date.now() - this.when) / 1000 : 0);
    if (this.state === 1 && t >= this.getDuration()) {
      this.state = 0;
      this.from = this.getDuration();
      queueMicrotask(() => this.o.events.onStateChange({ data: 0 }));
    }
    return Math.min(t, this.getDuration());
  }
  getPlayerState() {
    return this.state;
  }
  destroy() {}
}

/* ── as much of a page as the player asks for ── */
const doc = {
  hidden: false,
  addEventListener() {},
  removeEventListener() {},
  createElement: () => ({ remove() {} }) as { src?: string; onerror?: () => void; remove(): void },
  head: {
    append: (el: { src?: string; onerror?: () => void }) =>
      void setTimeout(() => {
        if (net.down) return el.onerror?.();
        (globalThis as unknown as { YT: unknown }).YT = { Player: Pretend };
        (globalThis as unknown as { onYouTubeIframeAPIReady(): void }).onYouTubeIframeAPIReady();
      }, 200),
  },
};
Object.assign(globalThis, { window: globalThis, document: doc, location: { origin: "http://x" } });

// (only now: these read the page as they load)
const player = () => import("@/components/os/listen/player");
const live = () => import("@/components/os/listen/live");
const song = (t: Track) => ({ title: t.title, artist: t.artist, url: t.url });

/** the television on, following what Elliot plays */
async function tuneIn() {
  const p = await player();
  const l = await live();
  const un = l.watchLive(l.SLOW);
  await pass(1);
  p.seat({ replaceChildren() {} } as unknown as HTMLElement);
  p.inSight(true);
  p.listen([song(elliot.track!)]);
  un();
  return p;
}
/** how far apart the two are, in seconds */
const apart = () => yt.one!.getCurrentTime() - elliot.at();
const near = (by = 2) => assert.ok(Math.abs(apart()) <= by, `${apart().toFixed(1)} s apart`);

afterEach(async () => {
  (await player()).stop();
  Object.assign(yt, { one: null, mode: "ok", denied: [], length: {}, lag: 1.3 });
  Object.assign(net, { videos: {}, down: false, matchDown: false });
  elliot.put(null);
  await pass(70);
});

test("tuning in starts in the middle, where Elliot is, whatever the visitor's clock says", async () => {
  elliot.put(A, 83);
  const p = await tuneIn();
  assert.equal(p.listening.get().state, "waiting");
  await pass(8);
  assert.deepEqual([p.listening.get().state, p.listening.get().along, p.listening.get().hint], ["playing", true, null]);
  near();
  const n = yt.one!.seeks;
  await pass(60);
  near();
  assert.ok(yt.one!.seeks - n <= 1, "a song in step isn't touched");
  // the display's clock is the song's own
  assert.ok(Math.abs(p.position()!.at - yt.one!.getCurrentTime()) < 0.01);
});

test("an ad before the song is made up for as soon as it's over", async () => {
  elliot.put(A, 20);
  yt.mode = "ad";
  const p = await tuneIn();
  await pass(8);
  assert.equal(p.listening.get().hint, "slow");
  await pass(16);
  assert.equal(p.listening.get().state, "playing");
  await pass(4);
  near();
});

test("a phone that wants a tap says so, and then joins where Elliot is by then", async () => {
  elliot.put(A, 20);
  yt.mode = "tap";
  const p = await tuneIn();
  await pass(3);
  assert.equal(p.listening.get().hint, "tap");
  await pass(30);
  yt.one!.press();
  await pass(6);
  assert.deepEqual([p.listening.get().state, p.listening.get().hint], ["playing", null]);
  near();
});

test("Elliot jumps within the song, then on to the next one", async () => {
  elliot.put(A, 20);
  const p = await tuneIn();
  await pass(10);
  elliot.put(A, 150);
  await pass(10);
  near();
  elliot.put(B, 0);
  await pass(9);
  assert.equal(p.listening.get().queue[0].title, "Second");
  assert.equal(yt.one!.video, "video-b");
  assert.equal(p.listening.get().state, "playing");
  near();
});

test("Elliot pauses and goes on: so does the visitor", async () => {
  elliot.put(A, 40);
  const p = await tuneIn();
  await pass(10);
  elliot.pause();
  await pass(7);
  assert.deepEqual([p.listening.get().state, p.listening.get().hint, yt.one!.state], ["paused", "elliot", 2]);
  await pass(120);
  assert.equal(yt.one!.state, 2);
  elliot.play();
  await pass(10);
  assert.deepEqual([p.listening.get().state, p.listening.get().hint], ["playing", null]);
  near();
});

test("Elliot pauses while the song is still being looked for: it doesn't start by itself", async () => {
  elliot.put(A, 40);
  yt.mode = "ad";
  const p = await tuneIn();
  await pass(3);
  elliot.pause();
  await pass(20);
  assert.equal(p.listening.get().hint, "elliot");
  assert.notEqual(yt.one!.state, 1);
});

test("while Elliot rests, the visitor may go on alone", async () => {
  elliot.put(A, 40);
  const p = await tuneIn();
  await pass(10);
  elliot.pause();
  await pass(7);
  p.toggle();
  await pass(12);
  assert.deepEqual([p.listening.get().state, p.listening.get().along], ["playing", false]);
  // and Elliot's next moves are Elliot's own
  elliot.put(B, 0);
  await pass(10);
  assert.equal(p.listening.get().queue[0].title, "First");
});

test("the visitor's own pause holds, even when Elliot skips; going on joins Elliot again", async () => {
  elliot.put(A, 40);
  const p = await tuneIn();
  await pass(10);
  p.toggle();
  await pass(8);
  assert.deepEqual([p.listening.get().state, yt.one!.state], ["paused", 2]);
  elliot.put(C, 5);
  await pass(20);
  assert.deepEqual([p.listening.get().state, p.listening.get().queue[0].title], ["paused", "Third"]);
  assert.notEqual(yt.one!.state, 1);
  p.toggle();
  await pass(6);
  assert.deepEqual([p.listening.get().state, yt.one!.video], ["playing", "video-c"]);
  near();
});

test("paused and started on the picture itself: back to where Elliot is", async () => {
  elliot.put(A, 40);
  const p = await tuneIn();
  await pass(10);
  yt.one!.press();
  await pass(20);
  assert.equal(p.listening.get().state, "paused");
  yt.one!.press();
  await pass(6);
  assert.equal(p.listening.get().state, "playing");
  near();
});

test("the song ends for both, and the next one is joined from its start", async () => {
  elliot.put(A, 215);
  const p = await tuneIn();
  await pass(10);
  assert.equal(p.listening.get().state, "playing");
  // the visitor's copy is a little ahead of Elliot's
  await pass(14.5 - Math.max(0, apart()));
  elliot.put(B, 0);
  await pass(10);
  assert.deepEqual([p.listening.get().state, p.listening.get().queue[0].title], ["playing", "Second"]);
  near();
});

test("a shorter video ends first and waits for Elliot's next song", async () => {
  elliot.put(A, 200);
  yt.length["video-a"] = 225;
  const p = await tuneIn();
  await pass(28);
  assert.deepEqual([p.listening.get().state, p.listening.get().hint], ["waiting", "soon"]);
  await pass(10);
  elliot.put(B, 0);
  await pass(10);
  assert.deepEqual([p.listening.get().state, p.listening.get().queue[0].title], ["playing", "Second"]);
});

test("Elliot stops listening: that is said, and a song put on later is joined", async () => {
  elliot.put(A, 60);
  const p = await tuneIn();
  await pass(10);
  elliot.put(null);
  await pass(16);
  assert.deepEqual([p.listening.get().state, p.listening.get().hint, yt.one!.state], ["paused", "gone", 2]);
  elliot.put(C, 0);
  await pass(10);
  assert.deepEqual([p.listening.get().state, p.listening.get().queue[0].title], ["playing", "Third"]);
  near();
});

test("a second without an answer between two songs isn't the end", async () => {
  elliot.put(A, 60);
  const p = await tuneIn();
  await pass(10);
  elliot.put(null);
  await pass(5);
  elliot.put(A, 75);
  await pass(6);
  assert.equal(p.listening.get().state, "playing");
});

test("a bad connection stops what turns with the music, and is made up for", async () => {
  elliot.put(A, 30);
  const p = await tuneIn();
  await pass(10);
  yt.one!.choke(12);
  await pass(4);
  assert.deepEqual([p.listening.get().state, p.listening.get().hint], ["waiting", "stall"]);
  await pass(12);
  assert.deepEqual([p.listening.get().state, p.listening.get().hint], ["playing", null]);
  await pass(3);
  near();
});

test("a video that may not be shown here gives way to the next, and none at all is said plainly", async () => {
  elliot.put(D, 30);
  net.videos.d = ["no", "yes"];
  yt.denied = ["no"];
  const p = await tuneIn();
  await pass(8);
  assert.deepEqual([yt.one!.video, p.listening.get().state], ["yes", "playing"]);
  near();
  net.videos.e = ["no"];
  elliot.put(E, 0);
  await pass(8);
  assert.deepEqual([p.listening.get().hint, p.position()], ["missing", null]);
  // the song after that is there again
  elliot.put(C, 0);
  await pass(9);
  assert.equal(p.listening.get().state, "playing");
});

test("nobody can be asked: that isn't the same as not found, and trying again works", async () => {
  elliot.put(F, 30);
  net.matchDown = true;
  const p = await tuneIn();
  await pass(3);
  assert.deepEqual([p.listening.get().state, p.listening.get().hint], ["blocked", null]);
  net.matchDown = false;
  p.listen([song(F)]);
  await pass(8);
  assert.equal(p.listening.get().state, "playing");
  near();
});

test("nothing starts under a menu, and it goes on once the menu is gone", async () => {
  elliot.put(A, 30);
  const p = await tuneIn();
  p.cover(true);
  await pass(8);
  assert.notEqual(yt.one!.state, 1);
  p.cover(false);
  await pass(5);
  assert.deepEqual([p.listening.get().state, yt.one!.state], ["playing", 1]);
  near();
});

test("a picked record plays from its start, stops with its key, and the next one follows", async () => {
  elliot.put(A, 100);
  const p = await tuneIn();
  p.listen([song(B), song(C)], 0);
  await pass(6);
  assert.deepEqual([p.listening.get().along, p.listening.get().state, yt.one!.video], [false, "playing", "video-b"]);
  assert.ok(yt.one!.getCurrentTime() < 6);
  p.toggle();
  p.toggle();
  p.toggle();
  await pass(1);
  assert.deepEqual([p.listening.get().state, yt.one!.state], ["paused", 2]);
  p.toggle();
  await pass(1);
  yt.one!.seekTo(236);
  await pass(8);
  assert.equal(p.listening.get().queue[p.listening.get().at].title, "Third");
  assert.equal(p.listening.get().state, "playing");
});

test("off is off: nobody asks, and nothing sounds", async () => {
  elliot.put(A, 30);
  const p = await tuneIn();
  await pass(5);
  p.stop();
  const n = net.live;
  await pass(60);
  assert.equal(p.listening.get().state, "off");
  assert.equal(net.live, n);
});
