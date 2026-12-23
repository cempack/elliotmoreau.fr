/**
 * When the arrival plays (the computer powering up into the
 * Desktop). Never on a reload: once seen in a tab, it stays away from that
 * tab for six hours. After that it comes back on its own only when there
 * is something new to arrive to:
 *
 *  - this device has never seen it;
 *  - emOS has a new release (RELEASE below);
 *  - the light is new: it has been at least 20 hours since the last
 *    arrival, and the sky it would land in (dawn, day, dusk or night) has
 *    not had one for a week. Toulouse at night is another arrival than
 *    Toulouse at noon; a daily visitor gets one now and then, never twice
 *    in a day.
 *
 * And whenever asked: Restart, or "Watch the arrival again" (the Desktop's
 * right-click menu, Spotlight) leave a note in em-boot that plays it.
 *
 * Decided before first paint by INTRO_SCRIPT (after SKY_SCRIPT, which has
 * just put the sky on <html>), so a skipped intro never flashes and a
 * playing one never pops in late. Plain module: the layout imports it on
 * the server.
 */

export const RELEASE = "26.12";
const ARRIVALS = "em-arrivals";
const SIX_HOURS = 6 * 3600e3;
const DAY_ISH = 20 * 3600e3;
const WEEK = 7 * 24 * 3600e3;

// Escape or a tap should work even before the first React effect runs.
// Opening.tsx takes ownership of input as soon as it hydrates.
export const INTRO_SCRIPT = `try{var d=document.documentElement,p=location.pathname,n=Date.now(),S=sessionStorage,s=S.getItem("em-intro"),y=0,o=new URLSearchParams(location.search).get("opening");if(s==="1"){s=""+n;S.setItem("em-intro",s)}if(o==="neon"||o==="zoom"){S.setItem("em-opening",o);y=1}else if(S.getItem("em-boot")){S.removeItem("em-boot");y=1}else if(!s||n-s>${SIX_HOURS}){var a=JSON.parse(localStorage.getItem("${ARRIVALS}")||"null"),k=d.dataset.sky||"day";y=!a||a.v!=="${RELEASE}"||(n-(a.last||0)>${DAY_ISH}&&n-(a[k]||0)>${WEEK})}if(!y)d.dataset.intro="done";else if(p==="/"||p==="/fr"||p==="/fr/")d.dataset.introUp="first"}catch(e){}
;(() => {
  const root = document.documentElement;
  if (!root.dataset.introUp || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // the opening's own file, asked for before anything else on the page (intro/opening-script.ts takes it from there)
  try {
    if (window.Worker && HTMLCanvasElement.prototype.transferControlToOffscreen && localStorage.getItem("em-classic-desktop") !== "1") {
      const w = (window.emWorker = new Worker("${process.env.ROOM_FILES ?? "/room/"}o-" + (sessionStorage.getItem("em-opening") || "neon") + ".js"));
      w.onerror = () => (w.lost = true);
    }
  } catch {}
  const controller = new AbortController();
  const options = {capture: true, signal: controller.signal};
  function skip(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || root.dataset.intro === "done") return;
    controller.abort();
    e.preventDefault();
    e.stopPropagation();
    root.dataset.intro = "done";
    delete root.dataset.introUp;
    try { sessionStorage.setItem("em-intro", String(Date.now())); } catch {}
  }
  addEventListener("keydown",skip,options);
  addEventListener("pointerdown",skip,options);
  addEventListener("em:gate-ready",()=>controller.abort(),options);
  setTimeout(()=>controller.abort(),60000);
})();`;

/** the arrival has played: this tab has seen it, and so has this device, in this light */
export function rememberArrival() {
  const now = Date.now();
  try {
    sessionStorage.setItem("em-intro", String(now));
  } catch {}
  try {
    const sky = document.documentElement.dataset.sky || "day";
    const was = JSON.parse(localStorage.getItem(ARRIVALS) || "null") as Record<string, unknown> | null;
    const kept = was && was.v === RELEASE ? was : {};
    localStorage.setItem(ARRIVALS, JSON.stringify({ ...kept, v: RELEASE, last: now, [sky]: now }));
  } catch {}
}
