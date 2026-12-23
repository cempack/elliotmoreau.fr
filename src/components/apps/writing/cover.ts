import { lettering } from "./cloth";

/**
 * A book's cover for the room, on a canvas of 500 by 700. Book.tsx draws the
 * same one on the page: when one changes, so does the other.
 */
const FONT = "EmPixel";
const GILT = "#efd09a";

const image = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const im = new Image();
    im.onload = () => done(im);
    im.onerror = () => done(null);
    im.src = src;
  });

async function board(cloth: string) {
  await document.fonts.load(`20px ${FONT}`).catch(() => []);
  const c = document.createElement("canvas");
  c.width = 500;
  c.height = 700;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.fillStyle = cloth;
  g.fillRect(0, 0, 500, 700);
  // the weave
  g.fillStyle = "rgb(255 255 255 / 0.05)";
  for (let x = 0; x < 500; x += 4) g.fillRect(x, 0, 2, 700);
  g.fillStyle = "rgb(0 0 0 / 0.05)";
  for (let y = 0; y < 700; y += 4) g.fillRect(0, y, 500, 2);
  return { c, g };
}

export async function cover(o: { title: string; topic: string; cloth: string; art: string; /** what the paper band round the newest one says */ band?: string }) {
  const [{ c, g }, im] = await Promise.all([board(o.cloth), image(o.art)]);
  if (im) {
    const s = Math.max(404 / im.width, 240 / im.height);
    const [w, h] = [404 / s, 240 / s];
    g.drawImage(im, (im.width - w) / 2, (im.height - h) / 2, w, h, 48, 412, 404, 240);
  }
  g.strokeStyle = GILT;
  g.lineWidth = 5;
  g.strokeRect(28, 28, 444, 644);
  g.fillStyle = GILT;
  g.font = `28px ${FONT}`;
  g.fillText(o.topic, 52, 80);
  g.fillStyle = "#fff8ea";
  const { size, lines } = lettering(o.title);
  g.font = `${size}px ${FONT}`;
  lines.forEach((l, i) => g.fillText(l, 52, 100 + (i + 0.8) * size * 1.03));
  if (o.band) {
    g.fillStyle = "rgb(30 8 8 / 0.35)";
    g.fillRect(0, 634, 500, 7);
    g.fillStyle = "#d23a22";
    g.fillRect(0, 556, 500, 78);
    g.fillStyle = "rgb(255 255 255 / 0.28)";
    g.fillRect(0, 556, 500, 3);
    g.fillStyle = "#fff6e6";
    g.font = `50px ${FONT}`;
    g.textAlign = "center";
    g.fillText(o.band, 250, 612);
  }
  return c;
}

/** what stands where a post is still to come: a book in brown paper, tied with string */
export async function parcel(label: string) {
  const { c, g } = await board("#9c7446");
  // folds in the paper
  for (const [x0, y0, x1, y1] of [[0, 120, 500, 86], [0, 610, 500, 640], [90, 0, 70, 700], [420, 0, 440, 700]]) {
    for (const [ink, d] of [["rgb(60 30 8 / 0.28)", 0], ["rgb(255 232 190 / 0.28)", 4]] as const) {
      g.strokeStyle = ink;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x0 + d, y0 + d);
      g.lineTo(x1 + d, y1 + d);
      g.stroke();
    }
  }
  const string = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = "rgb(50 24 8 / 0.4)";
    g.fillRect(x + 4, y + 5, w, h);
    g.fillStyle = "#c23a24";
    g.fillRect(x, y, w, h);
    g.fillStyle = "#e8745c";
    for (let i = 0; i < Math.max(w, h); i += 14) g.fillRect(w > h ? x + i : x, w > h ? y : y + i, w > h ? 6 : 3, w > h ? 3 : 6);
  };
  string(244, 0, 10, 700);
  string(0, 236, 500, 10);
  // the bow
  g.strokeStyle = "#c23a24";
  g.lineWidth = 10;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(249, 241);
    g.bezierCurveTo(249 + s * 40, 150, 249 + s * 150, 170, 249 + s * 96, 226);
    g.bezierCurveTo(249 + s * 70, 250, 249 + s * 30, 250, 249, 241);
    g.stroke();
  }
  // its label
  g.fillStyle = "rgb(50 24 8 / 0.35)";
  g.fillRect(86, 376, 336, 186);
  g.fillStyle = "#f8edd3";
  g.fillRect(80, 368, 336, 186);
  g.strokeStyle = "#c23a24";
  g.lineWidth = 5;
  g.strokeRect(94, 382, 308, 158);
  g.fillStyle = "#2e2130";
  g.textAlign = "center";
  const words = label.split(" ");
  const lines = label.length > 9 && words.length > 1 ? words : [label];
  const size = lines.length > 1 ? 58 : 62;
  g.font = `${size}px ${FONT}`;
  lines.forEach((l, i) => g.fillText(l, 248, 482 + (i - (lines.length - 1) / 2) * size * 1.02));
  return c;
}
