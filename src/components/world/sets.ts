import * as THREE from "three";
import { BRICK, dice, Geo, LEAF, PLAIN, STONE } from "./geo";
import { EAST, QUAY, WEST } from "./toulouse";
import type { Actor, Shot, World } from "./world";

/** the smaller places; built three times life size, so their shadows are crisp */

const solid = (world: World, g: Geo) => {
  const m = new THREE.Mesh(g.done(), world.material);
  m.castShadow = m.receiveShadow = true;
  return m;
};
const pictured = (world: World) => world.skin(new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.32 }));
function show(m: THREE.MeshLambertMaterial, canvas: HTMLCanvasElement) {
  m.map?.dispose();
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  m.map = m.emissiveMap = t;
  m.needsUpdate = true;
}
/** the plain attributes the shared shader reads */
function plain(g: THREE.BufferGeometry) {
  const n = g.getAttribute("position").count;
  g.setAttribute("skin", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

/* ── Blog: a bookseller's stall on the Daurade ─────────────────────── */

const STALL = new THREE.Vector3(EAST - 13, QUAY, 40);
export const STALL_SHOT: Shot = {
  eye: [EAST - 4, QUAY + 12, 79],
  look: [EAST - 2.4, QUAY + 10.2, 40],
  fov: 40,
  tall: { eye: [EAST - 3, QUAY + 13, 88], look: [EAST - 3, QUAY + 3, 40], fov: 50 },
};

export type Volume = { slug: string; title: string; topic: string; cloth: string; art?: string };

function cover(v: Volume, art: HTMLImageElement | null) {
  const cv = document.createElement("canvas");
  cv.width = 96;
  cv.height = 132;
  const c = cv.getContext("2d")!;
  c.fillStyle = v.cloth;
  c.fillRect(0, 0, 96, 132);
  if (art) {
    c.imageSmoothingEnabled = false;
    const h = 66, w = (art.naturalWidth / art.naturalHeight) * h;
    c.drawImage(art, 48 - w / 2, 66, w, h);
    c.fillStyle = v.cloth;
    for (let y = 0; y < 14; y++) for (let x = y % 2; x < 96; x += 2 + (y >> 2)) c.fillRect(x, 66 + y, 1, 1);
  }
  c.fillStyle = "#e9b872";
  c.fillRect(6, 7, 84, 1);
  c.fillStyle = "#fff2dc";
  c.textBaseline = "top";
  c.font = "8px EmPixel, monospace";
  c.fillText(v.topic.slice(0, 16), 7, 11);
  c.font = "600 11.5px Inter, sans-serif";
  const words = v.title.split(/\s+/);
  let line = "", y = 23;
  for (const w of [...words, "\0"]) {
    const next = line ? `${line} ${w}` : w;
    if (w === "\0" || c.measureText(next).width > 83) {
      c.fillText(line, 7, y);
      line = w;
      y += 12.5;
      if (y > 72) break;
    } else line = next;
  }
  return cv;
}

export function stall(world: World, volumes: Volume[]) {
  const group = new THREE.Group();
  group.position.copy(STALL);
  const g = new Geo();
  const r = dice(12);
  const X = 10;
  // the green boxes of the bouquinistes, on trestles, under a striped awning
  g.box(X, 0, 0, 27, 4.6, 7, "#2f6650");
  g.box(X, 4.6, 0, 28, 0.6, 8, "#d59a64");
  for (const x of [-12.6, 12.6]) g.box(X + x, 0, -3.4, 0.7, 19.5, 0.7, "#24503f");
  g.box(X, 5.2, -3.6, 25.5, 11.4, 0.6, "#37775c");
  g.box(X, 10.6, -2.6, 25, 0.45, 2.2, "#d59a64");
  for (let i = 0; i < 9; i++) {
    const x = X - 12.8 + (i + 0.5) * (25.6 / 9);
    const m = new THREE.Matrix4().makeRotationX(0.34).setPosition(x, 18.7, 0.2);
    g.add(new THREE.BoxGeometry(25.6 / 9, 0.35, 10), i % 2 ? "#fbf0da" : "#cf5a44", PLAIN, 0, m);
    g.box(x, 16.1, 4.9, 25.6 / 9, 1.1, 0.3, i % 2 ? "#fbf0da" : "#cf5a44");
  }
  // the back stock, spines out
  const spines = ["#b5493d", "#2f5b8c", "#e0b055", "#4f8a6b", "#7a4a86", "#f0dfc0", "#d9775a", "#3a3f6b"];
  for (const [y, h] of [[5.2, 4.3], [11.05, 4.4]] as const)
    for (let x = X - 12.2; x < X + 11.6; ) {
      const w = 0.45 + r() * 0.6;
      if (r() > 0.07) g.box(x + w / 2, y, -2.6, w * 0.94, h * (0.66 + r() * 0.3), 1.8, spines[Math.floor(r() * 8)]);
      x += w;
    }
  // lanterns, a stool, a crate of maps
  for (const x of [-11, 11]) {
    g.box(X + x, 14.6, 3.6, 1.1, 1.5, 1.1, "#fff0c4", PLAIN, 0.1);
    g.box(X + x, 16.1, 3.6, 0.3, 0.9, 0.3, "#34303f");
  }
  g.box(X + 17.5, 0, 2, 4.4, 3.2, 4, "#a8683f");
  for (let i = 0; i < 6; i++) g.cyl(X + 16.2 + (i % 3) * 1.3, 2.6, 1.3 + Math.floor(i / 3) * 1.4, 0.42, 0.42, 3 + r() * 1.6, 7, ["#f6ead0", "#e8d3a4", "#cfe0e4"][i % 3]);
  group.add(solid(world, g));

  // the cat, asleep on the end of the counter
  const cat = new Geo();
  const ball = (x: number, y: number, z: number, s: [number, number, number], c: string) => cat.add(new THREE.IcosahedronGeometry(1, 1), c, PLAIN, 0, new THREE.Matrix4().makeScale(...s).setPosition(x, y, z));
  ball(0, 0.9, 0, [2, 1.05, 1.2], "#e08a4a");
  ball(-1.7, 0.95, 0.5, [0.95, 0.8, 0.85], "#e89a58");
  ball(-0.2, 1.5, 0, [0.5, 0.55, 1.1], "#b9603a");
  ball(0.9, 1.4, 0, [0.4, 0.5, 1], "#b9603a");
  for (const z of [0.05, 0.95]) cat.cyl(-1.75, 1.5, z, 0.32, 0.02, 0.7, 4, "#c9703f");
  for (let i = 0; i < 6; i++) ball(1.9 - i * 0.42, 0.42, 1.15, [0.34, 0.34, 0.34], i % 2 ? "#b9603a" : "#e08a4a");
  const puss = solid(world, cat);
  puss.position.set(X - 11, 5.2, 2.2);
  group.add(puss);

  const list = volumes.slice(0, 5);
  const gap = Math.min(5.6, 24 / Math.max(1, list.length));
  const books = list.map((v, i) => {
    const m = pictured(world);
    show(m, cover(v, null));
    if (v.art) {
      const im = new Image();
      im.onload = () => show(m, cover(v, im));
      im.src = v.art;
    }
    const cloth = world.skin(new THREE.MeshLambertMaterial({ color: new THREE.Color(v.cloth) }));
    const pages = world.skin(new THREE.MeshLambertMaterial({ color: new THREE.Color("#f3e6c8") }));
    const mesh = new THREE.Mesh(plain(new THREE.BoxGeometry(5, 6.9, 1)), [pages, cloth, pages, pages, m, cloth]);
    mesh.castShadow = mesh.receiveShadow = true;
    const x = X + (i - (list.length - 1) / 2) * gap;
    mesh.position.set(x, 8.65, 1.4);
    mesh.rotation.set(-0.12, 0, 0);
    mesh.userData = { kind: "post", name: v.slug };
    group.add(mesh);
    return { slug: v.slug, mesh, x };
  });
  let chosen = list[0]?.slug ?? "";
  const actor: Actor = {
    group,
    targets: books.map((b) => b.mesh),
    tick(t, dt) {
      puss.scale.y = 1 + Math.sin(t * 1.6) * 0.03;
      const k = dt ? 1 - Math.exp(-dt * 10) : 1;
      let moved = false;
      for (const b of books) {
        const on = b.slug === chosen;
        const to = { y: on ? 9.7 : 8.65, z: on ? 4.6 : 1.4, r: on ? Math.sin(t * 0.8) * 0.1 - 0.06 : 0.16 * Math.sign(b.x - X || 0.001) * -1 };
        moved ||= Math.abs(b.mesh.position.z - to.z) > 0.03;
        b.mesh.position.y += (to.y - b.mesh.position.y) * k;
        b.mesh.position.z += (to.z - b.mesh.position.z) * k;
        b.mesh.rotation.y += (to.r - b.mesh.rotation.y) * k;
      }
      if (moved) world.shadows();
    },
  };
  return { actor, choose: (slug: string) => void (chosen = slug) };
}

/* ── Now: a balcony over the river ─────────────────────────────────── */

const BALCONY = new THREE.Vector3(EAST - 2, QUAY + 15, 66);
export const BALCONY_SHOT: Shot = {
  eye: [EAST + 2, QUAY + 29, 98],
  look: [EAST + 9, QUAY + 20.5, 58],
  fov: 44,
  tall: { eye: [EAST + 6, QUAY + 34, 112], look: [EAST + 7, QUAY + 17, 64], fov: 58 },
};

export function balcony(world: World) {
  const group = new THREE.Group();
  group.position.copy(BALCONY);
  const g = new Geo();
  const r = dice(3);
  // the slab, its iron rail, the house it belongs to
  g.box(8, -1.4, 0, 46, 1.4, 26, "#eadbc2", STONE);
  g.box(8, -2.2, 0, 47, 0.8, 27, "#d08468", BRICK);
  g.box(-22, -24, 0, 22, 60, 40, "#dd9272", BRICK);
  for (const [x0, z0, x1, z1] of [[-14, -12.4, 30.6, -12.4], [30.6, -12.4, 30.6, 12.4]]) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    for (const y of [0.6, 6.6]) g.box((x0 + x1) / 2, y, (z0 + z1) / 2, Math.max(0.4, Math.abs(x1 - x0)), 0.4, Math.max(0.4, Math.abs(z1 - z0)), "#2c2a3a");
    for (let u = 0; u <= L; u += 1.5) g.box(x0 + ((x1 - x0) * u) / L, 0, z0 + ((z1 - z0) * u) / L, 0.26, 6.7, 0.26, "#2c2a3a");
  }
  // geraniums along the rail
  for (let x = -10; x < 29; x += 9.4) {
    g.box(x + 3, 6.4, -13.2, 7, 1.5, 1.7, "#b8583f");
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Matrix4().makeRotationY(r() * 3).setPosition(x + r() * 6.4, 8.2 + r() * 0.8, -13.3 + r() * 0.8);
      g.add(new THREE.IcosahedronGeometry(0.72, 0), i % 3 ? "#5d9a50" : ["#ff5f6d", "#ff8f9b", "#ffd0d0"][i % 2], i % 3 ? LEAF : PLAIN, 0, m);
    }
  }
  // the bench the record player stands on
  g.box(11, 0, -1, 32, 0.9, 11.5, "#8c5238");
  for (const [x, z] of [[-3.6, -5.6], [25.6, -5.6], [-3.6, 3.6], [25.6, 3.6]]) g.box(x, 0, z, 1.1, 5.4, 1.1, "#5a3040");
  g.box(11, 5.4, -1, 33, 1, 12.5, "#c98250");
  g.box(11, 6.15, 5.2, 33, 0.28, 0.3, "#e9ae75");
  // the turntable's case, a radio, a cup, a stack of sleeves
  g.box(8.4, 6.4, -1, 14.4, 2.3, 10.4, "#7b4a35");
  g.box(8.4, 8.7, -1, 13.6, 0.25, 9.6, "#4b4753");
  g.cyl(6.6, 8.95, -1, 4.5, 4.5, 0.3, 24, "#b9b1a4");
  g.cyl(14, 8.9, -4.3, 0.95, 0.85, 1.1, 10, "#d9d0bd");
  g.cyl(13.7, 8.9, 2.5, 0.55, 0.55, 0.5, 8, "#efe2c8");
  g.box(15, 8.9, 1, 0.4, 0.5, 2.6, "#efe2c8");
  g.box(21.4, 6.4, -2.4, 7.6, 5.2, 3.6, "#d9743f");
  g.box(21.4, 7.1, -0.55, 6.8, 3.8, 0.2, "#fbe8c4");
  for (const x of [19.7, 23.1]) {
    const m = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 8.8, -0.4);
    g.add(new THREE.CylinderGeometry(1.35, 1.35, 0.3, 14), "#4a3346", PLAIN, 0, m);
  }
  g.box(21.4, 10.1, -0.4, 2.2, 0.55, 0.2, "#ffd27a", PLAIN, 0.1);
  g.cyl(24.4, 11.6, -3, 0.12, 0.08, 6, 4, "#cfc6b8");
  g.cyl(23.6, 6.4, 3, 1.05, 1.2, 1.7, 10, "#f7efe0");
  g.cyl(23.6, 8, 3, 0.95, 0.95, 0.12, 10, "#5c3526");
  g.cyl(23.6, 6.4, 3, 1.9, 1.9, 0.16, 12, "#f7efe0");
  group.add(solid(world, g));

  // the record: grooves and a label with the cover on it
  const disc = new THREE.Group();
  disc.position.set(6.6, 9.4, -1);
  const vinyl = new Geo();
  vinyl.cyl(0, -0.12, 0, 4.3, 4.3, 0.24, 28, "#17151f");
  for (const q of [3.7, 3.1, 2.5]) vinyl.add(new THREE.RingGeometry(q, q + 0.12, 28).rotateX(-Math.PI / 2), "#3b3848", PLAIN, 0, new THREE.Matrix4().makeTranslation(0, 0.14, 0));
  disc.add(solid(world, vinyl));
  const label = pictured(world);
  const face = new THREE.Mesh(plain(new THREE.CircleGeometry(1.55, 18).rotateX(-Math.PI / 2)), label);
  face.position.y = 0.16;
  const pin = new Geo();
  pin.cyl(0, 0.1, 0, 0.16, 0.16, 0.6, 6, "#f4ead8");
  disc.add(face, solid(world, pin));
  group.add(disc);

  const arm = new THREE.Group();
  arm.position.set(14, 10, -4.3);
  const a = new Geo();
  a.box(0, 0, 3.4, 0.35, 0.35, 7, "#efe6d4");
  a.box(0, -0.35, 7, 0.95, 0.7, 1.3, "#df6143");
  a.box(0, -0.1, -1, 1, 0.8, 1.3, "#8a8494");
  arm.add(solid(world, a));
  group.add(arm);

  // the sleeve, leaning on the case
  const front = pictured(world);
  const board = world.skin(new THREE.MeshLambertMaterial({ color: new THREE.Color("#efe0c4") }));
  const sleeve = new THREE.Mesh(plain(new THREE.BoxGeometry(8.6, 8.6, 0.35)), [board, board, board, board, front, board]);
  sleeve.position.set(-2.4, 10.5, -3);
  sleeve.rotation.set(-0.16, 0.3, 0);
  sleeve.castShadow = true;
  group.add(sleeve);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.userData.kind ??= "record";
  });

  let playing = false;
  let turn = 0;
  let rate = 0;
  let last = "";
  const blank = () => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 32;
    const c = cv.getContext("2d")!;
    ["#ed9562", "#f7b76d", "#ffd889", "#b95140"].forEach((k, i) => ((c.fillStyle = k), c.fillRect(0, i * 8, 32, 8)));
    return cv;
  };
  show(label, blank());
  show(front, blank());
  const actor: Actor = {
    group,
    targets: [disc, sleeve],
    tick(t, dt) {
      rate += ((playing ? 3.49 : 0) - rate) * (dt ? 1 - Math.exp(-dt * 2) : 1);
      turn += rate * dt;
      disc.rotation.y = -turn;
      const want = playing ? -0.62 : -0.05;
      arm.rotation.y += (want - arm.rotation.y) * (dt ? 1 - Math.exp(-dt * 3) : 1);
      sleeve.position.y = 10.5 + Math.sin(t * 1.1) * (playing ? 0.12 : 0);
    },
  };
  return {
    actor,
    play(on: boolean) {
      playing = on;
    },
    /** the cover on the sleeve and the label, in big pixels like everything else */
    sleeve(url: string | null) {
      if (url === last) return;
      last = url ?? "";
      if (!url) return void (show(label, blank()), show(front, blank()));
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => {
        if (last !== url) return;
        const cv = document.createElement("canvas");
        cv.width = cv.height = 64;
        const c = cv.getContext("2d")!;
        c.imageSmoothingQuality = "high";
        c.drawImage(im, 0, 0, 64, 64);
        try {
          show(front, cv);
          show(label, cv);
        } catch {}
      };
      im.src = url;
    },
  };
}

/* ── Mail: a café table on the Hôtel-Dieu's side ───────────────────── */

const TABLE = new THREE.Vector3(WEST + 12, QUAY, 24);
export const TABLE_SHOT: Shot = {
  eye: [WEST + 6, QUAY + 21, 58],
  look: [WEST + 4, QUAY + 10.5, 18],
  fov: 44,
  tall: { eye: [WEST + 8, QUAY + 24, 66], look: [WEST + 10.5, QUAY + 6, 20], fov: 54 },
};

export function terrace(world: World) {
  const group = new THREE.Group();
  group.position.copy(TABLE);
  const g = new Geo();
  // the table: a round marble top on an iron foot, two bistro chairs
  g.cyl(0, 0, 0, 3.4, 2.6, 0.6, 10, "#2c2a3a");
  g.cyl(0, 0.6, 0, 0.6, 0.5, 8.6, 8, "#2c2a3a");
  g.cyl(0, 9.2, 0, 10.4, 10.4, 0.8, 26, "#f1e8dc", STONE);
  g.cyl(0, 9.05, 0, 10.7, 10.7, 0.4, 26, "#c79a5a");
  const chair = (x: number, z: number, turn: number) => {
    const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
    const part = (px: number, py: number, pz: number, w: number, h: number, d: number, c: string) => g.add(new THREE.BoxGeometry(w, h, d).translate(px, py + h / 2, pz), c, PLAIN, 0, m.clone());
    for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) part(a, 0, b, 0.4, 5.4, 0.4, "#b4783f");
    part(0, 5.4, 0, 5, 0.6, 5, "#f3e3c2");
    for (const a of [-2, 2]) part(a, 6, -2.3, 0.4, 6, 0.4, "#b4783f");
    for (let k = 0; k < 4; k++) part(0, 7 + k * 1.2, -2.3, 4.2, 0.7, 0.3, k % 2 ? "#f3e3c2" : "#c8503f");
  };
  chair(-3, -14, 0.2);
  chair(14, 2, -1.3);
  // the parasol
  g.cyl(7, 0, -9, 0.35, 0.35, 27, 6, "#e9dcc4");
  for (let i = 0; i < 8; i++) {
    const w = new THREE.ConeGeometry(14, 5, 1, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4);
    g.add(w, i % 2 ? "#fbf0da" : "#cf5a44", PLAIN, 0, new THREE.Matrix4().makeTranslation(7, 27, -9));
  }
  // the typewriter
  const Y = 10;
  g.box(2.6, Y, -1.4, 10, 1, 8.4, "#2f6656");
  g.box(2.6, Y + 1, -3.4, 9, 2.4, 4.4, "#3f8670");
  g.box(2.6, Y + 3.4, -3.6, 9.4, 0.5, 4.8, "#357561");
  for (const s of [-1, 1]) g.cyl(2.6 + s * 2.4, Y + 3.9, -3.2, 1.25, 1.25, 0.6, 12, "#4a3346");
  for (const s of [-1, 1]) g.cyl(2.6 + s * 2.4, Y + 4.4, -3.2, 0.5, 0.5, 0.3, 8, "#e9b872");
  const roller = new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(2.6, Y + 4.9, -5.4);
  g.add(new THREE.CylinderGeometry(0.75, 0.75, 11, 10), "#26222e", PLAIN, 0, roller);
  for (const s of [-1, 1]) g.box(2.6 + s * 5.9, Y + 4.2, -5.4, 0.7, 1.4, 1.4, "#e9b872");
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 9; i++) {
      const x = 2.6 + (i - 4) * 0.98 + (j % 2) * 0.3, z = -0.5 + j * 1;
      g.cyl(x, Y + 1.7 - j * 0.24, z, 0.36, 0.36, 0.28, 7, "#f7ecd4");
    }
  // coffee, a croissant, sealed letters, ink
  g.cyl(-6.4, Y, -3.6, 1.8, 1.8, 0.2, 12, "#f7efe0");
  g.cyl(-6.4, Y + 0.2, -3.6, 0.9, 1.1, 1.6, 10, "#f7efe0");
  g.cyl(-6.4, Y + 1.7, -3.6, 0.92, 0.92, 0.12, 10, "#5c3526");
  for (let i = 0; i < 5; i++) {
    const t = -1 + i * 0.5;
    g.add(new THREE.IcosahedronGeometry(0.75 - Math.abs(t) * 0.26, 0), i % 2 ? "#dd9a4c" : "#c9803a", PLAIN, 0, new THREE.Matrix4().makeTranslation(-7 + t * 1.4, Y + 0.5, 1 + Math.abs(t) * 0.7));
  }
  for (let i = 0; i < 4; i++) {
    g.box(-3.6 + i * 0.16, Y + i * 0.2, 5.4, 5, 0.18, 3.3, i % 2 ? "#fff6e2" : "#f1e2c4", PLAIN, 0, 0.12 * (i - 1.5));
  }
  g.box(-3.1, Y + 0.8, 5.4, 0.9, 0.1, 0.9, "#c8503f", PLAIN, 0, 0.18);
  // La Poste's yellow box on the parapet
  const P = [-16, 6] as const;
  g.box(P[0], 0, P[1] - 14, 1, 8, 1, "#34303f");
  g.box(P[0], 8, P[1] - 14, 6.4, 8.4, 4, "#f7c52e");
  g.box(P[0], 16.4, P[1] - 14, 6.9, 0.7, 4.5, "#e0a91c");
  g.box(P[0], 13.6, P[1] - 11.95, 4.2, 0.7, 0.2, "#2c2a3a");
  g.box(P[0], 9.4, P[1] - 11.95, 3.6, 2.4, 0.2, "#2f5b9c");
  group.add(solid(world, g));

  // the sheet in the roller: the letter as it's written
  const paper = pictured(world);
  paper.emissiveIntensity = 0.4;
  paper.side = THREE.DoubleSide;
  const cv = document.createElement("canvas");
  cv.width = 88;
  cv.height = 80;
  const type = (lines: string[]) => {
    const c = cv.getContext("2d")!;
    c.fillStyle = "#fdf4df";
    c.fillRect(0, 0, 88, 80);
    c.fillStyle = "#b23a2e";
    c.font = "8px EmPixel, monospace";
    c.textBaseline = "top";
    lines.slice(-6).forEach((l, i) => {
      c.fillStyle = i || lines.length > 6 ? "#33203a" : "#b23a2e";
      c.fillText(l, 7, 6 + i * 12);
    });
    show(paper, cv);
  };
  type([""]);
  const sheet = new THREE.Mesh(plain(new THREE.PlaneGeometry(7.6, 6.9)), paper);
  sheet.position.set(2.6, Y + 8.4, -5.9);
  sheet.rotation.x = -0.14;
  sheet.castShadow = true;
  group.add(sheet);

  // the letter that flies: table → up → the slot
  const env = new Geo();
  env.box(0, 0, 0, 4.4, 0.22, 2.9, "#fff6e2");
  env.box(0, 0.22, 0, 0.7, 0.08, 0.7, "#c8503f");
  env.box(-1.75, 0.22, -0.95, 0.5, 0.05, 0.6, "#2f5b9c");
  const letter = solid(world, env);
  letter.visible = false;
  group.add(letter);
  let flying = -1;
  let key = 0;
  const actor: Actor = {
    group,
    tick(_, dt) {
      key = Math.max(0, key - dt * 9);
      sheet.position.y = Y + 8.4 + key * 0.18;
      if (flying < 0) return;
      flying = Math.min(1, flying + dt / 2.2);
      const k = flying;
      letter.visible = k < 0.97;
      const from = new THREE.Vector3(2.6, Y + 6, 1), to = new THREE.Vector3(P[0], 13.9, P[1] - 12.4);
      letter.position.lerpVectors(from, to, k * k * (3 - 2 * k));
      letter.position.y += Math.sin(k * Math.PI) * 9;
      letter.rotation.set(Math.sin(k * 9) * 0.5, k * Math.PI * 4, Math.PI * 0.5 * k);
      if (k >= 1) flying = -1;
    },
  };
  return {
    actor,
    type(lines: string[]) {
      type(lines);
      key = 1;
    },
    post() {
      flying = 0;
    },
  };
}
