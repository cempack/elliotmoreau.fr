/* global Dust */
/** Runs an opening on a canvas until it says it is over; returns the way to talk to it. */
function run(canvas, o, say) {
  let it;
  try {
    it = new Dust(canvas, o);
  } catch (e) {
    console.warn("No opening:", e);
    say("lost");
    return () => {};
  }
  const next = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (f) => setTimeout(() => f(performance.now()), 16);
  let last = 0;
  let first = true;
  let landing = false;
  let over = false;
  const loop = (now) => {
    if (over) return;
    // 60 pictures a second at the most, whatever the screen asks for; half that where it's too much
    if (last && now - last < (it.half ? 30 : 14)) return void next(loop);
    const dt = last ? Math.min(it.ready ? 0.25 : 0.12, (now - last) / 1000) : 0;
    last = now;
    const more = it.frame(dt);
    if (first) say("first");
    first = false;
    if (it.end >= 0 && !landing) say("landing");
    landing = it.end >= 0;
    if (!more) return say("done");
    next(loop);
  };
  next(loop);

  // where each grain belongs, and the photo of the hour (the page is loading that one already)
  const exact = { premultiplyAlpha: "none", colorSpaceConversion: "none" };
  const get = async (url) => createImageBitmap(await (await fetch(url)).blob(), exact);
  Promise.all([get(o.map), get(o.photo)]).then(
    (both) => over || it.give(...both),
    () => {}
  );
  return (m) => {
    if (m.stop) over = true;
    if (m.load != null) it.load = Math.max(it.load, m.load);
    if (m.ready) it.ready = true;
    if (m.w) it.size(m.w, m.h, m.ratio);
  };
}
if (typeof document === "undefined") {
  let to = null;
  self.onmessage = (e) => (to ? to(e.data) : (to = run(e.data.canvas, e.data, (m) => self.postMessage(m))));
} else self.emOpening = run;
