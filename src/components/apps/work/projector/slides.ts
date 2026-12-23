import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture } from "three";
import { inksOf } from "@/components/ui/Poster";
import { fill } from "@/lib/letters";

/** The projects as slides: their own picture, or their name drawn as a poster when there is none. */
export type Slide = { name: string; title: string; src: string | null };

const load = (src: string, w: number) =>
  new Promise<HTMLImageElement | null>((done) => {
    const im = new Image();
    im.onload = () => done(im.naturalWidth ? im : null);
    im.onerror = () => done(null);
    im.src = `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;
  });

/** the widths a canvas can ask the typeface for, by name */
const SET: [number, string][] = [
  [50, "ultra-condensed"],
  [62.5, "extra-condensed"],
  [75, "condensed"],
  [87.5, "semi-condensed"],
  [100, "normal"],
  [112.5, "semi-expanded"],
  [125, "expanded"],
  [150, "extra-expanded"],
];

/** Poster.tsx, on a canvas */
async function poster({ name, title }: Slide, w: number, h: number) {
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font-anybody") || "sans-serif";
  await document.fonts.load(`800 20px ${font}`).catch(() => []);
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const g = c.getContext("2d")!;
  const [ground, ink] = inksOf(name);
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  g.fillStyle = ink;
  const m = Math.min(w, h) * 0.09;
  for (const l of fill(title, w - 2 * m, h - 2 * m)) {
    const [, set] = SET.reduce((a, b) => (Math.abs(b[0] - l.stretch) < Math.abs(a[0] - l.stretch) ? b : a));
    g.font = `${set} 800 ${l.size}px ${font}`;
    const is = g.measureText(l.text);
    g.save();
    g.translate(m, m + l.y);
    // the ink itself runs from edge to edge, not the space the letters keep round them
    const across = is.actualBoundingBoxRight + is.actualBoundingBoxLeft;
    g.scale((w - 2 * m) / across, 1);
    g.fillText(l.text, is.actualBoundingBoxLeft, 0);
    g.restore();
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
  constructor(slides: Slide[], done: () => void) {
    const rows = Math.max(1, Math.ceil(slides.length / PER_ROW));
    this.canvas = Object.assign(document.createElement("canvas"), { width: PER_ROW * CELL, height: rows * CELL });
    const g = this.canvas.getContext("2d")!;
    const t = (this.texture = new CanvasTexture(this.canvas));
    t.colorSpace = SRGBColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 8;
    t.flipY = false;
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
        t.needsUpdate = true;
        done();
      });
    });
  }
  dispose() {
    this.gone = true;
    this.texture.dispose();
  }
}

/** a picture, or the poster in its place */
async function picture(s: Slide, w: number, aspect: number): Promise<HTMLImageElement | HTMLCanvasElement> {
  return (s.src && (await load(s.src, w))) || poster(s, w, Math.round(w / aspect));
}

/** what the machine throws on the canvas */
export type Cast = { texture: Texture; aspect: number; /** its colour, taken together: what it does to a dark room */ mean: [number, number, number] };

export async function cast(s: Slide, w: number): Promise<Cast> {
  const p = await picture(s, w, 1.6);
  const texture = new Texture(p);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  const g = Object.assign(document.createElement("canvas"), { width: 12, height: 12 }).getContext("2d", { willReadFrequently: true })!;
  g.drawImage(p, 0, 0, 12, 12);
  const px = g.getImageData(0, 0, 12, 12).data;
  const mean: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += (px[i + k] / 255) ** 2.2 / 144;
  return { texture, aspect: p.width / p.height, mean };
}
