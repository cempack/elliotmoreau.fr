import { CanvasTexture, NearestFilter, SRGBColorSpace } from "three";

/**
 * The old computer's screensaver, in the tradition of flying toasters:
 * leave the page alone for a while and Poupies on wings cross the screen.
 */
const W = 84;
const H = 63;
const HEAD = [
  "kkk........kkk",
  "kkkkkwwwwkkkkk",
  "kkkkkwwwwkkkkk",
  "tkkttwwwwttkkt",
  ".ttteewweettt.",
  "..ttwwwwwwtt..",
  "...wwwnnwww...",
  "...wwwnnwww...",
  "....wwwwww....",
  ".....wppw.....",
];
/** the left wing, up and down; the right one is its mirror */
const WINGS = [
  { y: -3, rows: ["ww....", "wwww..", ".wwwww", "..wwww", "...www"] },
  { y: 4, rows: ["...www", "..wwww", ".wwwww", "wwww..", "ww...."] },
];
const INK: Record<string, string> = { k: "#3a2c46", w: "#fff6e4", t: "#e08a48", e: "#120d14", n: "#120d14", p: "#f08d88" };

export class Saver {
  readonly texture: CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private readonly stars = Array.from({ length: 16 }, (_, i) => ({ x: (i * 67) % W, y: (i * 43) % H, on: i % 5 }));
  /** they fly down to the left, near ones faster */
  private readonly flock = [0, 1, 2, 3].map((i) => ({ x: 26 + i * 33, y: -14 - ((i * 47) % 70), speed: [15, 21, 12, 18][i], beat: i % 2 }));
  constructor() {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    this.g = c.getContext("2d")!;
    this.texture = new CanvasTexture(c);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.magFilter = NearestFilter;
  }
  private stamp(rows: string[], x: number, y: number, mirror = false) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = INK[row[mirror ? row.length - 1 - i : i]];
        if (!c) continue;
        this.g.fillStyle = c;
        this.g.fillRect(x + i, y + j, 1, 1);
      }
    });
  }
  step(dt: number, tick: number) {
    const { g } = this;
    g.fillStyle = "#0b0a1c";
    g.fillRect(0, 0, W, H);
    for (const s of this.stars) {
      g.fillStyle = (tick + s.on * 3) % 15 ? "#8f8ab8" : "#ffffff";
      g.fillRect(s.x, s.y, 1, 1);
    }
    for (const p of this.flock) {
      p.x -= p.speed * dt;
      p.y += p.speed * 0.55 * dt;
      if (p.x < -28 || p.y > H + 12) {
        const far = Math.random() * (W + H);
        p.x = far < W ? far + 20 : W + 12;
        p.y = far < W ? -20 : (far - W) * 0.7;
      }
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const wing = WINGS[(tick + p.beat) & 1];
      this.stamp(wing.rows, x - 5, y + wing.y);
      this.stamp(wing.rows, x + 13, y + wing.y, true);
      this.stamp(HEAD, x, y);
    }
    this.texture.needsUpdate = true;
  }
}
