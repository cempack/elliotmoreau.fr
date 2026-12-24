import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { apart, pick, query, rate, songId, type Listed } from "@/lib/listen/score";
import { steady, whereNow } from "@/components/os/listen/sync";

const has = (trackName: string, artistName: string, seconds: number, collectionName = "", more: Partial<Listed> = {}): Listed => ({
  trackName,
  artistName,
  collectionName,
  trackTimeMillis: seconds * 1000,
  previewUrl: "https://audio-ssl.itunes.apple.com/x.m4a",
  trackViewUrl: "https://music.apple.com/x",
  ...more,
});

test("of all the takes of a song, only the one Elliot played is it", () => {
  const road = { title: "Telegraph Road", artist: "Dire Straits", album: "Love Over Gold (Remastered 1996)", durationMs: 858_000 };
  const got = pick(road, [
    has("Telegraph Road (Live)", "Dire Straits", 858, "Alchemy"),
    // on stage, and only the record's name says so
    has("Telegraph Road", "Dire Straits", 857, "Alchemy: Dire Straits Live"),
    has("Telegraph Road", "Dire Strats", 858, "Tribute"),
    has("Telegraph Road (Karaoke Version)", "Dire Straits", 858),
    has("Telegraph Road", "Dire Straits", 858, "Love Over Gold"),
    has("Telegraph Road", "Dire Straits", 800, "Money for Nothing"),
  ]);
  assert.equal(got?.collectionName, "Love Over Gold");
});

test("a take on stage, a remix and an edit are only themselves", () => {
  const stage = { title: "Alive - Live at Bercy", artist: "Daft Punk", durationMs: 300_000 };
  assert.equal(rate(stage, has("Alive", "Daft Punk", 300)), 0);
  assert.ok(rate(stage, has("Alive (Live at Bercy)", "Daft Punk", 300)) > 0);
  const remix = { title: "Midnight City - Eric Prydz Remix", artist: "M83, Eric Prydz", durationMs: 400_000 };
  assert.equal(rate(remix, has("Midnight City", "M83", 400)), 0);
  assert.ok(rate(remix, has("Midnight City (Eric Prydz Remix)", "M83", 401)) > 0);
  assert.equal(rate({ title: "Alors On Danse", artist: "Stromae", durationMs: 206_000 }, has("Alors On Danse (Radio Edit)", "Stromae", 206)), 0);
});

test("no length, another length, no extract or another singer: not sure, so no", () => {
  const boy = { title: "Sexy Boy", artist: "Air", durationMs: 298_000 };
  assert.ok(rate(boy, has("Sexy Boy", "Air", 299)) > 0);
  assert.equal(rate({ ...boy, durationMs: undefined }, has("Sexy Boy", "Air", 298)), 0);
  assert.equal(rate(boy, has("Sexy Boy", "Air", 302)), 0);
  assert.equal(rate(boy, has("Sexy Boy", "Air", 298, "", { previewUrl: undefined })), 0);
  assert.equal(rate(boy, has("Sexy Boy", "Airbourne", 298)), 0);
  assert.equal(pick(boy, []), null);
});

test("remasters, guests, accents and small words don't stand in the way", () => {
  assert.ok(rate({ title: "Heroes - 2017 Remaster", artist: "David Bowie", durationMs: 371_000 }, has("“Heroes” (2017 Remaster)", "David Bowie", 371)) > 0);
  assert.ok(rate({ title: "Get Lucky (feat. Pharrell Williams)", artist: "Daft Punk, Pharrell Williams", durationMs: 369_000 }, has("Get Lucky", "Daft Punk & Pharrell Williams", 369)) > 0);
  assert.ok(rate({ title: "La femme d’argent", artist: "Air", durationMs: 431_000 }, has("La Femme D'Argent", "AIR", 431)) > 0);
  assert.deepEqual(apart("(I Can't Get No) Satisfaction - Mono Version").name, "i cant get no satisfaction");
  assert.equal(apart("(with you)").name, "with you");
  assert.equal(query({ title: "Déjà Vu (feat. JAY-Z)", artist: "Beyoncé, JAY-Z" }), "Beyoncé deja vu");
});

test("a Spotify track's id is read from its address", () => {
  assert.equal(songId("https://open.spotify.com/intl-fr/track/1eyzqe2QqGZUmfcPZtrIyt?si=x"), "1eyzqe2QqGZUmfcPZtrIyt");
  assert.equal(songId("https://open.spotify.com/album/1"), undefined);
});

test("Elliot's place in the song moves with the server's clock, and stops with a pause or at the end", () => {
  const b = { url: "a", progressMs: 60_000, durationMs: 100_000, playing: true, at: 1000 };
  assert.equal(whereNow(b, 6000), 65_000);
  assert.equal(whereNow({ ...b, playing: false }, 6000), 60_000);
  assert.equal(whereNow(b, 90_000), 100_000);
  assert.equal(whereNow(b, 0), 60_000);
});

test("shaky answers settle on their middle, and a skip starts afresh", () => {
  let s = steady([], 10_000);
  for (const at of [10_900, 9_800, 10_100, 10_050]) s = steady(s.starts, at);
  assert.equal(s.start, 10_050);
  s = steady(s.starts, 40_000);
  assert.deepEqual(s, { starts: [40_000], start: 40_000 });
});

/* ── the turntable, with a pretend <audio> ── */
class Pretend extends EventTarget {
  static one: Pretend;
  src = "";
  paused = true;
  ended = false;
  currentTime = 0;
  duration = 30;
  constructor() {
    super();
    Pretend.one = this;
  }
  play() {
    this.paused = false;
    if (this.src.includes("broken")) this.dispatchEvent(new Event("error"));
    else this.dispatchEvent(new Event("playing"));
    return Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  end() {
    this.paused = this.ended = true;
    this.dispatchEvent(new Event("pause"));
    this.dispatchEvent(new Event("ended"));
    this.ended = false;
  }
}

test("a record is put on, paused and taken up again, and the next one follows", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const url = (c: string) => `https://open.spotify.com/track/${c.repeat(22)}`;
  const x = (src: string) => ({ src, page: "https://music.apple.com/x" });
  Object.assign(globalThis, {
    window: globalThis,
    Audio: Pretend,
    fetch: async () => Response.json({ songs: { [url("a").slice(-22)]: x("a.m4a"), [url("b").slice(-22)]: null, [url("c").slice(-22)]: x("broken.m4a"), [url("d").slice(-22)]: x("d.m4a") } }),
  });
  const { readBook } = await import("@/components/os/listen/book");
  const { listen, listening, position, stop, toggle } = await import("@/components/os/listen/player");
  await readBook();
  const songs = ["a", "b", "c", "d"].map((c) => ({ title: c, artist: "x", url: url(c) }));
  const now = () => [listening.get().queue[listening.get().at]?.title, listening.get().state];

  listen(songs);
  assert.deepEqual(now(), ["a", "playing"]);
  assert.deepEqual(position(), { at: 0, of: 30 });
  // the one that can't be heard isn't in the pile
  assert.deepEqual(listening.get().queue.map((s) => s.title), ["a", "c", "d"]);
  toggle();
  mock.timers.tick(400);
  assert.deepEqual([...now(), Pretend.one.paused], ["a", "paused", true]);
  toggle();
  assert.deepEqual(now(), ["a", "playing"]);
  // paused and taken up again before the needle was even off
  toggle();
  toggle();
  mock.timers.tick(400);
  assert.deepEqual([...now(), Pretend.one.paused], ["a", "playing", false]);

  Pretend.one.end();
  assert.deepEqual(now(), ["c", "waiting"]);
  // it doesn't load: the one after goes on instead
  mock.timers.tick(800);
  assert.deepEqual(now(), ["d", "playing"]);
  Pretend.one.end();
  assert.deepEqual(now(), [undefined, "off"]);

  listen(songs, 2);
  assert.deepEqual(now(), ["c", "blocked"]);
  stop();
  mock.timers.tick(1000);
  assert.equal(position(), null);
  mock.timers.reset();
});
