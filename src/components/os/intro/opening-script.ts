/**
 * Starts the opening from the HTML itself, before any of the site's code is there: a worker draws
 * it (scripts/room/opening), so it keeps moving while the page unpacks the room. Opening.tsx takes
 * over once it hydrates, through `window.emShow`.
 *
 * `?opening=neon|zoom` picks one of the two and plays it, until Elliot has chosen.
 */
export type Said = "first" | "landing" | "done" | "lost";
export type Show = {
  /** what it said last */
  said?: Said;
  hear?: (m: Said) => void;
  tell: (m: { load?: number; photo?: true; ready?: true; stop?: true; w?: number; h?: number; ratio?: number }) => void;
};
declare global {
  interface Window {
    emShow?: Show;
  }
}

/** what the page itself weighs before it can ask for the room, in bytes, and its share of the wait */
const PAGE = 1.05e6;
export const PAGE_PART = 0.14;
/** sharper than this shows no difference on a line that glows */
export const SHARP = 2;

export const openingScript = (base: string) => `(() => {
  const root = document.documentElement, box = document.currentScript.parentElement, canvas = box.querySelector("canvas");
  if (!root.dataset.introUp || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let which = "neon", known = false;
  try {
    which = sessionStorage.getItem("em-opening") || which;
    known = !!localStorage.getItem("em-arrivals");
    if (localStorage.getItem("em-classic-desktop") === "1") return;
  } catch {}
  box.dataset.show = which;
  const sky = root.dataset.sky || "day", w = innerWidth, h = innerHeight, spare = !!(navigator.connection && navigator.connection.saveData);
  const o = {w, h, ratio: Math.min(devicePixelRatio || 1, ${SHARP}), sky, quick: known, spare, base: new URL("${base}", location.href).href};
  const show = window.emShow = {tell(m) { wait.push(m); }}, wait = [];
  const say = (m) => {
    show.said = m;
    if (m === "first") box.dataset.on = "";
    if (show.hear) show.hear(m);
  };
  const file = "${base}o-" + which + ".js";
  const up = (tell) => { show.tell = tell; wait.splice(0).forEach(tell); };
  if (canvas.transferControlToOffscreen && window.Worker) {
    const worker = window.emWorker || new Worker(file), off = canvas.transferControlToOffscreen();
    worker.onmessage = (e) => say(e.data);
    worker.onerror = () => say("lost");
    if (worker.lost) say("lost");
    worker.postMessage({canvas: off, ...o}, [off]);
    up((m) => { worker.postMessage(m); if (m.stop) setTimeout(() => worker.terminate(), 100); });
  } else {
    const s = document.createElement("script");
    s.src = file;
    s.onload = () => up(emOpening(canvas, o, say));
    s.onerror = () => say("lost");
    document.head.append(s);
  }
  const photo = new Image();
  photo.src = "/room/still-home-" + (sky === "dawn" ? "dusk" : sky) + (w / h <= 1.15 ? "-tall" : "") + ".webp";
  photo.decode().then(() => show.tell({photo: true}), () => {});
  const timer = setInterval(() => {
    let n = 0;
    for (const e of performance.getEntriesByType("resource")) n += e.encodedBodySize || 0;
    show.tell({load: Math.min(1, n / ${PAGE}) * ${PAGE_PART}});
    if (n > ${PAGE} || show.said === "done") clearInterval(timer);
  }, 200);
})();`;
