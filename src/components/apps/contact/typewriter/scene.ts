import {
  P,
  box,
  clamp,
  clearDepth,
  draw,
  ease,
  face,
  foldChar,
  glyphOf,
  halo,
  inShadow,
  len,
  lit,
  makeCam,
  makeShadow,
  norm,
  pack,
  prism,
  ramp,
  renderShadow,
  sub,
  turntable,
  turntableInk,
  type Cam,
  type Face,
  type Raster,
  type Shadow,
  type V3,
} from "@/lib/pixel3d";
import { COLS, type Sheet } from "./paper";

/**
 * Mail's typewriter: a pixel machine on a turntable, in the Atlas globe's
 * inks, that types the letter as it is written. Today's date goes on top
 * in red, then the subject, then the message, a key going down for each
 * letter as it strikes. The carriage steps along and flies back at the end
 * of a line, the bell rings near the margin, the paper rolls up as the
 * letter grows, and can roll back to an earlier line for a correction.
 * A French machine: AZERTY, the full stop on the ; key and the
 * hyphen on the 6. It only paints while something moves: a still machine
 * costs nothing.
 */

// Paper dimensions in local coordinates, independent of the pixel grid.
const SW = 60;
const MARG = 4;
const PITCH = (SW - 2 * MARG) / COLS;
const LINE = 7.3;
const TOPM = 8;
const PAPER_W = 1.9;
const TEX = PAPER_W / SW;
const PB: V3 = [0, 1.1, -0.47];
const PT: V3 = [0, 2.6, -0.85];
/** how many texels of the sheet show between the platen and the paper's top */
const VIS = len(sub(PT, PB)) / TEX;
/** the pitch that looks straight at the sheet: its texels then keep their size on screen */
const FACE_ON = Math.atan2(PB[2] - PT[2], PT[1] - PB[1]);
/** the middle of the line being typed, eight texels up the sheet from the platen */
const TYPE_AT: V3 = [0, PB[1] + ((PT[1] - PB[1]) * 8) / VIS, PB[2] + ((PT[2] - PB[2]) * 8) / VIS];

const carrAt = (col: number) => PAPER_W / 2 - (MARG + col * PITCH) * TEX;
/** the paper's travel with `line` at the typing point, just clear of the bail */
const feedAt = (line: number) => TOPM + 9 + line * LINE;
const deckY = (z: number) => 0.16 + ((1.2 - z) / 1.05) * 0.46;

// AZERTY, front row first
const ROWS = ["WXCVBN,;:!", "QSDFGHJKLM", "AZERTYUIOP", "1234567890"];
const KEYS: { x: number; z: number; deck: number; y: number }[] = [];
const keyOf = new Map<string, number>();
ROWS.forEach((row, r) =>
  [...row].forEach((ch, i) => {
    const z = 1.02 - r * 0.215;
    KEYS.push({ x: (i - 4.5) * 0.245 + 0.1 - r * 0.05, z, deck: deckY(z), y: deckY(z) + 0.12 + r * 0.012 });
    keyOf.set(ch, KEYS.length - 1);
  }),
);
keyOf.set(".", keyOf.get(";")!);
keyOf.set("-", keyOf.get("6")!);
keyOf.set("'", keyOf.get("4")!);
keyOf.set("?", keyOf.get(",")!);

const BODY = ramp([
  [19, 32, 34],
  [28, 50, 51],
  [42, 78, 79],
  [63, 110, 102],
  [94, 145, 128],
  [171, 195, 152],
]);
const DARK = ramp([
  [8, 11, 12],
  [20, 24, 27],
  [28, 37, 39],
  [52, 64, 62],
]);
const CHROME = ramp([
  [55, 41, 57],
  [119, 87, 94],
  [169, 134, 119],
  [236, 196, 156],
  [255, 239, 208],
]);
const PAPER = pack([255, 248, 229]);
const RIBBON = ramp([
  [60, 14, 24],
  [150, 34, 52],
  [236, 58, 80],
]);
const L = norm([-0.55, 0.8, 0.45]);
const FLOOR_R = 2.45;

type Tween = { from: number; to: number; t0: number; dur: number };

/** the parts that never move: body, deck, hood, spools, type guide, turntable */
function frameFaces() {
  const F: Face[] = [];
  box(F, [-1.5, 0, -0.95], [1.5, 0.62, 0.15], "body");
  face(
    F,
    [
      [-1.5, 0.62, 0.15],
      [1.5, 0.62, 0.15],
      [1.5, 0.16, 1.2],
      [-1.5, 0.16, 1.2],
    ],
    "body",
  );
  face(
    F,
    [
      [-1.5, 0.16, 1.2],
      [1.5, 0.16, 1.2],
      [1.5, 0, 1.2],
      [-1.5, 0, 1.2],
    ],
    "body",
  );
  face(
    F,
    [
      [1.5, 0.16, 1.2],
      [1.5, 0.62, 0.15],
      [1.5, 0, 0.15],
      [1.5, 0, 1.2],
    ],
    "body",
  );
  face(
    F,
    [
      [-1.5, 0.62, 0.15],
      [-1.5, 0.16, 1.2],
      [-1.5, 0, 1.2],
      [-1.5, 0, 0.15],
    ],
    "body",
  );
  box(F, [-1.25, 0.62, -0.22], [1.25, 0.84, 0.16], "hood");
  // Curved enameled shell, brass rails and open double-deck ribbon reels.
  for (const sign of [-1, 1]) {
    const x = sign * 1.43;
    box(F, [x - 0.13, 0.13, -0.81], [x + 0.13, 0.84, 0.19], "body");
    for (let i = 0; i < 7; i++) {
      const z = 0.15 + i * 0.15,
        y = deckY(z);
      box(F, [x - 0.09, 0.02, z], [x + 0.09, y + 0.09, z + 0.15], "body");
      box(F, [x - 0.1, y + 0.09, z], [x + 0.1, y + 0.12, z + 0.15], "chrome");
    }
    const sx = sign * 0.9;
    prism(F, "y", [sx, 0.87, -0.03], 0.335, 0.046, 20, "chrome", "dark");
    prism(F, "y", [sx, 0.965, -0.03], 0.3, 0.055, 20, "dark", "spool");
    prism(F, "y", [sx, 1.04, -0.03], 0.067, 0.02, 10, "chrome", "chrome");
    for (let i = 0; i < 4; i++)
      box(F, [x - 0.08, 0.37 + i * 0.08, -0.83], [x + 0.08, 0.4 + i * 0.08, -0.81], "dark");
  }
  box(F, [-1.42, 0.03, 1.19], [1.42, 0.085, 1.22], "chrome");
  box(F, [-1.14, 0.11, -1.03], [1.14, 0.61, -0.94], "dark");
  box(F, [-0.54, 0.81, 0.13], [0.54, 0.855, 0.19], "chrome");
  box(F, [-0.06, 1.0, -0.44], [0.06, 1.1, -0.38], "chrome");
  turntable(F, FLOOR_R, 0, "floor");
  return F;
}

/** a key (a stem and a round cap) up and down */
const keyFaces = (k: (typeof KEYS)[number]) =>
  [0, 0.05].map((down) => {
    const F: Face[] = [];
    box(F, [k.x - 0.018, k.deck, k.z - 0.018], [k.x + 0.018, k.y - 0.02 - down, k.z + 0.018], "dark");
    prism(F, "y", [k.x, k.y - down, k.z], 0.088, 0.02, 8, "chrome", "cap", { on: down > 0 });
    return F;
  });

const spaceFaces = () =>
  [0, 0.04].map((down) => {
    const F: Face[] = [];
    box(F, [-0.8, 0.19 - down, 1.16], [0.8, 0.24 - down, 1.27], "chrome");
    return F;
  });

/** the carriage at cx: rail, platen and its knobs, paper bail, return lever, paper table, the sheet */
function carriageFaces(cx: number) {
  const F: Face[] = [];
  box(F, [-1.45 + cx, 0.62, -0.95], [1.45 + cx, 0.72, -0.3], "dark");
  prism(F, "x", [cx, 0.95, -0.62], 0.2, 1.3, 14, "dark", "dark");
  for (const s of [-1, 1]) prism(F, "x", [cx + s * 1.41, 0.95, -0.62], 0.25, 0.09, 14, "knob", "knobcap");
  box(F, [-1.2 + cx, 1.18, -0.465], [1.2 + cx, 1.215, -0.43], "chrome");
  box(F, [-1.92 + cx, 1.14, -0.36], [-1.32 + cx, 1.19, -0.3], "chrome");
  box(F, [-2.0 + cx, 1.1, -0.38], [-1.88 + cx, 1.24, -0.27], "dark");
  box(F, [cx - 0.88, 1.05, -0.88], [cx + 0.88, 1.37, -0.83], "dark");
  face(
    F,
    [
      [-0.95 + cx, PT[1], PT[2]],
      [0.95 + cx, PT[1], PT[2]],
      [0.95 + cx, PB[1], PB[2]],
      [-0.95 + cx, PB[1], PB[2]],
    ],
    "paper",
    { two: true, cast: false },
  );
  return F;
}

/** the typebar's flash as a letter strikes */
const flashFaces = () => {
  const F: Face[] = [];
  face(
    F,
    [
      [-0.025, 1.08, -0.42],
      [0.025, 1.08, -0.42],
      [0.025, 0.84, -0.1],
      [-0.025, 0.84, -0.1],
    ],
    "chrome",
    { two: true, cast: false },
  );
  return F;
};

export type TypewriterSound = "type" | "space" | "ding" | "carriage" | "erase" | "page";

export function makeTypewriter(reduced: boolean, onSound?: (s: TypewriterSound) => void) {
  const st = {
    user: 0,
    vYaw: 0,
    dragging: false,
    carr: carrAt(0),
    feed: 0,
    keyDown: -1,
    keyUntil: 0,
    spaceUntil: 0,
    strikeUntil: 0,
    spool: 0,
    S: null as Shadow | null,
    cam: null as Cam | null,
  };
  const anim: { carr: Tween | null; feed: Tween | null } = { carr: null, feed: null };
  const tween = (k: "carr" | "feed", to: number, dur: number, now: number) => {
    if (reduced) {
      st[k] = to;
      anim[k] = null;
      return;
    }
    anim[k] = { from: st[k], to, t0: now, dur };
  };

  // the geometry, built once; only the carriage is rebuilt, and only when it moves
  const still = frameFaces();
  const keys = KEYS.map(keyFaces);
  const space = spaceFaces();
  const flash = flashFaces();
  let carriage: Face[] = [];
  let carriageAt = NaN;
  let shadowAt = NaN;
  const F: Face[] = [];

  // Drive the machine from the cursor. A paste, a correction and a long
  // draft all land on the current line without a queue of obsolete strikes.
  let page: Sheet | undefined;
  function show(next: Sheet, now: number) {
    const prev = page;
    if (
      prev &&
      prev.subject === next.subject &&
      prev.body === next.body &&
      prev.date === next.date &&
      prev.field === next.field &&
      prev.offset === next.offset
    )
      return;
    page = next;
    const returning = prev && next.row !== prev.row;
    if (!st.dragging) {
      st.vYaw = 0;
      st.user = 0;
    }
    tween("feed", feedAt(next.row), !prev ? 0.42 : returning ? 0.12 : 0.05, now);
    tween("carr", carrAt(next.col), returning ? 0.14 : 0.055, now);
    if (!prev || prev[next.field] === next.text) return;
    const delta = next.text.length - prev[next.field].length;
    if (Math.abs(delta) > 3) {
      onSound?.("page");
      return;
    }
    const ch = next.text[next.offset - 1];
    if (delta < 0) {
      onSound?.("erase");
    } else if (ch === "\n" || (returning && prev.field === next.field && prev.text.length > 0)) {
      onSound?.("carriage");
    } else if (ch === " ") {
      if (!reduced) st.spaceUntil = now + 0.09;
      onSound?.("space");
    } else if (ch) {
      if (!reduced) {
        st.keyDown = keyOf.get(foldChar(ch)) ?? -1;
        st.keyUntil = now + 0.09;
        st.strikeUntil = now + 0.06;
      }
      onSound?.("type");
    }
    if (delta > 0 && next.col === COLS - 3) onSound?.("ding");
    st.spool += 0.35;
  }

  // The same orthographic projection as the mesh, at device resolution.
  // The top edge clips the roll and the bottom edge stops at the paper bail.
  function print(ctx: CanvasRenderingContext2D, cam: Cam, w: number, h: number) {
    ctx.clearRect(0, 0, w, h);
    if (!page) return;
    const x = st.carr - PAPER_W / 2;
    const [ox, oy] = cam.proj([x, PB[1], PB[2]]);
    const [rx, ry] = cam.proj([x + PAPER_W, PB[1], PB[2]]);
    const [tx, ty] = cam.proj([x, PT[1], PT[2]]);
    if (rx <= ox || (rx - ox) * (oy - ty) <= (ry - oy) * (ox - tx)) return;
    ctx.save();
    ctx.transform((rx - ox) / SW, (ry - oy) / SW, (ox - tx) / VIS, (oy - ty) / VIS, ox, oy);
    ctx.beginPath();
    ctx.rect(0, -VIS, SW, VIS - 4.5);
    ctx.clip();
    ctx.font = "600 " + PITCH / 0.6 + 'px "Courier New", monospace';
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    for (let i = Math.max(0, page.row - Math.ceil(VIS / LINE)); i <= page.row; i++) {
      const y = TOPM + LINE * i - st.feed;
      if (y < -VIS - 3 || y > -2) continue;
      ctx.fillStyle = i === 0 ? "#a4382e" : "#211d26";
      ctx.fillText(page.lines[i], MARG, y, SW - 2 * MARG);
      if (i === page.row && i > 0) {
        ctx.fillStyle = "#bc4637";
        ctx.fillRect(MARG + page.col * PITCH, y + 3, PITCH * 0.85, 0.6);
      }
    }
    ctx.restore();
  }

  function build(now: number) {
    if (st.carr !== carriageAt) {
      carriage = carriageFaces(st.carr);
      carriageAt = st.carr;
    }
    F.length = 0;
    for (const f of still) F.push(f);
    const down = now < st.keyUntil ? st.keyDown : -1;
    for (let i = 0; i < keys.length; i++) for (const f of keys[i][i === down ? 1 : 0]) F.push(f);
    for (const f of space[now < st.spaceUntil ? 1 : 0]) F.push(f);
    for (const f of carriage) F.push(f);
    if (now < st.strikeUntil) for (const f of flash) F.push(f);
    return F;
  }

  function shade(
    f: Face,
    u: number,
    v: number,
    wx: number,
    wy: number,
    wz: number,
    x: number,
    y: number,
  ): number {
    const S = st.S;
    switch (f.mat) {
      case "floor":
        return turntableInk(
          wx,
          wz,
          FLOOR_R,
          x,
          y,
          (st.cam as Cam).scale,
          inShadow(S, wx, wy, wz, 0.02),
          false,
        );
      case "body":
        return lit(BODY, f, L, S, wx, wy, wz, x, y);
      case "dark":
        return lit(DARK, f, L, S, wx, wy, wz, x, y, 0.2, 0.8);
      case "chrome":
        return lit(CHROME, f, L, S, wx, wy, wz, x, y, 0.22, 0.85);
      case "hood": {
        if (f.side === "z+") {
          // EMOS, in the site's capitals, lit amber on the front of the hood
          const T = 0.036;
          const lu = u * f.fw - (f.fw - 15 * T) / 2;
          const lv = v * f.fh - (f.fh - 5 * T) / 2;
          const gx = Math.floor(lu / T);
          const gy = Math.floor(lv / T);
          if (
            gx >= 0 &&
            gx < 15 &&
            gy >= 0 &&
            gy < 5 &&
            gx % 4 !== 3 &&
            glyphOf("EMOS"[(gx / 4) | 0])?.[gy * 3 + (gx % 4)] === "1"
          )
            return P.light;
        }
        return lit(BODY, f, L, S, wx, wy, wz, x, y);
      }
      case "knob":
        return lit(f.k % 2 ? DARK : BODY, f, L, S, wx, wy, wz, x, y, 0.2, 0.8);
      case "knobcap":
        return Math.hypot(u - 0.5, v - 0.5) < 0.16
          ? lit(CHROME, f, L, S, wx, wy, wz, x, y)
          : lit(DARK, f, L, S, wx, wy, wz, x, y, 0.25, 0.8);
      case "spool": {
        const d = Math.hypot(u - 0.5, v - 0.5);
        if (d > 0.44) return lit(CHROME, f, L, S, wx, wy, wz, x, y);
        if (d > 0.2)
          return Math.floor(d * 40) % 3 === 0 ? RIBBON[1] : lit(DARK, f, L, S, wx, wy, wz, x, y, 0.3, 0.7);
        const a = Math.atan2(v - 0.5, u - 0.5) + st.spool;
        return ((a % 2.094) + 2.094) % 2.094 < 0.5 ? lit(CHROME, f, L, S, wx, wy, wz, x, y) : DARK[0];
      }
      case "cap": {
        if (f.side !== "cap") return lit(CHROME, f, L, S, wx, wy, wz, x, y, 0.15, 0.7);
        if (Math.hypot(u - 0.5, v - 0.5) > 0.34) return lit(CHROME, f, L, S, wx, wy, wz, x, y, 0.3, 0.7);
        return f.on ? P.light : lit(DARK, f, L, S, wx, wy, wz, x, y, 0.35, 0.6);
      }
      case "paper":
        return st.feed >= (1 - v) * VIS ? PAPER : 0;
    }
    return P.flare;
  }

  /** paints a frame; answers how many seconds until the picture next changes */
  function frame(R: Raster, t: number, dt: number, ink: CanvasRenderingContext2D) {
    for (const k of ["carr", "feed"] as const) {
      const a = anim[k];
      if (!a) continue;
      const p = clamp((t - a.t0) / a.dur, 0, 1);
      st[k] = a.from + (a.to - a.from) * ease(p);
      if (p >= 1) anim[k] = null;
    }
    const W = R.w;
    const H = R.h;
    // a phone's band: wide and low, over the letter as it's written
    const band = H < W * 0.72;
    if (!st.dragging && st.vYaw) {
      st.user += st.vYaw * dt;
      st.vYaw *= Math.exp(-dt * 3);
      if (Math.abs(st.vYaw) < 0.03) st.vYaw = 0;
    }
    // On a phone the letter and platen fill the strip above the form.
    // On wider layouts leave the keyboard visible beneath the writing line.
    const scale = band ? Math.min(W / 3, 80) : Math.max(62, Math.min(W / 3.62, H / 3.36));
    const follow = clamp(1 - (W / scale - PAPER_W - 0.3) / 2, 0.48, 1);
    const cam = makeCam(st.user, band ? FACE_ON : 0.43, scale, W / 2, H * (band ? 0.61 : 0.455), [
      st.carr * follow,
      TYPE_AT[1],
      TYPE_AT[2],
    ]);
    st.cam = cam;
    const faces = build(t);
    // the shadow follows the carriage; nothing else that moves casts one worth redrawing
    if (!st.S) st.S = makeShadow(200, L, 3.1, [0, 0.9, 0]);
    if (Number.isNaN(shadowAt) || Math.abs(st.carr - shadowAt) > TEX / 2) {
      renderShadow(st.S, faces);
      shadowAt = st.carr;
    }
    halo(R, W / 2, H * 0.45, band ? W * 0.4 : H * 0.66);
    clearDepth(R);
    draw(R, faces, cam, shade);
    print(ink, cam, W, H);
    if (anim.carr || anim.feed || st.dragging || st.vYaw) return 0;
    let next = Infinity;
    for (const u of [st.keyUntil, st.spaceUntil, st.strikeUntil]) if (u > t && u < next) next = u;
    return next - t;
  }

  return {
    frame,
    show,
    grab() {
      st.dragging = true;
      st.vYaw = 0;
    },
    turn(dx: number, ms: number) {
      const k = 0.008;
      st.user += dx * k;
      st.vYaw = (dx * k) / (Math.max(1, ms) / 1000);
    },
    /** let go; returns the spin it keeps (rad/s) */
    release(still: boolean) {
      if (still) st.vYaw = 0;
      st.dragging = false;
      return st.vYaw;
    },
  };
}

export type Typewriter = ReturnType<typeof makeTypewriter>;
