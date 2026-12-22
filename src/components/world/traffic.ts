import * as THREE from "three";
import { dice, Geo, LEAF, PLAIN } from "./geo";
import { BRIDGE_Z, deckAt, EAST, WEST } from "./toulouse";
import { LED_CELL, ledCells } from "../os/terminal/led";
import type { Actor, World } from "./world";

/** what moves by itself: the bridge's traffic, the barge, a balloon, the gulls */

const mesh = (world: World, g: Geo) => {
  const m = new THREE.Mesh(g.done(), world.material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export function traffic(world: World): Actor {
  const group = new THREE.Group();
  const r = dice(21);
  const cars: { m: THREE.Mesh; v: number; x: number; z: number }[] = [];
  const paint = ["#d8483f", "#3f78b4", "#f2c14e", "#f4ead6", "#4f8f74", "#8a5a9a"];
  for (let i = 0; i < 13; i++) {
    const g = new Geo();
    const bus = i % 6 === 0;
    const bike = i % 3 === 1;
    const c = paint[i % paint.length];
    if (bus) {
      g.box(0, 0.7, 0, 13, 3.6, 2.9, "#c23a4b");
      g.box(0, 2.1, 0, 12.2, 1.4, 3, "#ffe3a6", PLAIN, 0.15);
      g.box(0, 4.3, 0, 12.6, 0.3, 2.7, "#f4ead6");
    } else if (bike) {
      g.box(0, 0.5, 0, 2, 0.35, 0.3, "#2c2a3a");
      g.box(-0.1, 0.9, 0, 0.7, 1.7, 0.7, c);
      g.box(0.1, 2.6, 0, 0.6, 0.65, 0.6, "#e8b48c");
    } else {
      g.box(0, 0.5, 0, 4.6, 1.2, 2.1, c);
      g.box(-0.3, 1.7, 0, 2.6, 1, 1.9, "#3c4a6b");
    }
    if (!bike) {
      const L = bus ? 6.5 : 2.3;
      for (const x of [-L * 0.6, L * 0.6]) g.box(x, 0, 0, 1, 1, bus ? 3 : 2.2, "#201d29");
      g.box(L, 1, 0, 0.25, 0.5, 1.7, "#fff3c4", PLAIN, 0.05);
      g.box(-L, 1, 0, 0.25, 0.4, 1.7, "#ff5140", PLAIN, 0.05);
    }
    const m = mesh(world, g);
    const west = i % 2 === 0;
    m.rotation.y = west ? 0 : Math.PI;
    group.add(m);
    cars.push({ m, v: (bike ? 5 : bus ? 8 : 11) * (0.8 + r() * 0.4) * (west ? 1 : -1), x: r() * 260, z: BRIDGE_Z + (west ? 3.1 : 0.6) });
  }
  const span = WEST - EAST + 80;
  return {
    group,
    tick(t) {
      for (const c of cars) {
        const x = EAST - 40 + ((((c.x + c.v * t) % span) + span) % span);
        c.m.position.set(x, deckAt(x) + 0.3, c.z);
      }
    },
  };
}

export type Cargo = { kind: "music" | "code" | "post" | "focus"; text: string; label: string; href: string };
const HULL = { music: "#7d2f45", code: "#28506e", post: "#2f6650", focus: "#a34a34" };

/** the péniche: what's new, on a lit board along her side */
export function barge(world: World, cargo: () => Cargo | null, next: () => void) {
  const group = new THREE.Group();
  const hulls = Object.fromEntries(
    Object.entries(HULL).map(([k, c]) => {
      const g = new Geo();
      const s = new THREE.Shape();
      s.moveTo(-25, -3);
      s.lineTo(26, -3);
      s.quadraticCurveTo(29, 0.5, 30, 2.6);
      s.lineTo(-27, 1.9);
      s.closePath();
      g.extrude(s, 9.6, c, PLAIN, new THREE.Matrix4().makeTranslation(0, 0, -4.8));
      g.box(0, 1.8, 0, 55, 0.4, 10, "#f2d59a");
      g.box(4.5, 2.2, 0, 38, 5.2, 7.6, "#2a1c2a");
      g.box(4.5, 7.4, 0, 39, 0.4, 8.2, "#f2d59a");
      g.box(-20, 2.2, 0, 8, 6.6, 7, "#f6e8cf");
      g.box(-20, 8.8, 0, 9.4, 0.6, 8.4, c);
      for (const x of [-22, -18]) g.box(x, 5, 3.55, 2.4, 2.4, 0.2, "#ffdf9a", PLAIN, 0.1);
      g.cyl(-18, 9.4, -2, 0.5, 0.5, 2.4, 6, "#2a1c2a");
      g.cyl(-26, 1.9, 0, 0.15, 0.1, 7, 4, "#2a1c2a");
      g.box(-27.4, 7.2, 0, 2.6, 1.7, 0.15, "#e9b83f");
      for (const x of [25, 27]) {
        g.box(x, 2.3, 2, 1.5, 1.2, 1.5, "#b5583e");
        g.add(new THREE.IcosahedronGeometry(1, 0), "#5f9a54", LEAF, 0, new THREE.Matrix4().makeTranslation(x, 4, 2));
      }
      const m = mesh(world, g);
      m.visible = false;
      m.userData = { kind: "barge" };
      group.add(m);
      return [k, m];
    })
  ) as unknown as Record<Cargo["kind"], THREE.Mesh>;
  const cv = document.createElement("canvas");
  cv.width = 111;
  cv.height = 13;
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(37, 4.33), new THREE.MeshBasicMaterial({ map: tex }));
  board.position.set(4.5, 4.8, 3.9);
  board.userData = { kind: "barge" };
  group.add(board);

  let load: Cargo | null = null;
  let x = EAST + 58;
  let shown = -1;
  let held = false;
  let since = 0;
  const write = (scroll: number) => {
    const c = cv.getContext("2d")!;
    c.fillStyle = "#1d1430";
    c.fillRect(0, 0, 111, 13);
    const cells = ledCells(load?.text ?? "");
    const room = Math.max(0, (111 - cells.length * LED_CELL) >> 1);
    c.fillStyle = "#ffc46a";
    cells.forEach((cell, i) => {
      const gx = room + (room ? 0 : 3) + i * LED_CELL - scroll;
      if (gx < -6 || gx > 111) return;
      for (let b = 0; b < 5; b++) {
        if (cell.mark & (16 >> b)) c.fillRect(gx + b, 1, 1, 1);
        cell.rows.forEach((row, k) => row & (16 >> b) && c.fillRect(gx + b, 3 + k, 1, 1));
      }
    });
    tex.needsUpdate = true;
  };
  const actor: Actor = {
    group,
    targets: [board, ...Object.values(hulls)],
    tick(t, dt) {
      const want = cargo();
      if (want && want.text !== load?.text) {
        load = want;
        shown = -1;
        for (const [k, m] of Object.entries(hulls)) m.visible = k === want.kind;
      }
      group.visible = true;
      if (!load) return;
      if (!held) x += dt * 5.2;
      since += dt;
      if (x > WEST + 34) {
        x = EAST - 34;
        next();
      }
      group.position.set(x, Math.sin(t * 0.9) * 0.18, -52);
      group.rotation.z = Math.sin(t * 0.7) * 0.004;
      const over = Math.max(0, ledCells(load.text).length * LED_CELL + 6 - 111);
      const step = Math.floor(since * 12) % (over * 2 + 72);
      const scroll = over ? Math.max(0, Math.min(over, Math.floor((step - 36) / 2))) : 0;
      if (scroll !== shown) write((shown = scroll));
    },
  };
  return { actor, hold: (on: boolean) => void (held = on), load: () => load };
}

/** a hot-air balloon over the right bank: the way up to Atlas */
export const BALLOON = new THREE.Vector3(66, 74, -92);
export function balloon(world: World): Actor {
  const group = new THREE.Group();
  const g = new Geo();
  const pal = ["#e2543f", "#fbeed2", "#f0b23f", "#fbeed2"];
  for (let i = 0; i < 12; i++) {
    const gore = new THREE.SphereGeometry(11, 2, 10, (i / 12) * Math.PI * 2, Math.PI / 6, 0, Math.PI * 0.8);
    g.add(gore, pal[i % 4], PLAIN, 0.3, new THREE.Matrix4().makeScale(1, 1.14, 1));
  }
  g.cyl(0, -13.4, 0, 3.4, 6.6, 3.4, 12, "#e2543f", PLAIN, 0.3);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.box(a * 1.7, -18.4, b * 1.7, 0.2, 5.4, 0.2, "#4a3a4c");
  g.box(0, -21.4, 0, 4.2, 3.2, 4.2, "#a8683f");
  g.box(0, -18.3, 0, 4.6, 0.4, 4.6, "#6d3f2f");
  g.box(0, -17.6, 0, 0.8, 1, 0.8, "#ffcf6a", PLAIN, 0.02);
  const m = mesh(world, g);
  m.userData = { kind: "balloon" };
  group.add(m);
  group.position.copy(BALLOON);
  return {
    group,
    targets: [m],
    tick(t) {
      group.position.set(BALLOON.x + Math.sin(t * 0.09) * 5, BALLOON.y + Math.sin(t * 0.5) * 1.6, BALLOON.z);
      group.rotation.y = t * 0.05;
    },
  };
}

export function gulls(world: World): Actor {
  const group = new THREE.Group();
  const wings: { l: THREE.Mesh; r: THREE.Mesh; g: THREE.Group; a: number; h: number; q: number }[] = [];
  const r = dice(6);
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Group();
    const wing = () => {
      const g = new Geo();
      g.box(1.1, 0, 0, 2.2, 0.16, 0.9, "#fffaf0");
      g.box(2.6, 0, 0.1, 1, 0.14, 0.6, "#8a90a4");
      return mesh(world, g);
    };
    const l = wing(), q = wing();
    q.rotation.y = Math.PI;
    const body = new Geo();
    body.box(0, -0.2, 0, 0.6, 0.6, 2, "#fffaf0");
    b.add(l, q, mesh(world, body));
    group.add(b);
    wings.push({ l, r: q, g: b, a: r() * 6, h: 30 + r() * 22, q: 28 + r() * 34 });
  }
  return {
    group,
    light(_, dark) {
      group.visible = dark < 0.7;
    },
    tick(t) {
      for (const w of wings) {
        const a = w.a + t * 0.16;
        w.g.position.set(-20 + Math.cos(a) * w.q, w.h + Math.sin(t * 0.5 + w.a) * 3, -60 + Math.sin(a) * w.q * 0.7);
        w.g.rotation.y = -a;
        const f = Math.sin(t * 7 + w.a * 5) * 0.5 * Math.max(0, Math.sin(t * 0.7 + w.a));
        w.l.rotation.z = f;
        w.r.rotation.z = -f;
      }
    },
  };
}
