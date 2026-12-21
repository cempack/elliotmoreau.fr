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
  type V3,
} from "@/lib/pixel3d";
import { isLand } from "../atlas/land";

// One unit is a keycap. The low-resolution camera and limited inks are
// shared by the startup computer, the windowsill and the app switcher.
const inks = {
  shell: "433739 77615b a8846e cba783 e3c9a4 f8e1bc fff2d7",
  paper: "574760 946f77 d49579 ecc195 f9dda9 fff8d8",
  black: "100f25 1a1933 282741 393451 545271",
  blue: "19202c 243953 30567a 3e77a2 679db8 9fc9d3",
  red: "45262a 7a342e ac4332 d15437 e9814b f8b36a",
  green: "152a32 24514d 397066 62906f 9db373 c4cd92",
  gold: "6f3a43 a95534 e08836 fdb347 ffd974 fff5a9",
};
const colour = (s: string) => (0xff000000 | parseInt(s.slice(4) + s.slice(2, 4) + s.slice(0, 2), 16)) >>> 0;
const ramps = Object.fromEntries(Object.entries(inks).map(([k, v]) => [k, v.split(" ").map(colour)]));
const dark = colour("19191e"),
  mint = colour("ffdc92"),
  teal = colour("395f52");
const mark=["11111000","11001100","11111100","11000000","11111100"]
const L = norm([-0.42, 0.82, 0.58]);
export const poses = { house: -0.34, console: 0.18, windows: -0.32, crt: 0.39, books: -0.31, globe: 0.05, tape: -0.32, letter: -0.42 };
export type Model = keyof typeof poses;
export function miniature(id: Model, size: number) {
  const faces: Face[] = [];
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, m: string) =>
    box(faces, [x - w / 2, y, z - d / 2], [x + w / 2, y + h, z + d / 2], m);
  const disc = (x: number, y: number, z: number, r: number, h: number, m: string) =>
    prism(faces, "y", [x, y + h / 2, z], r, h / 2, 32, m, m);
  let scale = 1;
  if (id === "house") {
    block(0, 0, 0, 20, 2, 15, "black");
    block(0, 1, 0, 19, 13, 14, "shell");
    block(4, 1, 7, 5, 9, 1, "green");
    block(-4, 5, 7, 6, 5, 1, "black");
    block(-4, 5.5, 7.6, 4.5, 4, .25, "gold");
    block(-4, 5.5, 7.8, .8, 4, .25, "black");
    for (let i=0; i<10; i++) block(0, 13+i, 0, 23-i*2.15, 1.1, 17, "red");
    block(6,16,-4,3.8,7,3.8,"shell");
    block(6,22,-4,5,1.3,5,"black");
  } else if (id === "console") {
    block(0,2,0,24,20,5,"green");
    block(0,3,2,22,18,2,"black");
    for (let i=0; i<5; i++) block(-7+Math.min(i,4-i)*2, 8+i*1.6, 3, 2.4, 2, .5, "paper");
    block(4,8,3,7,2,.5,"gold");
    block(0,18,3,22,3,.5,"green");
  } else if (id === "windows") {
    for(let i=0;i<3;i++) {
      const x=4-i*4, z=i*3;
      block(x,8-i*3,z,18,14,2,["red","gold","blue"][i]);
      block(x,9-i*3,z+1,16,10,.5,"paper");
      block(x-3,15-i*3,z+1.5,7,1,.4,"shell");
    }
  } else if (id === "crt") {
    // Two-part ivory case. Unit coordinates are shared by the dock and boot camera.
    block(0,0,-1,17,1.5,15,"black")
    block(0,1.2,-1,19,3.8,16,"shell")
    block(0,5,-2,18.5,16.8,14,"shell")
    block(0,5,5,20,17,5,"shell")
    block(0,22,-.8,18.7,.58,15.3,"paper")
    block(0,6,7.5,18,15.1,.4,"paper")
    block(0,6.6,7.8,16.9,14,.45,"black")
    block(0,7.45,8.2,15,12.3,.52,"glass")
    for(let i=0;i<10;i++){
      block(0,15.8,-7.95+i,18.6,4.7,.41,"black")
      block(0,22.58,-7.95+i*.66,15,.07,.29,"black")
    }
    block(4,3.24,7.18,7.95,.68,.44,"black")
    block(7.24,2.14,7.2,1.36,.47,.42,"paper")
    block(-7.35,2.2,7.24,1.56,1.68,.54,"red")
    for(let i=0;i<6;i++)block(-5.3+i*.62,2.3,7.15,.28,1.6,.39,"black")
    block(0,.1,12,20,1.2,6.6,"shell")
    for(let i=0;i<12;i++)
      for(let j=0;j<3;j++){
        if(j===2&&i>2&&i<9)continue
        block(i*1.54-8.47,1.3,10+j*1.86,1.31,.66,1.53,i===0&&j===0?"red":i===11?"black":"paper")
      }
    block(0,1.3,13.72,8.97,.66,1.53,"paper")
    block(12.55,.18,12.3,3.1,1.24,4.82,"shell")
    block(12.55,1.43,11.44,2.78,.26,2.26,"paper")
    block(12.55,.36,7.35,.35,.36,5.3,"black")
    block(11.02,.36,4.7,3.37,.36,.35,"black")
    scale=.91
  } else if (id === "books") {
    for (const [i, m] of ["blue", "red", "gold"].entries()) {
      const x = [0, -1, 1.5][i],
        y = i * 4;
      block(x, y, 0, 22, 0.6, 15, m);
      block(x, y + 0.6, 0, 21, 2.8, 14, "paper");
      block(x, y + 3.4, 0, 22, 0.6, 15, m);
      block(x - 10.4, y, 0, 1.7, 4, 15, m);
      block(x + 4, y + 1, 7.2, 2.4, 2, 1.3, i === 1 ? "blue" : "red");
    }
    disc(-1, 12, -1, 5, 9, "green");
    disc(-1, 20.9, -1, 5.1, 0.55, "paper");
    disc(-1, 21.5, -1, 4, 0.1, "black");
    block(5, 14, -1, 4, 1.4, 2, "green");
    block(5, 19, -1, 4, 1.4, 2, "green");
    block(7, 14, -1, 1.4, 6, 2, "green");
    block(-1, 15, 4, 3.8, 1, 0.2, "paper");
    block(-1, 16, 4, 1, 2.6, 0.2, "paper");
  } else if (id === "globe") {
    disc(0, 0, 0, 7.7, 1.4, "black");
    disc(0, 1.4, 0, 7.3, 1, "gold");
    disc(0, 2, 0, 4, 1, "shell");
    disc(0, 3, 0, 1.3, 4, "gold");
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * Math.PI + 0.38;
      block(11.9 * Math.sin(a), 16 + 11.9 * Math.cos(a), 0, 1.25, 1.3, 1.4, "gold");
    }
    scale = 0.94;
  } else if (id === "tape") {
    // Portable player with a transparent tape door, strap and chunky transport keys.
    block(0, 0, 0, 23, 17, 9, "black");
    block(0, 1, 1, 23.5, 15, 8.6, "gold");
    block(0, 2, 5.5, 21, 13, 1, "red");
    block(0, 3.4, 6.1, 18.6, 10.2, 0.6, "paper");
    block(0, 5.5, 6.5, 17, 5.6, 0.4, "black");
    for (const x of [-5, 5]) block(x, 6.4, 6.8, 3.8, 3.8, 0.3, "reel");
    block(0, 11.7, 6.6, 17, 1, 0.4, "red");
    for (let i = 0; i < 4; i++) block(-8 + i * 4, 17, 1, 3.35, 1.6, 5, i === 0 ? "red" : "shell");
    disc(8, 17, 0, 1.7, 2, "black");
    for (let i = 0; i < 6; i++) block(11.8, 4 + 1.5 * i, 0, 0.3, 0.6, 4, "black");
  } else {
    // Letters in a lacquered inbox. Air-mail stripes are painted on the front envelope.
    block(0, 0, 0, 23, 2, 13, "black");
    block(0, 1, 0, 24, 5.4, 13.2, "red");
    block(0, 6.4, 0, 23, 0.3, 12, "black");
    block(-1, 6, -3, 19, 14, 2, "blue");
    block(1, 6, 0, 19, 12, 2, "gold");
    block(0, 6, 3.5, 21, 10, 1.5, "envelope");
    block(0, 2.3, 6.7, 10, 3, 0.4, "gold");
    block(0, 3, 7, 8, 1.5, 0.3, "paper");
    block(0, 7.5, 4.4, 3, 3, 0.3, "red");
  }
  const shadow = makeShadow(96, L, 22, [0, 12, 0]);
  renderShadow(shadow, faces);
  const raster = makeRaster(size, size),
    image = new Uint8ClampedArray(raster.c.buffer);
  return (yaw: number, pitch = 0.22, progress = 0, zoom = 1, center: V3 = [0, 12, 0]) => {
    const unit = (size * scale * zoom) / 32;
    const cam = makeCam(yaw, pitch, unit, size / 2, size / 2, center);
    raster.c.fill(0);
    clearDepth(raster);
    draw(raster, faces, cam, (f, u, v, x, y, z, i, j) => {
      let m = f.mat;
      if (f.side === "z+") {
        if (m === "glass") {
          if (progress < 0) return dark;
          const px = Math.floor(u * 15), py = Math.floor(v * 12)
          if (mark[py-3]?.[px-3]==="1" || (py===8 && px>=10 && px<13)) return mint
          return px + py < 4 ? teal : dark;
        }
        if (m === "envelope") {
          if (v < 0.14 || u < 0.05 || u > 0.95) m = ["blue", "paper", "red", "paper"][Math.floor(u * 20 + v * 11) % 4];
          else if (Math.abs(v - 0.73 + Math.abs(u - 0.5) * 1.32) < 0.06) m = "shell";
        }
        if (m === "reel") {
          const r = Math.hypot(u - 0.5, v - 0.5);
          return r > 0.46 || r < 0.18 ? dark : colour("fce1ac");
        }
      }
      return lit(ramps[m] ?? ramps.paper, f, L, shadow, x, y, z, i, j, 0.29, 0.82, 0.36);
    });
    if (id === "globe") {
      const [cx, cy] = cam.proj([0, 16, 0]),
        r = 10.4 * unit;
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++) {
          const x = (i - cx) / r,
            y = (cy - j) / r,
            z2 = 1 - x * x - y * y;
          if (z2 < 0) continue;
          const z = Math.sqrt(z2);
          const lat = Math.asin(y) * 57.296,
            lon = Math.atan2(x, z) * 57.296 + 20 - yaw * 57.296 + progress * 65;
          const land = isLand(lat, lon);
          const intensity = Math.max(0, Math.min(1, -x * 0.48 + y * 0.66 + z * 0.46));
          const ramp = land ? ramps.green : ramps.blue;
          raster.c[j * size + i] = z < 0.15 ? dark : ramp[Math.round(intensity * (ramp.length - 1))];
        }
    }
    // A one-cell ink contour holds the silhouette against any sky.
    const copy = raster.c.slice();
    for (let i = size; i < copy.length - size; i++)
      if (!copy[i] && (copy[i + 1] || copy[i - 1] || copy[i - size] || copy[i + size])) raster.c[i] = dark;
    return image;
  };
}
