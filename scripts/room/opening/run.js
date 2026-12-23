/* global Opening, PICTURES */
/** Runs an opening on a canvas until it says it is over; returns the way to talk to it. */
function run(canvas, o, say) {
  const it = new Opening(canvas, o);
  const next = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (f) => setTimeout(() => f(performance.now()), 16);
  let last = 0;
  let first = true;
  let landing = false;
  let over = false;
  const loop = (now) => {
    if (over) return;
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

  if (PICTURES) {
    const hours = ["day", "dusk", "night"];
    const mine = hours.includes(o.sky) ? o.sky : "dusk";
    const kind = o.w / o.h < 1.15 ? "m" : "d";
    const get = async (hour) => {
      const three = await Promise.all(
        [0, 1, 2].map(async (i) => createImageBitmap(await (await fetch(`${o.base}o-${kind}-${hour}-${i}.webp`)).blob()))
      );
      it.photos[hour] = three;
    };
    (async () => {
      await get(mine);
      // the other hours only for whoever has to wait
      await new Promise((f) => setTimeout(f, 1500));
      for (const h of hours) if (h !== mine && !it.ready && !o.spare) await get(h);
    })().catch(() => say("lost"));
  }
  return (m) => {
    if (m.stop) over = true;
    if (m.load != null) it.load = Math.max(it.load, m.load);
    if (m.photo) it.photo = true;
    if (m.ready) it.ready = true;
    if (m.w) it.size(m.w, m.h, m.ratio);
  };
}
if (typeof document === "undefined") {
  let to = null;
  self.onmessage = (e) => (to ? to(e.data) : (to = run(e.data.canvas, e.data, (m) => self.postMessage(m))));
} else self.emOpening = run;
