import { STAMP } from "@/components/apps/contact/stamp";
import { LETTERS, lettering } from "./cloth";

/**
 * A book's cover for the room, on a canvas of 500 by 700. Book.tsx draws the
 * same one on the page: when one changes, so does the other.
 */
const image = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const im = new Image();
    im.onload = () => done(im);
    im.onerror = () => done(null);
    im.src = src;
  });

async function board(colour: string) {
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font-anybody") || "sans-serif";
  await document.fonts.load(`760 20px ${font}`).catch(() => []);
  const c = document.createElement("canvas");
  c.width = 500;
  c.height = 700;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.fillStyle = colour;
  g.fillRect(0, 0, 500, 700);
  const letters = (size: number) => {
    g.font = `760 ${size}px ${font}`;
    g.letterSpacing = `${-0.02 * size}px`;
  };
  return { c, g, letters };
}

export async function cover(o: { title: string; cloth: string; art: string; /** what the sticker on the newest one says */ band?: string }) {
  const [{ c, g, letters }, im] = await Promise.all([board(o.cloth), image(o.art)]);
  if (im) g.drawImage(im, (im.width - 200) / 2, 0, 200, 130, 0, 375, 500, 325);
  g.fillStyle = "#fffdf8";
  const { size, lines } = lettering(o.title);
  letters(size);
  lines.forEach((l, i) => g.fillText(l, LETTERS.x, LETTERS.y + (i + 0.78) * size));
  if (o.band) {
    letters(o.band.length > 4 ? 26 : 40);
    g.fillStyle = "#ffc531";
    g.beginPath();
    g.arc(410, 375, 62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#0a1f4d";
    g.textAlign = "center";
    g.fillText(o.band, 409, o.band.length > 4 ? 384 : 389);
  }
  return c;
}

/** what stands where a post is still to come: a blank cover, and Poupie who waits for it */
export async function blank(label: string) {
  const { c, g, letters } = await board("#fffdf8");
  g.fillStyle = "#0a1f4d";
  const words = label.split(" ");
  const size = words.length > 1 ? 76 : Math.min(108, 640 / label.length);
  letters(size);
  words.forEach((l, i) => g.fillText(l, LETTERS.x, LETTERS.y + (i + 0.78) * size));
  // (only the picture on the stamp, without the paper round it)
  for (const [x, y, w, h, colour] of STAMP.slice(-FACES)) {
    g.fillStyle = colour;
    g.fillRect((x - 4) * 20 + 70, (y - 7) * 20 + 420, w * 20, h * 20);
  }
  return c;
}
/** how many of the stamp's pieces are Poupie herself: all that comes after its yellow ground */
export const FACES = STAMP.length - 1 - STAMP.findIndex((p) => p[4] === "#ffc531");
