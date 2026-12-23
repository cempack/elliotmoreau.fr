import { test } from "node:test";
import assert from "node:assert/strict";
import { best, core, rate, seconds, songId, videoId } from "@/lib/listen/score";
import { learn, shouldJump, steady, whereNow } from "@/components/os/listen/sync";

const song = { title: "Midnight City", artist: "M83", durationMs: 243_960 };
const v = (title: string, channel: string, seconds?: number) => ({ id: title, title, channel, seconds });

test("the upload as long as the recording wins over the film, and other takes are turned down", () => {
  const got = best(song, [
    v("M83 'Midnight City' Official video", "M83", 244 + 21),
    v("Midnight City", "M83 - Topic", 244),
    v("M83 - Midnight City (Live at KCRW)", "M83", 250),
    v("M83 - Midnight City (Eric Prydz Remix)", "M83", 243),
    v("Midnight City - M83 cover", "Someone", 244),
    v("Midnight City", "Some fan", 244),
  ]);
  assert.deepEqual(got.map((x) => x.channel), ["M83 - Topic", "M83"]);
});

test("the take that was played is the one looked for", () => {
  assert.ok(rate({ title: "Alive (Live)", artist: "Daft Punk" }, v("Alive (Live)", "Daft Punk - Topic")) > 0);
  assert.equal(rate({ title: "Alive", artist: "Daft Punk" }, v("Alive (Live)", "Daft Punk - Topic")), 0);
  assert.ok(rate({ title: "Get Lucky (feat. Pharrell Williams) - Radio Edit", artist: "Daft Punk, Pharrell Williams", durationMs: 248_000 }, v("Daft Punk - Get Lucky (Official Audio) ft. Pharrell Williams", "Daft Punk", 249)) >= 30);
  assert.ok(rate({ title: "La femme d’argent", artist: "Air" }, v("Air - La Femme d'Argent (Official Audio)", "Air")) >= 30);
  assert.equal(rate({ title: "Air", artist: "Air" }, v("Weather today", "News")), 0);
});

test("somebody else's channel, somebody else's song and the wrong take are not it", () => {
  const sexy = { title: "Sexy Boy", artist: "Air", durationMs: 298_000 };
  assert.equal(rate(sexy, v("Sexy Boy", "Airbourne", 298)), 0);
  assert.ok(rate(sexy, v("Air - Sexy Boy (Official Video)", "AirVEVO", 240)) >= 30);
  // a whole concert, or an hour of it, isn't the song
  assert.equal(rate(sexy, v("Air - Sexy Boy (Official Video)", "Air", 3600)), 0);
  // the take from the stage was played: the one from the studio isn't it, however well it fits
  const stage = { title: "Alive - Live at Bercy", artist: "Daft Punk", durationMs: 300_000 };
  assert.equal(rate(stage, v("Alive", "Daft Punk - Topic", 300)), 0);
  assert.ok(rate(stage, v("Alive (Live at Bercy)", "Daft Punk - Topic", 300)) >= 30);
  const remix = { title: "Midnight City - Eric Prydz Private Remix", artist: "M83, Eric Prydz", durationMs: 400_000 };
  assert.equal(rate(remix, v("Midnight City", "M83 - Topic", 400)), 0);
  assert.ok(rate(remix, v("Midnight City (Eric Prydz Private Remix)", "M83 - Topic", 401)) >= 30);
});

test("French titles, two artists and a label's upload are found; without lengths the words decide", () => {
  assert.ok(rate({ title: "Balance ton quoi", artist: "Angèle" }, v("Angèle - Balance Ton Quoi [CLIP OFFICIEL]", "Angèle VEVO")) >= 30);
  assert.ok(rate({ title: "Alors On Danse - Radio Edit", artist: "Stromae", durationMs: 206_000 }, v("Stromae - Alors On Danse (Official Video)", "StromaeVEVO", 211)) >= 30);
  assert.ok(rate({ title: "Fuel to Fire", artist: "Agnes Obel" }, v("Agnes Obel - Fuel To Fire (Official Audio)", "[PIAS]")) >= 30);
  assert.ok(rate({ title: "Midnight", artist: "The Strokes" }, v("Midnight (Official Video)", "strokesVEVO")) >= 30);
  // a fan's upload with the right words is still a fan's upload
  assert.equal(rate({ title: "Balance ton quoi", artist: "Angèle" }, v("Angèle - Balance ton quoi (paroles)", "Paroles FR")), 0);
  assert.deepEqual(best({ title: "Balance ton quoi", artist: "Angèle" }, []), []);
});

test("titles lose what a video leaves out, but never everything", () => {
  assert.equal(core("Heroes - 2017 Remaster"), "heroes");
  assert.equal(core("(I Can't Get No) Satisfaction - Mono Version"), "i cant get no satisfaction");
  assert.equal(core("Déjà Vu (feat. JAY-Z)"), "deja vu");
  assert.equal(core("(with you)"), "with you");
});

test("addresses and lengths are read in every form", () => {
  for (const u of ["https://youtu.be/dX3k_QDnzHE?t=4", "https://www.youtube.com/watch?app=x&v=dX3k_QDnzHE", "https://www.youtube-nocookie.com/embed/dX3k_QDnzHE"]) assert.equal(videoId(u), "dX3k_QDnzHE");
  assert.equal(videoId("https://vimeo.com/12"), undefined);
  assert.equal(songId("https://open.spotify.com/intl-fr/track/1eyzqe2QqGZUmfcPZtrIyt?si=x"), "1eyzqe2QqGZUmfcPZtrIyt");
  assert.equal(songId("https://open.spotify.com/album/1"), undefined);
  assert.equal(seconds("PT4M3S"), 243);
  assert.equal(seconds("PT1H2S"), 3602);
  assert.equal(seconds("soon"), undefined);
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

test("a small difference is left alone, a bigger one is put right once in a while, a skip at once", () => {
  assert.equal(shouldJump(1.4, 60, true), false);
  assert.equal(shouldJump(-3, 8, true), false);
  assert.equal(shouldJump(-3, 25, true), true);
  assert.equal(shouldJump(30, 5, true), true);
  assert.equal(shouldJump(30, 2, true), false);
  // a film with another length can't be followed to the second
  assert.equal(shouldJump(12, 60, false), false);
  assert.equal(shouldJump(40, 60, false), true);
  assert.ok(learn(0.9, -1) > 0.9 && learn(0.9, 1) < 0.9 && learn(0.2, 3) === 0);
});
