// npx tsx scripts/desk/admin.ts: the admin's own pixel icons, in the Dock's
// inks and light (src/components/apps/home/miniatures.ts), to public/desk/.
import sharp from "sharp";
import {
  box,
  clearDepth,
  draw,
  lit,
  makeCam,
  makeRaster,
  makeShadow,
  norm,
  prism,
  renderShadow,
  type Face,
} from "../../src/lib/pixel3d";

const SIZE = 88;
const inks = {
  shell: "433739 77615b a8846e cba783 e3c9a4 f8e1bc fff2d7",
  paper: "574760 946f77 d49579 ecc195 f9dda9 fff8d8",
  black: "100f25 1a1933 282741 393451 545271",
  blue: "19202c 243953 30567a 3e77a2 679db8 9fc9d3",
  red: "45262a 7a342e ac4332 d15437 e9814b f8b36a",
  green: "152a32 24514d 397066 62906f 9db373 c4cd92",
  gold: "6f3a43 a95534 e08836 fdb347 ffd974 fff5a9",
};
const colour = (s: string) =>
  (0xff000000 | parseInt(s.slice(4) + s.slice(2, 4) + s.slice(0, 2), 16)) >>> 0;
const ramps = Object.fromEntries(Object.entries(inks).map(([k, v]) => [k, v.split(" ").map(colour)]));
const dark = colour("19191e");
const L = norm([-0.42, 0.82, 0.58]);

type Block = (x: number, y: number, z: number, w: number, h: number, d: number, ink: string) => void;
type Disc = (x: number, y: number, z: number, r: number, h: number, ink: string, axis?: "y" | "x") => void;

const models: Record<string, [yaw: number, build: (block: Block, disc: Disc) => void]> = {
  // three bars and the line that climbs over them, on a stand
  stats: [
    -0.36,
    (block) => {
      block(0, 0, 0, 24, 2, 13, "black");
      block(0, 2, 0, 23, 1.4, 12, "shell");
      block(-7.5, 3.4, 0, 5.4, 7, 6, "blue");
      block(-0.4, 3.4, 0, 5.4, 12, 6, "gold");
      block(6.7, 3.4, 0, 5.4, 18, 6, "red");
    },
  ],
  // a typed sheet, and the pencil that corrects it
  texts: [
    0.32,
    (block) => {
      block(0, 0, -1, 22, 1.6, 12, "black");
      block(-1, 1.6, -2, 18, 22, 1.4, "blue");
      block(-1, 2.4, -1, 16, 20.4, 1, "paper");
      for (const [i, w] of [9, 12, 12, 7, 12, 10].entries())
        block(-7.4 + w / 2, 18.6 - i * 2.7, -0.3, w, 1.15, 0.4, i === 0 ? "red" : "black");
      for (let i = 0; i < 9; i++) block(10.4 - i * 0.5, 1.6 + i * 1.7, 3.4, 2.7, 1.9, 2.7, "gold");
      block(5.9, 16.9, 3.4, 2.8, 1.4, 2.8, "shell");
      block(5.4, 18.3, 3.4, 2.9, 2.2, 2.9, "red");
    },
  ],
  // a desk mixer: three sliders and a lamp
  settings: [
    -0.3,
    (block, disc) => {
      block(0, 0, 0, 24, 2, 14, "black");
      block(0, 1.4, 0, 23, 17, 12, "green");
      block(0, 2.6, 6, 20.4, 14.6, 0.6, "paper");
      for (const [i, y] of [9.6, 5, 11.4].entries()) {
        const x = -6.4 + i * 5.2;
        block(x, 4.4, 6.5, 1.3, 11, 0.5, "black");
        block(x, y, 7.2, 4, 2.8, 1.6, ["red", "blue", "gold"][i]);
      }
      disc(8, 13.2, 6.9, 1.6, 1, "red");
      disc(8, 7.4, 6.9, 1.9, 1.4, "black");
      block(8, 7.6, 7.8, 0.7, 1.9, 0.4, "paper");
      block(0, 18.4, 0, 20, 0.8, 9, "green");
    },
  ],
  // a brass padlock
  system: [
    0.34,
    (block) => {
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * Math.PI;
        block(6.2 * Math.cos(a), 16.4 + 6.2 * Math.sin(a), 0, 2.6, 2.6, 2.8, "shell");
      }
      for (const x of [-6.2, 6.2]) block(x, 12, 0, 2.6, 6, 2.8, "shell");
      block(0, 0, 0, 20.4, 1.6, 9, "black");
      block(0, 1.4, 0, 20, 12.6, 8.4, "gold");
      block(0, 2.8, 4.2, 17, 9.8, 0.5, "gold");
      block(0, 7.2, 4.8, 3.8, 3.4, 0.5, "black");
      block(0, 4, 4.8, 1.9, 4, 0.5, "black");
    },
  ],
  // what can be signed in: a computer, a phone, a tablet
  laptop: [
    -0.34,
    (block) => {
      block(0, 0, 3, 25, 1.8, 15, "shell");
      block(0, 1.8, 2.4, 21, 0.5, 8, "black");
      block(0, 1.8, 8.4, 7, 0.4, 2.8, "paper");
      block(0, 1.6, -4.4, 25, 17.6, 1.6, "shell");
      block(0, 3, -3.5, 22.4, 14.8, 0.5, "black");
      block(0, 4, -3.1, 20.4, 12.8, 0.4, "blue");
      block(-3.4, 8, -2.8, 9.6, 6.4, 0.4, "paper");
      block(4.8, 5.6, -2.6, 7.4, 5.4, 0.4, "gold");
    },
  ],
  phone: [
    -0.4,
    (block, disc) => {
      block(0, 0, 0, 13.6, 24, 2.6, "black");
      block(0, 2.6, 1.4, 11.6, 19, 0.6, "blue");
      for (const [i, m] of (["red", "gold", "paper", "green", "paper", "red"] as const).entries())
        block(-2.7 + (i % 2) * 5.4, 15.6 - Math.floor(i / 2) * 5, 1.9, 3.6, 3.4, 0.5, m);
      block(0, 22.4, 1.4, 4, 0.7, 0.5, "shell");
      block(0, 1, 1.4, 4, 0.8, 0.5, "shell");
      disc(4.6, 22.6, 1.4, 0.5, 0.4, "shell");
    },
  ],
  tablet: [
    -0.34,
    (block) => {
      block(0, 1, 0, 24, 18, 2.2, "black");
      block(0, 2.8, 1.2, 21, 14.4, 0.5, "blue");
      block(-5, 9.4, 1.6, 8, 5.8, 0.4, "gold");
      block(5, 9.4, 1.6, 8, 5.8, 0.4, "paper");
      block(0, 4.6, 1.6, 18, 3, 0.4, "red");
      block(0, 0, -2, 16, 1.6, 6, "shell");
    },
  ],
  // home in the countryside: a cottage under its tree, on a hill
  countryside: [
    -0.4,
    (block, disc) => {
      disc(0, 0, 0, 13.4, 2, "green");
      disc(0, 2, -0.6, 11, 1.4, "green");
      block(3, 3, 0, 12, 7, 9, "paper");
      for (let i = 0; i < 6; i++) block(3, 10 + i, 0, 14, 1, 11 - i * 1.9, "red");
      block(6.4, 11.4, -1.6, 2.2, 6.4, 2.2, "shell");
      block(1, 3, 4.6, 2.8, 4.8, 0.5, "blue");
      block(6, 5, 4.6, 2.8, 2.8, 0.5, "gold");
      block(-8, 3, -1, 2, 6.4, 2, "shell");
      for (const [y, w] of [[8, 7.4], [10.2, 9.6], [13.4, 8.4], [16.2, 5.4]]) block(-8, y, -1, w, 3, w, "green");
      for (const x of [-9.6, -6.4, -3.2]) block(x, 2.8, 7, 0.9, 3, 0.9, "paper");
      block(-6.4, 4.2, 7, 8, 0.9, 0.6, "paper");
    },
  ],
  // a door key: what a passkey is
  key: [
    0.3,
    (block, disc) => {
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        block(-6 + 5.2 * Math.cos(a), 11 + 5.2 * Math.sin(a), 0, 2.7, 2.7, 2.6, "gold");
      }
      block(5.4, 11, 0, 14, 2.7, 2.6, "gold");
      block(10.8, 6.6, 0, 2.4, 4.8, 2.4, "gold");
      block(6.8, 7.6, 0, 2.4, 3.8, 2.4, "gold");
      disc(-0.4, 12.3, 0, 2, 3.2, "shell", "x");
    },
  ],
};

async function print(name: string) {
  const [yaw, build] = models[name];
  const faces: Face[] = [];
  build(
    (x, y, z, w, h, d, m) =>
      void box(faces, [x - w / 2, y, z - d / 2], [x + w / 2, y + h, z + d / 2], m),
    (x, y, z, r, h, m, axis = "y") => void prism(faces, axis, [x, y, z], r, h / 2, 32, m, m),
  );
  const shadow = makeShadow(96, L, 22, [0, 12, 0]);
  renderShadow(shadow, faces);
  const raster = makeRaster(SIZE, SIZE);
  clearDepth(raster);
  draw(raster, faces, makeCam(yaw, 0.22, SIZE / 32, SIZE / 2, SIZE / 2, [0, 12, 0]), (f, _u, _v, x, y, z, i, j) =>
    lit(ramps[f.mat] ?? ramps.paper, f, L, shadow, x, y, z, i, j, 0.29, 0.82, 0.36),
  );
  // the one-cell ink outline every icon has
  const copy = raster.c.slice();
  for (let i = SIZE; i < copy.length - SIZE; i++)
    if (!copy[i] && (copy[i + 1] || copy[i - 1] || copy[i - SIZE] || copy[i + SIZE])) raster.c[i] = dark;
  await sharp(Buffer.from(raster.c.buffer), { raw: { width: SIZE, height: SIZE, channels: 4 } })
    .png()
    .toFile(`public/desk/admin-${name}.png`);
}
void Promise.all(Object.keys(models).map(print));
