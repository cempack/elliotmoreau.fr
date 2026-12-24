import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture } from "three";
import { crystal } from "@/lib/crystal";
import type { FilmSource } from "@/lib/pageMedia";

/** The projects as slides: their own picture, or crystals when there is none. */
export type Slide = { name: string; src: string | null; /** what it turns into once it has been looked at */ film?: FilmSource | null };

const load = (src: string, w: number) =>
  new Promise<HTMLImageElement | null>((done) => {
    const im = new Image();
    im.onload = () => done(im.naturalWidth ? im : null);
    im.onerror = () => done(null);
    im.src = `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;
  });

/** the crystals of a project without a picture */
function grown(name: string, w: number, h: number, kind?: "ink" | "lie") {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  crystal(c, name, kind);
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
  constructor(slides: Slide[], done: (came: number[]) => void) {
    const rows = Math.max(1, Math.ceil(slides.length / PER_ROW));
    this.canvas = Object.assign(document.createElement("canvas"), { width: PER_ROW * CELL, height: rows * CELL });
    const g = this.canvas.getContext("2d")!;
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
      void picture(s, 384, ww / wh).then((p) => {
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
        this.due ||= window.setTimeout(() => {
          this.due = 0;
          if (this.gone) return;
          t.needsUpdate = true;
          done(came);
          came = [];
        }, 260);
      });
    });
  }
  dispose() {
    this.gone = true;
    window.clearTimeout(this.due);
    this.texture.dispose();
  }
}

/** a picture, or its crystals */
async function picture(s: Slide, w: number, aspect: number): Promise<HTMLImageElement | HTMLCanvasElement> {
  return (s.src && (await load(s.src, w))) || grown(s.name, w, Math.round(w / aspect));
}

/** what the machine throws on the canvas */
export type Cast = {
  texture: Texture;
  /** crystals only: how their needles lie, for them to grow and turn (lib/crystal.ts) */
  lie: Texture | null;
  aspect: number;
  /** its colour, taken together: what it does to a dark room */
  mean: [number, number, number];
};

function sheet(p: HTMLImageElement | HTMLCanvasElement) {
  const t = new Texture(p);
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export async function cast(s: Slide, w: number): Promise<Cast> {
  const own = s.src && (await load(s.src, w));
  // (crystals have no edge as fine as writing: they need fewer points)
  const [cw, ch] = w > 1100 ? [1024, 640] : [768, 480];
  const p = own || grown(s.name, cw, ch, "ink");
  const texture = sheet(p);
  texture.colorSpace = SRGBColorSpace;
  const g = Object.assign(document.createElement("canvas"), { width: 12, height: 12 }).getContext("2d", { willReadFrequently: true })!;
  g.drawImage(p, 0, 0, 12, 12);
  const px = g.getImageData(0, 0, 12, 12).data;
  const mean: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += (px[i + k] / 255) ** 2.2 / (own ? 144 : 288);
  return { texture, lie: own ? null : sheet(grown(s.name, cw, ch, "lie")), aspect: p.width / p.height, mean };
}
