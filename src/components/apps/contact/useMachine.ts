"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { SHEET_L, SHEET_W } from "@/components/room/sheet";
import { useRoom, writing } from "@/components/room/stage";
import { useReduced } from "@/hooks/env";
import { useSound } from "@/lib/sound";
import { isWide, onPhoto, pageFor, type Page, type View } from "./place";

export type Field = HTMLInputElement | HTMLTextAreaElement;
type El = React.RefObject<HTMLElement | null>;

const typesetting = () => import("./typeset");
/** what isn't typed on the sheet, and so isn't printed on the room's paper */
const NOT_INK = ".tw-ideas, .tw-do, .tw-air, button";

/** it comes up like something on a ratchet: quick, and held for an instant at each tooth */
const ratchet = (t: number) => {
  const teeth = 5;
  const v = t + (0.8 * Math.sin(2 * Math.PI * teeth * t - Math.PI)) / (2 * Math.PI * teeth);
  return 1 - (1 - v) ** 1.6;
};

/** the menu bar and the Dock, whichever of them this window has */
const bars = (H: number): View["bars"] => {
  const at = (css: string) => [...document.querySelectorAll<HTMLElement>(css)].filter((e) => e.offsetHeight > 0);
  return {
    top: Math.max(0, ...at(".os-menubar").map((e) => e.offsetTop + e.offsetHeight)) || 40,
    foot: Math.max(0, ...at(".os-tabbar, .os-dock").map((e) => H - e.offsetTop)) || 84,
  };
};

/**
 * The sheet of the page and the sheet in the room are one thing: this keeps
 * them the same size in the same place, and prints the page's words on the
 * room's paper whenever the page itself can't be there. Without a room it
 * still finds the sheet its place, clear of a phone's keyboard.
 *
 * `slip` holds the sheet and its tabs, and moves when paper comes out of the
 * roller. `shown`: what the sheet carries, "compose" while it is to write on.
 */
export function useMachine(root: El, slip: El, sheet: El, tabs: El, shown: string) {
  const read = shown !== "compose";
  const r = useRoom();
  const reduced = useReduced();
  const { blip } = useSound();
  /** no sheet in the machine, a new one on its way in (0 to 1), or null: it's in */
  const feed = useRef<number | null>(null);
  const gone = useRef(false);
  /** when the folding started: the tap that sent it doesn't also skip it */
  const began = useRef(0);
  /** where the letter was scrolled to, in case it comes back */
  const held = useRef<[Element, number][]>([]);
  const sound = useRef(blip);
  useEffect(() => {
    sound.current = blip;
  }, [blip]);

  useEffect(() => {
    writing.set(true);
    return () => writing.set(false);
  }, []);

  const lay = (p: Page) => {
    const s = root.current?.style;
    s?.setProperty("--x", `${p.x}px`);
    s?.setProperty("--w", `${p.w}px`);
    s?.setProperty("--base", `${p.base}px`);
    s?.setProperty("--top", `${p.top}px`);
  };

  /** the line being written stays in sight; paper that has to move for it moves in one short pull */
  const reveal = (el: Field, line?: { at: number; tall: number }) => {
    let box = el.parentElement;
    while (box && box !== sheet.current && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (!box || box === sheet.current) return;
    const was = box.scrollTop;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + was + (line?.at ?? 0);
    const tall = line?.tall ?? el.offsetHeight;
    if (el instanceof HTMLTextAreaElement && !line) box.scrollTop = box.scrollHeight;
    else if (top < was + 16) box.scrollTop = top - 16;
    else if (top + tall > was + box.clientHeight - 28) box.scrollTop = top + tall - box.clientHeight + 28;
    const by = box.scrollTop - was;
    if (by < 4 || by > 90 || reduced) return;
    for (const c of box.children) c.animate([{ translate: `0 ${by}px` }, { translate: "0 0" }], { duration: 120, easing: "cubic-bezier(.2,.9,.25,1)" });
  };

  // where the sheet stands, in this window, above this keyboard
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let was = "";
    const vv = window.visualViewport;
    const place = () => {
      const [W, H] = [document.documentElement.clientWidth, Math.max(window.innerHeight, document.documentElement.clientHeight)];
      const field = document.activeElement;
      const typing = !!field && el.contains(field) && field.matches("input, textarea");
      // (a pinch makes it smaller too, and that isn't a keyboard)
      const free = vv && typing && !isWide(W, H) && vv.scale < 1.1 && vv.height < H - 130 ? { top: vv.offsetTop, bottom: vv.offsetTop + vv.height } : null;
      const v: View = { read: false, free, bars: bars(H) };
      if (read) {
        // the machine only goes down for what wouldn't fit over it
        const p = pageFor(W, H, v);
        const roll = el.querySelector<HTMLElement>(".tw-view:not([data-off]) .tw-roll");
        const [first, last] = [roll?.firstElementChild, roll?.lastElementChild];
        v.read = !!first && !!last && last.getBoundingClientRect().bottom - first.getBoundingClientRect().top > p.base - p.top - 44;
      }
      const key = JSON.stringify([W, H, v]);
      if (key === was) return;
      was = key;
      el.toggleAttribute("data-typing", !!free);
      if (r) {
        r.machine.stand(v);
        r.redraw();
        if (free) lay(r.page());
      } else {
        const { page, photo } = onPhoto(W, H, pageFor(W, H, v));
        lay(page);
        const picture = document.querySelector<HTMLElement>(".room-photo");
        if (picture) Object.assign(picture.style, { backgroundSize: photo.size, backgroundPosition: photo.at });
      }
      if (free) reveal(field as Field, field instanceof HTMLInputElement ? { at: 0, tall: 44 } : undefined);
    };
    place();
    // what there is to read may still be on its way
    const more = new ResizeObserver(place);
    if (read) for (const c of el.querySelector(".tw-view:not([data-off]) .tw-roll")?.children ?? []) more.observe(c);
    // (between two fields nothing has focus for a moment)
    const left = () => window.setTimeout(place);
    vv?.addEventListener("resize", place);
    vv?.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    el.addEventListener("focusin", place);
    el.addEventListener("focusout", left);
    return () => {
      more.disconnect();
      document.querySelector(".room-photo")?.removeAttribute("style");
      vv?.removeEventListener("resize", place);
      vv?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      el.removeEventListener("focusin", place);
      el.removeEventListener("focusout", left);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, shown]);

  useEffect(() => {
    const el = root.current;
    const paper = sheet.current;
    const move = slip.current;
    const nav = tabs.current;
    if (!r || !el || !paper || !move || !nav) return;
    const m = r.machine;
    let dead = false;
    let was = "";
    let last = performance.now();
    let inked: boolean | null = null;
    let printed = false;
    let fresh = 0;
    /** how much of the sheet is out, in px: as wanted, and as last drawn */
    let out = -1;
    let drawn = -1;
    let tucked = "";
    let toned = "";
    m.hush(true);
    // the words on the room's paper until the page's own can lie on it
    const ink = async (on: boolean) => {
      if (inked === on) return;
      inked = on;
      const { typeset, blank } = await typesetting();
      const tex = on ? await typeset(paper, paper.offsetHeight, { skip: NOT_INK }) : blank(paper.offsetWidth, Math.max(window.innerHeight, paper.offsetHeight));
      if (dead || inked !== on) return tex.dispose();
      r.show("letter", tex);
      printed = true;
    };
    /** each tab goes in behind the paper right where its edge is */
    const tuck = () => {
      const w = paper.offsetWidth;
      for (const t of nav.children as HTMLCollectionOf<HTMLElement>) {
        const [a, b] = [m.edge(t.offsetLeft / w), m.edge((t.offsetLeft + t.offsetWidth) / w)];
        t.style.transform = `matrix(1, ${((b - a) / t.offsetWidth).toFixed(4)}, 0, 1, 0, ${((a + b) / 2).toFixed(2)})`;
      }
    };
    /** and the open one is the paper: it takes its colour from the picture just drawn, between the stripes and the first line */
    const tone = (p: Page) => {
      const t = nav.querySelector<HTMLElement>("[aria-current]");
      if (!t) return true;
      const gl = r.gl.getContext();
      const k = r.gl.getPixelRatio();
      const u = (t.offsetLeft + t.offsetWidth / 2) / p.w;
      const px = new Uint8Array(16 * 2 * 4);
      gl.readPixels(Math.round((p.x + u * p.w) * k) - 8, gl.drawingBufferHeight - Math.round((p.base - out + m.edge(u) + 16) * k), 16, 2, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const c = [0, 1, 2].map((i) => Math.round(px.reduce((s, v, j) => (j % 4 === i ? s + v : s), 0) / 32));
      // nothing was drawn this time
      if (c[0] + c[1] + c[2] === 0) return false;
      nav.style.setProperty("--sheet", `rgb(${c.join(" ")})`);
      return true;
    };
    // a room that keeps still only draws when asked
    const grown = new ResizeObserver(() => r.redraw());
    grown.observe(paper);
    const stop = r.onFrame(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = r.page();
      const key = `${p.x},${p.w},${p.base},${p.top}`;
      const moved = key !== was;
      if (moved) {
        was = key;
        lay(p);
      }
      const tall = paper.offsetHeight;
      // (what the picture shows is what was asked for a frame ago)
      drawn = out;
      const before = out;
      if (!m.busy) {
        if (gone.current) out = 0;
        else if (feed.current != null) {
          if (r.arriving && printed) feed.current = Math.min(1, feed.current + dt / 0.42);
          out = tall * ratchet(feed.current);
          if (feed.current >= 1) feed.current = null;
        } else if (p.full || moved || reduced || out < 0) out = drawn = tall;
        else if (out !== tall) {
          const d = tall - out;
          out = Math.abs(d) < 0.5 ? tall : out + d * (1 - Math.exp(-(Math.abs(d) < 70 ? 24 : 13) * dt));
        }
        if (m.roll((out / p.w) * SHEET_W)) r.redraw();
      }
      const shift = p.full || Math.abs(tall - drawn) < 0.3 ? 0 : tall - drawn;
      const slid = shift ? `0 ${shift.toFixed(1)}px` : "";
      if (move.style.translate !== slid) move.style.translate = slid;

      const there = r.seated && !m.busy && !gone.current && feed.current == null;
      if (there !== el.hasAttribute("data-there")) el.toggleAttribute("data-there", there);
      if (there) {
        const names = `${p.w},${nav.childElementCount},${nav.offsetWidth}`;
        if (names !== tucked) {
          tucked = names;
          tuck();
        }
        const light = `${names},${nav.querySelector("[aria-current]")?.getAttribute("href")},${p.full},${r.hour.elevation.toFixed(1)},${r.lampOn.desk.toFixed(1)}`;
        if (light !== toned) {
          // (once the picture shows it where it is)
          if (!moved && before === out && tone(p)) toned = light;
          else r.redraw();
        }
      }
      // a new sheet comes in already typed; a few frames, so that the page has set it
      fresh = feed.current === 0 ? fresh + 1 : 0;
      if (fresh === 1) {
        inked = null;
        printed = false;
      }
      if (there) void ink(false);
      else if (!m.busy && !gone.current && inked !== true && (feed.current == null || fresh > 2)) void ink(true);
    });
    return () => {
      dead = true;
      stop();
      grown.disconnect();
      m.hush(false);
      m.stand({ read: false, free: null, bars: { top: 40, foot: 84 } });
      m.settle();
      m.rest();
      el.removeAttribute("data-there");
      move.style.translate = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, reduced]);

  /** what the caret is doing, for the keys, the ribbon and the bell */
  const strike = (el: Field, typed: string | null, kind: string) => {
    const b = sound.current;
    if (kind.startsWith("delete")) b("space");
    else if (kind === "insertLineBreak" || typed === "\n") b("carriage");
    else if (typed) b(typed === " " ? "space" : "type");
    const m = r?.machine;
    if (!m) return;
    if (kind === "insertLineBreak") m.feed();
    else m.press(typed?.slice(-1) || " ");
  };
  /** the ribbon goes where the caret is, and the paper so that it can be seen */
  const follow = async (el: Field, typing = false) => {
    const paper = sheet.current;
    if (!paper || !el.isConnected) return;
    let col = 0;
    try {
      col = el.selectionEnd ?? el.value.length;
    } catch {}
    const end = col === el.value.length;
    if (typing && end) reveal(el);
    const { columns, pitch, wrapType } = await typesetting();
    if (!el.isConnected) return;
    const cs = getComputedStyle(el);
    if (el instanceof HTMLTextAreaElement) {
      const cols = columns(el);
      const lines = wrapType(el.value, cols);
      const i = lines.findLastIndex((l) => l.from <= col);
      col -= lines[i]?.from ?? 0;
      // the bell, a few letters before the edge
      if (typing && col === cols - 5) sound.current("ding");
      const tall = parseFloat(cs.lineHeight);
      if (typing && !end) reveal(el, { at: i * tall, tall });
    }
    const x = el.getBoundingClientRect().left - paper.getBoundingClientRect().left + parseFloat(cs.paddingLeft) + (col + 0.5) * pitch(cs);
    r?.machine.aim((Math.min(x, paper.offsetWidth - 20) / paper.offsetWidth - 0.5) * SHEET_W);
  };
  const keyAt = (x: number, y: number) => {
    const k = r?.seated ? r.keyAt(x, y) : null;
    if (k) r?.machine.press(k);
    return k;
  };
  /** the sheet folds; false when there is nothing to fold */
  const fold = async () => {
    const m = r?.machine;
    const paper = sheet.current;
    if (!m || !paper || reduced) return false;
    began.current = performance.now();
    try {
      const { typeset } = await typesetting();
      // the whole letter goes, from its first line
      held.current = [...paper.querySelectorAll(".tw-letter :is(.tw-scroll, .tw-roll)")].map((e) => [e, e.scrollTop]);
      held.current.forEach(([e]) => (e.scrollTop = 0));
      const print = await typeset(paper, (paper.offsetWidth * SHEET_L) / SHEET_W, { skip: NOT_INK, whole: true });
      const b = sound.current;
      b("page");
      // a crease each time
      const ids = [370, 550, 730, 910].map((ms) => window.setTimeout(() => b("fold"), ms));
      await m.fold(print);
      ids.forEach((id) => window.clearTimeout(id));
      return true;
    } catch {
      // it goes all the same, only without the show
      return false;
    }
  };
  // a tap anywhere, or a key, and it's done
  useEffect(() => {
    if (!r) return;
    const m = r.machine;
    const hurry = () => m.busy && performance.now() - began.current > 250 && m.hurry();
    window.addEventListener("pointerdown", hurry);
    window.addEventListener("keydown", hurry);
    return () => {
      window.removeEventListener("pointerdown", hurry);
      window.removeEventListener("keydown", hurry);
    };
  }, [r]);
  const fly = async () => {
    sound.current("send");
    if (!r || reduced) return;
    gone.current = true;
    await r.machine.fly();
  };
  /** back as it was, to the line that was in sight */
  const unfold = async () => {
    if (r && !reduced) await r.machine.open();
    held.current.forEach(([e, y]) => (e.scrollTop = y));
  };
  /** a clean sheet after one has gone */
  const next = () => {
    if (r && !reduced) {
      if (!gone.current) sound.current("page");
      feed.current = 0;
    }
    gone.current = false;
  };

  return { on: !!r, strike, follow, keyAt, fold, fly, unfold, next };
}
export type Machine = ReturnType<typeof useMachine>;
