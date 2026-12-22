import * as THREE from "three";
import { BRICK, dice, Geo, LEAF, PLAIN, STONE } from "./geo";

/**
 * Toulouse, in metres, from the middle of the Garonne looking south: x runs
 * west (the dome of La Grave), z runs north, towards the viewer. The Pont
 * Neuf crosses at BRIDGE_Z; the Daurade's quay is on the left, the
 * Hôtel-Dieu and La Grave on the right.
 */
export const BRIDGE_Z = -150;
export const QUAY = 9;
/** half the river's width at the quays */
export const EAST = -98;
export const WEST = 104;
export const DECK = 15;
const HUMP = 3.4;
export const deckAt = (x: number) => DECK + HUMP * Math.max(0, 1 - ((x - 3) / 104) ** 2);

const FRONTS = ["#d98a6c", "#e2a07c", "#cf7a62", "#e6b48c", "#d4806a", "#c96f5a"];
const CREAM = "#f2e2c6";
const ROOFS = ["#c8654a", "#b95a45", "#d2724f"];
const SHUTTERS = ["#7fa8a0", "#8fb0c4", "#c9b48c", "#6f8f86", "#b7c4b4"];
const PANE = "#33405e";

/** a street front: a wall facing `dir` along z (−1/1 on x) or towards the viewer (0) */
function house(g: Geo, r: () => number, x: number, z: number, w: number, d: number, floors: number, dir: -1 | 0 | 1) {
  const H = 5.4 + floors * 4.1;
  const wall = FRONTS[Math.floor(r() * FRONTS.length)];
  g.box(x, QUAY, z, w, H, d, wall, BRICK);
  g.box(x, QUAY + H, z, w + 1, 0.9, d + 1, CREAM);
  g.roof(x, QUAY + H + 0.9, z, w + 1.6, 3.4, d + 1.6, ROOFS[Math.floor(r() * 3)], 0.16);
  g.box(x + w * 0.24, QUAY + H + 2, z - d * 0.2, 1.3, 4, 1.3, wall, BRICK);
  const shutter = SHUTTERS[Math.floor(r() * SHUTTERS.length)];
  const run = dir ? d : w;
  const bays = Math.max(2, Math.floor(run / 4.6));
  const face = dir ? x + (dir * w) / 2 : z + d / 2;
  const put = (along: number, y: number, out: number, W: number, h: number, t: number, c: string, glow = 0) =>
    dir ? g.box(face + dir * out, y, z + along, t, h, W, c, PLAIN, glow) : g.box(x + along, y, face + out, W, h, t, c, PLAIN, glow);
  for (let b = 0; b < bays; b++) {
    const u = ((b + 0.5) / bays - 0.5) * run;
    // the arcade
    put(u, QUAY, 0.1, 2.9, 4, 0.4, r() < 0.4 ? "#7a4038" : "#3a2f45", r() < 0.4 ? 0.3 + r() * 0.3 : 0);
    put(u, QUAY + 4, 0.2, 3.3, 0.5, 0.5, CREAM);
    for (let f = 0; f < floors; f++) {
      const y = QUAY + 6.1 + f * 4.1;
      const lit = r() < 0.5 ? 0.25 + r() * 0.6 : 0;
      put(u, y, 0.08, 1.6, 2.7, 0.3, PANE, lit);
      put(u - 1.35, y, 0.2, 0.9, 2.7, 0.3, shutter);
      put(u + 1.35, y, 0.2, 0.9, 2.7, 0.3, shutter);
      put(u, y - 0.4, 0.4, 3.4, 0.35, 0.7, CREAM);
    }
  }
}

function plane(g: Geo, r: () => number, x: number, z: number, y = QUAY, k = 1) {
  g.cyl(x, y, z, 0.55 * k, 0.4 * k, 5 * k, 5, "#8d7a68");
  const greens = ["#5f8f46", "#76a552", "#4c7a42"];
  for (let i = 0; i < 6; i++) {
    const a = (i / 5) * Math.PI * 2 + r();
    const out = i === 5 ? 0 : 2.3 * k;
    const s = (2.4 + r() * 1.1) * k;
    const m = new THREE.Matrix4().makeRotationY(r() * 3).setPosition(x + Math.cos(a) * out, y + (6.6 + r() * 1.6 + (i === 5 ? 2 : 0)) * k, z + Math.sin(a) * out);
    g.add(new THREE.IcosahedronGeometry(s, 0), greens[i % 3], LEAF, 0, m);
  }
}

export function lamp(g: Geo, x: number, z: number, y = QUAY) {
  g.cyl(x, y, z, 0.16, 0.12, 5.2, 5, "#34303f");
  g.box(x, y + 5.2, z, 0.95, 1.2, 0.95, "#fff1c8", PLAIN, 0.12);
  g.box(x, y + 6.4, z, 1.2, 0.3, 1.2, "#34303f");
}

function bridge(g: Geo) {
  const x0 = EAST, x1 = WEST, half = 6;
  // seven unequal arches: the third is the widest, as built
  const spans = [17, 23, 27, 32, 26, 21, 15];
  const pier = (x1 - x0 - spans.reduce((a, b) => a + b)) / 8;
  const at = new THREE.Matrix4();
  const wall = new THREE.Shape();
  wall.moveTo(x0, -4);
  wall.lineTo(x1, -4);
  for (let i = 24; i >= 0; i--) {
    const x = x0 + ((x1 - x0) * i) / 24;
    wall.lineTo(x, deckAt(x));
  }
  let x = x0 + pier;
  spans.forEach((w, i) => {
    const c = x + w / 2, rx = w / 2;
    const ry = Math.min(12.4, 6 + w * 0.24);
    const hole = new THREE.Path();
    hole.moveTo(c - rx, -3);
    hole.lineTo(c - rx, 0.4);
    hole.absellipse(c, 0.4, rx, ry, Math.PI, 0, true);
    hole.lineTo(c + rx, -3);
    wall.holes.push(hole);
    // stone voussoirs around each arch, both faces
    const ring = new THREE.Shape();
    ring.absellipse(c, 0.4, rx + 1.25, ry + 1.25, 0, Math.PI, false);
    ring.absellipse(c, 0.4, rx, ry, Math.PI, 0, true);
    for (const z of [half, -half - 0.5]) g.extrude(ring, 0.5, CREAM, STONE, at.makeTranslation(0, 0, BRIDGE_Z + z));
    // the pier: a cutwater, its cap, and the round flood-hole above
    const p = x + w + pier / 2;
    if (i < 6) {
      for (const s of [1, -1]) {
        g.cyl(p, -4, BRIDGE_Z + s * half, pier * 0.62, pier * 0.62, 8.6, 6, "#e0c9a8", STONE);
        g.cyl(p, 4.6, BRIDGE_Z + s * half, pier * 0.66, 0.3, 2.6, 6, CREAM, STONE);
        const eye = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(p, 10.4, BRIDGE_Z + s * (half + 0.06));
        g.add(new THREE.CylinderGeometry(2.1, 2.1, 0.5, 14), CREAM, STONE, 0, eye.clone());
        eye.setPosition(p, 10.4, BRIDGE_Z + s * (half + 0.2));
        g.add(new THREE.CylinderGeometry(1.45, 1.45, 0.5, 14), "#43304a", PLAIN, 0, eye);
      }
      for (const s of [1, -1]) lamp(g, p, BRIDGE_Z + s * (half - 0.8), deckAt(p) + 0.4);
    }
    x += w + pier;
  });
  g.extrude(wall, half * 2, "#cf7a60", BRICK, at.makeTranslation(0, 0, BRIDGE_Z - half));
  // the cornice, the roadway and the parapets follow the hump
  for (let i = 0; i < 26; i++) {
    const a = x0 + ((x1 - x0) * i) / 26, w = (x1 - x0) / 26 + 0.1, y = deckAt(a + w / 2);
    g.box(a + w / 2, y - 0.5, BRIDGE_Z, w, 0.7, half * 2 + 1.4, CREAM, STONE);
    g.box(a + w / 2, y + 0.2, BRIDGE_Z, w, 0.1, half * 2 - 2, "#8f8a96");
    for (const s of [1, -1]) g.box(a + w / 2, y + 0.2, BRIDGE_Z + s * (half + 0.2), w, 1.5, 0.7, "#dba383", BRICK);
  }
}

function laGrave(g: Geo) {
  const x = 133, z = -128;
  // the long front of the Hôtel-Dieu on the water, then the chapel and its dome
  g.box(128, 0, -186, 44, 22, 40, "#d08068", BRICK);
  g.roof(128, 22, -186, 46, 5, 42, ROOFS[0], 0.2);
  g.box(128, 0, -112, 42, 19, 62, "#d6866c", BRICK);
  g.box(128, 19, -112, 43, 1, 63, CREAM);
  g.roof(128, 20, -112, 44, 5, 64, ROOFS[1], 0.2);
  const r = dice(9);
  for (let i = 0; i < 12; i++)
    for (let f = 0; f < 3; f++) {
      const lit = r() < 0.55 ? 0.2 + r() * 0.6 : 0;
      if (f > 1) continue;
      g.box(106.9, 10.6 + f * 4.6, -140 + i * 5.1, 0.4, 2.8, 1.9, PANE, PLAIN, lit);
      g.box(106.7, 10.2 + f * 4.6, -140 + i * 5.1, 0.7, 0.4, 2.7, CREAM);
      if (i < 9) g.box(110.4 + i * 4.3, 10.6 + f * 4.6, -80.8, 1.9, 2.8, 0.4, PANE, PLAIN, lit);
    }
  g.box(x, 23, z, 27, 9, 27, "#d98e70", BRICK);
  g.cyl(x, 32, z, 12.6, 12.6, 9, 16, "#e0a07c", BRICK);
  g.cyl(x, 41, z, 13.4, 13.4, 1.2, 16, CREAM, STONE);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    g.box(x + Math.cos(a) * 12.4, 33.6, z + Math.sin(a) * 12.4, 0.8, 5.4, 2.1, PANE, PLAIN, 0.2, -a);
  }
  const at = new THREE.Matrix4().makeScale(1, 1.18, 1).setPosition(x, 42, z);
  g.add(new THREE.SphereGeometry(12.6, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2), "#5fb59a", PLAIN, 0, at);
  for (let i = 0; i < 16; i += 2) {
    const a = (i / 16) * Math.PI * 2;
    for (let k = 0; k < 6; k++) {
      const t = ((k + 0.5) / 7) * (Math.PI / 2);
      g.box(x + Math.cos(a) * Math.cos(t) * 12.8, 41.4 + Math.sin(t) * 14.9, z + Math.sin(a) * Math.cos(t) * 12.8, 0.7, 2.3, 0.7, "#8fd6bb", PLAIN, 0, -a);
    }
  }
  g.cyl(x, 56, z, 3.6, 3.6, 5, 8, CREAM, STONE);
  g.cyl(x, 61, z, 4, 0.5, 4.6, 8, "#5fb59a");
  g.cyl(x, 65, z, 0.25, 0.1, 6, 4, "#f0c860");
}

function quays(g: Geo) {
  for (const [x, dir] of [[EAST, -1], [WEST, 1]] as const) {
    // the wall drops into the water; a low towpath runs at its foot
    g.span([x, -5, 560], [x + dir * 260, QUAY, -330], "#c4705a", BRICK);
    g.span([x - dir * 0.5, QUAY - 0.7, 560], [x + dir * 1.6, QUAY + 0.2, -330], CREAM, STONE);
    g.span([x + dir * 1.2, QUAY, 560], [x + dir * 260, QUAY + 0.12, -330], "#cdbfae", STONE);
    g.span([x - dir * 5, -5, 560], [x, 1.6, -140], "#d9c3a2", STONE);
    for (let z = 540; z > -140; z -= 26) g.span([x - dir * 0.3, 1.6, z], [x, QUAY - 0.7, z - 1.4], "#a95b4b", BRICK);
  }
  // the ramp down from the Daurade
  for (let i = 0; i < 12; i++) g.span([EAST, -4, -60 - i * 1.5], [EAST + 5, 1.6 + i * 0.6, -61.5 - i * 1.5], CREAM, STONE);
}

export function toulouse() {
  const g = new Geo();
  const r = dice(31);
  quays(g);
  bridge(g);
  laGrave(g);
  // the Daurade: a street front along the left quay
  for (let z = 540; z > -320; ) {
    const d = 15 + r() * 11;
    if (Math.abs(z - d / 2 - BRIDGE_Z) > 16) house(g, r, EAST - 26, z - d / 2, 18, d - 0.6, 3 + Math.floor(r() * 2.4), 1);
    z -= d;
  }
  // the right bank north of the hospital
  for (let z = 540; z > -66; ) {
    const d = 15 + r() * 12;
    house(g, r, WEST + 28, z - d / 2, 18, d - 0.6, 2 + Math.floor(r() * 2.4), -1);
    z -= d;
  }
  // the old town behind them: roofs in every direction
  for (let i = 0; i < 230; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side < 0 ? EAST - 48 - r() * 190 : WEST + 52 + r() * 190;
    const z = -310 + r() * 840, w = 14 + r() * 14, d = 14 + r() * 14, h = 9 + r() * 14;
    if (side > 0 && x < 190 && z > -230 && z < -60) continue;
    g.box(x, QUAY - 2, z, w, h, d, FRONTS[Math.floor(r() * 6)], BRICK);
    g.roof(x, QUAY - 2 + h, z, w + 1.4, 3 + r() * 2, d + 1.4, ROOFS[Math.floor(r() * 3)], 0.2);
  }
  for (let z = 530; z > -130; z -= 15) {
    // the stall and the balcony keep a clear view between z 20 and 125
    if (z > 125 || z < -44) plane(g, r, EAST - 8.5, z, QUAY, 1.15);
    if (z > -66 && (z > 75 || z < -34)) plane(g, r, WEST + 8.5, z, QUAY, 1.1);
  }
  for (let z = 536; z > -140; z -= 30) {
    if (z < 20 || z > 100) lamp(g, EAST - 3, z);
    if (z > -76) lamp(g, WEST + 3, z);
  }
  return g.done();
}

/** the far city and the Pyrenees: flat layers, already lost in the air */
export function horizon() {
  const g = new Geo();
  const r = dice(5);
  g.box(0, -2, -900, 3000, 9, 1140, "#8fa06a");
  for (let x = -420; x < 460; ) {
    const w = 10 + r() * 22, h = 13 + r() * 13;
    g.box(x + w / 2, 0, -330 - r() * 60, w, h, 20, FRONTS[Math.floor(r() * 6)], BRICK, 0);
    g.roof(x + w / 2, h, -330, w + 1, 3 + r() * 3, 22, ROOFS[Math.floor(r() * 3)], 0.2);
    if (r() < 0.6) g.box(x + w / 2, h * 0.55, -319, 2, 2.6, 0.6, PANE, PLAIN, 0.2 + r() * 0.5);
    x += w * 0.9;
  }
  // the bell towers: Saint-Étienne, the Dalbade, the Jacobins
  for (const [x, h, w] of [[-128, 40, 9], [62, 44, 8], [-196, 46, 10]]) {
    g.box(x, 0, -345, w, h, w, "#d08a70", BRICK);
    g.cyl(x, h, -345, w * 0.55, 0.2, h * 0.32, 6, ROOFS[0]);
  }
  return g.done();
}

export function mountains() {
  const g = new Geo();
  const r = dice(77);
  for (let i = 0; i < 26; i++) {
    const x = -900 + i * 74 + r() * 30, h = 50 + r() * 70 * (1 - Math.abs(i - 14) / 20);
    g.cyl(x, -6, -1150 - r() * 120, 90 + r() * 40, 2, h, 5, "#a9b4cf");
    g.cyl(x, -6 + h * 0.66, -1145, (90 + 20) * 0.33, 1, h * 0.35, 5, "#f4f1ec");
  }
  return g.done();
}
