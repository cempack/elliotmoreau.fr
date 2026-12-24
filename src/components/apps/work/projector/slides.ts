import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture } from "three";
import { crystal, tintOf } from "@/lib/crystal";
import type { FilmSource } from "@/lib/pageMedia";
import type { Crystals } from "./crystals";

/** The projects as slides: their own picture, or crystals when there is none. */
export type Slide = { name: string; src: string | null; /** what it turns into once it has been looked at */ film?: FilmSource | null };

const load = (src: string, w: number) =>
  new Promise<HTMLImageElement | null>((done) => {
    const im = new Image();
    // unpacked away from the page's own work, not at the moment it is needed
    im.onload = () => {
      const there = () => done(im.naturalWidth ? im : null);
      im.decode().then(there, there);
    };
    im.onerror = () => done(null);
    im.src = `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;
  });

const grownBefore = new Map<string, HTMLCanvasElement>();
/** the crystals of a project without a picture, small; drawn once a visit */
function grown(name: string, w: number, h: number) {
  let c = grownBefore.get(name);
  if (!c) {
    grownBefore.set(name, (c = Object.assign(document.createElement("canvas"), { width: w, height: h })));
    crystal(c, name);
  }
  return c;
}

/** a slide in its frame, `CELL` pixels a side */
const CELL = 192;
export const PER_ROW = 8;
const WINDOW = { x: 0.09, y: 0.2, w: 0.82, h: 0.6 } as const;

/** all of them on one sheet, for the light table; it fills in as the pictures come */
export class Sheet {
  readonly canvas: HTMLCanvasElement;
  readonly texture: CanvasTexture;
  private gone = false;
  private due = 0;
  /** `calm`: comes true once nothing in the room is on its way anywhere */
  constructor(slides: Slide[], calm: () => Promise<void>, done: (came: number[]) => void) {
    const rows = Math.max(1, Math.ceil(slides.length / PER_ROW));
    this.canvas = Object.assign(document.createElement("canvas"), { width: PER_ROW * CELL, height: rows * CELL });
    const g = this.canvas.getContext("2d", { willReadFrequently: true })!;
    const t = (this.texture = new CanvasTexture(this.canvas));
    t.colorSpace = SRGBColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 8;
    t.flipY = false;
    let came: number[] = [];
    slides.forEach((s, i) => {
      const [x, y] = [(i % PER_ROW) * CELL, Math.floor(i / PER_ROW) * CELL];
      // cardboard with the light behind it
      g.fillStyle = "#c3b193";
      g.fillRect(x, y, CELL, CELL);
      const [wx, wy, ww, wh] = [x + WINDOW.x * CELL, y + WINDOW.y * CELL, WINDOW.w * CELL, WINDOW.h * CELL];
      g.fillStyle = "#1a1720";
      g.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      void picture(s, 384, ww / wh, calm).then((p) => {
        if (this.gone) return;
        const k = Math.max(ww / p.width, wh / p.height);
        g.save();
        g.beginPath();
        g.rect(wx, wy, ww, wh);
        g.clip();
        g.drawImage(p, wx + (ww - p.width * k) / 2, wy + (wh - p.height * k) / 2, p.width * k, p.height * k);
        g.restore();
        came.push(i);
        // several at a time: each time, the whole sheet goes to the graphics card
        this.due ||= window.setTimeout(async () => {
          await calm();
          this.due = 0;
          if (this.gone) return;
          t.needsUpdate = true;
          done(came);
          came = [];
        }, 320);
      });
    });
  }
  dispose() {
    this.gone = true;
    window.clearTimeout(this.due);
    this.texture.dispose();
  }
}

let turn = Promise.resolve();
/** a picture, or its crystals, which take a moment to draw: one after the other, while nothing moves */
async function picture(s: Slide, w: number, aspect: number, calm: () => Promise<void>): Promise<HTMLImageElement | HTMLCanvasElement> {
  const own = s.src && (await load(s.src, w));
  if (own) return own;
  if (!grownBefore.has(s.name)) await (turn = turn.then(calm).then(() => new Promise((f) => window.setTimeout(f, 40))));
  return grown(s.name, w, Math.round(w / aspect));
}

/** what the machine throws on the canvas */
export type Cast = {
  texture: Texture;
  /** crystals only: how their needles lie, for them to grow and turn (lib/crystal.ts) */
  lie: Texture | null;
  aspect: number;
  /** its colour, taken together: what it does to a dark room */
  mean: [number, number, number];
  free: () => void;
};

/** `own`: its picture, `w` across; or crystals, drawn by `crystals` */
export async function cast(s: Slide, w: number, crystals: Crystals): Promise<Cast> {
  const own = s.src && (await load(s.src, w));
  if (!own) {
    // (crystals have no edge as fine as writing: they need fewer points)
    const [cw, ch] = w > 1100 ? [1024, 640] : [768, 480];
    const { ink, lie } = await crystals.grow(s.name, cw, ch);
    const [r, g, b] = tintOf(s.name);
    const free = () => [ink, lie].forEach((t) => t.dispose());
    return { texture: ink.texture, lie: lie.texture, aspect: cw / ch, mean: [r / 2, g / 2, b / 2], free };
  }
  const texture = new Texture(own);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  texture.colorSpace = SRGBColorSpace;
  const g = Object.assign(document.createElement("canvas"), { width: 12, height: 12 }).getContext("2d", { willReadFrequently: true })!;
  g.drawImage(own, 0, 0, 12, 12);
  const px = g.getImageData(0, 0, 12, 12).data;
  const mean: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += (px[i + k] / 255) ** 2.2 / 144;
  return { texture, lie: null, aspect: own.width / own.height, mean, free: () => texture.dispose() };
}
