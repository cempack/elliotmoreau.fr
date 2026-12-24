import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { repoFilm, repoScreens, readmeExample, sameScreen, screenPath } from "../../src/lib/repoMedia";
import { pageMedia, publicAddress } from "../../src/lib/pageMedia";
import { layOut } from "../../src/server/projects/reel";

const base = "https://raw.githubusercontent.com/cempack/example/HEAD/";
test("README gallery preserves the order of inline and Markdown images and ignores ornament", () => {
  const text = [
    "![Logo](assets/logo.png)",
    "![Badge](https://img.shields.io/badge/version.png)",
    '<img width="96" src="small.png">',
    '<img alt="Night" src="./screens/dark.png" width="360">',
    "![Day](screens/light.png)",
    "![Duplicate](./screens/light.png?raw=1)",
  ].join("\n");
  assert.deepEqual(repoScreens(text, base, "example"), [
    { url: base + "screens/dark.png", alt: "Night" },
    { url: base + "screens/light.png", alt: "Day" },
  ]);
});
test("a photo can only come from the selected project on GitHub", () => {
  const md = [
    "//images.example.net/tracker.png",
    "https://raw.githubusercontent.com/cempack/another/main/image.png",
    "../../foreign/picture.png",
    "data:image/png;base64,abc",
    "https://github.com/cempack/example/blob/main/screen.png",
  ]
    .map((src) => "![Photo](" + src + ")")
    .join("\n");
  assert.deepEqual(repoScreens(md, base, "example"), [
    { url: base.replace("HEAD/", "main/screen.png"), alt: "Photo" },
  ]);
});
test("README examples preserve spacing, stay bounded, and do not become gallery entries", () => {
  const md = "```sh\n  example --output demo.html\n![Example](sample.png)\n" + "echo ok\n".repeat(50) + "```";
  assert.equal(readmeExample(md).split("\n").length, 14);
  assert.ok(readmeExample(md).startsWith("  example --output"));
  assert.deepEqual(repoScreens(md, base, "example"), []);
  assert.equal(readmeExample("No sample"), "");
});
test("cached screenshot URLs follow files when the README changes order", () => {
  const shot = "![My app](demo/first%20run.png)";
  const [before] = repoScreens(shot, base, "example");
  const [added, after] = repoScreens("![Intro](new.png)\n" + shot, base, "example");
  const url = screenPath("example", before);
  assert.equal(screenPath("example", after), url);
  assert.notEqual(screenPath("example", added), url);
  assert.equal(new URL(url, "https://example.test").searchParams.get("file"), new URL(before.url).pathname);
});
test("a screenshot is found whether the default branch goes by HEAD or by its name", () => {
  assert.ok(sameScreen("/cempack/a/HEAD/docs/x.png", "/cempack/a/main/docs/x.png"));
  assert.ok(!sameScreen("/cempack/a/HEAD/docs/x.png", "/cempack/a/main/docs/y.png"));
  assert.ok(!sameScreen("/cempack/a/HEAD/docs/x.png", "/cempack/b/main/docs/x.png"));
  assert.ok(!sameScreen("/cempack/a/dev/docs/x.png", "/cempack/a/main/docs/x.png"));
});

test("the film of a README: its first video, else its first GIF, and only its own", () => {
  const gif = "![Demo](docs/demo.gif)\n";
  assert.deepEqual(repoFilm(gif, base, "example"), { url: base + "docs/demo.gif", kind: "gif" });
  assert.deepEqual(repoFilm(gif + '<video src="docs/tour.mp4" controls></video>', base, "example"), { url: base + "docs/tour.mp4", kind: "video" });
  const dropped = "https://github.com/user-attachments/assets/0f0c-11";
  assert.deepEqual(repoFilm(`Look:\n\n${dropped}\n`, base, "example"), { url: dropped, kind: "video" });
  assert.equal(repoFilm('<video src="https://example.net/a.mp4"></video>\n![Shot](a.png)', base, "example"), null);
});
test("a page outside GitHub gives its video, the small one, with its poster", () => {
  const page = `<meta property="og:image" content="/card.jpg">
    <video poster="/still.webp"><source media="(max-width: 40rem)" src="/small.mp4"><source src="/large.mp4"></video>`;
  assert.deepEqual(pageMedia(page, "https://game.example.com/"), {
    picture: "https://game.example.com/still.webp",
    film: { url: "https://game.example.com/small.mp4", kind: "video" },
  });
  assert.deepEqual(pageMedia('<meta content="card.jpg" property="og:image"><video src="http://10.0.0.1/a.mp4"></video>', "https://game.example.com/"), {
    picture: "https://game.example.com/card.jpg",
    film: null,
  });
});
test("only addresses on the open web are fetched", () => {
  for (const no of ["http://example.com", "https://localhost/a", "https://127.0.0.1/a", "https://[::1]/", "https://db.internal/", "https://a.example.com:8443/", "file:///etc/passwd", "https://coolify"])
    assert.equal(publicAddress(no), null, no);
  assert.equal(publicAddress("https://incendera.com"), "https://incendera.com/");
});
test("a GIF is laid out frame by frame, with how long each stays", async () => {
  const frame = (c: string) => sharp({ create: { width: 40, height: 20, channels: 3, background: c } }).png().toBuffer();
  const gif = await sharp(await Promise.all(["#ff0000", "#00ff00", "#0000ff"].map(frame)), { join: { animated: true } }).gif({ delay: [50, 200, 70] }).toBuffer();
  const { data, reel } = await layOut(gif);
  assert.deepEqual(reel.stays, [50, 200, 70]);
  assert.equal(reel.aspect, 2);
  const meta = await sharp(data).metadata();
  assert.deepEqual([meta.width, meta.height], [reel.cols * 40, reel.rows * 20]);
});
