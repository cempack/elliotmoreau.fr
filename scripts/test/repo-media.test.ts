import { test } from "node:test";
import assert from "node:assert/strict";
import { repoScreens, readmeExample, sameScreen, screenPath } from "../../src/lib/repoMedia";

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
