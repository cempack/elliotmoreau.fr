import { Group, Mesh } from "three";
import { Cubes, CUBE, cubeMaterial } from "@/components/room/cubes";
import type { Host } from "@/components/room/fixture";
import type { wool } from "@/components/room/rug";

/** next to the cubes everything else is built of */
const SIZE = 0.74;
/** where Poupie sits in it, in metres from the middle of its foot, and how big she is then */
export const SEAT = { y: 2.6 * CUBE * SIZE, z: -3.2 * CUBE * SIZE, size: 0.5 };
/** from the hub to the road */
const WHEEL = 3;

const [BODY, RIB, DEEP, CREAM, DARK, TYRE] = ["#ff8a1f", "#e86f10", "#a94a0b", "#fff1d6", "#3a2a26", "#24202a"];

/** an open beach car with ribbed sides, like the Méharis of the seventies. It drives towards z. */
function body() {
  const c = new Cubes();
  // the floor, between the wheels
  c.box(-6, 2, -11, 13, 2, 23, DARK);
  // ribbed sides; the engine in front, the boot behind
  const ribbed = (_x: number, y: number) => (y % 2 ? BODY : RIB);
  c.box(-7, 3, -11, 15, 6, 23, ribbed);
  c.clear(-5, 4, -8, 11, 6, 12);
  c.box(-5, 3, -8, 11, 1, 12, DEEP);
  // the doors are lower than the rest
  c.clear(-7, 8, -5, 15, 1, 8);
  c.box(-7, 9, 4, 15, 1, 7, BODY);
  // arches
  for (const z of [-7, 7]) for (const x of [-7, 7]) for (let k = -3; k <= 3; k++) for (let j = 0; j <= 6; j++) if (k * k + (j - 3) ** 2 < 14.5) c.clear(x, j, z + k);
  // the face: two round eyes, a grille, a bumper
  c.box(-5, 5, 12, 3, 3, 1, "#fff6c8", 0.9).box(3, 5, 12, 3, 3, 1, "#fff6c8", 0.9);
  for (let x = -1; x <= 1; x++) c.box(x, 4, 12, 1, 4, 1, x ? DARK : CREAM);
  c.box(-7, 2, 12, 15, 1, 2, CREAM).box(-7, 2, -13, 15, 1, 2, CREAM);
  c.box(-6, 5, -12, 2, 2, 1, "#d92b2b", 0.7).box(5, 5, -12, 2, 2, 1, "#d92b2b", 0.7);
  c.box(-2, 4, -12, 5, 2, 1, CREAM);
  // the windscreen: a frame, and nothing in it
  c.box(-6, 9, 4, 1, 6, 1, DARK).box(6, 9, 4, 1, 6, 1, DARK).box(-6, 14, 4, 13, 1, 1, DARK);
  // the wheel, and the suitcase that lives under the desk
  c.box(1, 9, 1, 4, 1, 1, DARK).box(1, 7, 1, 1, 2, 1, DARK).box(4, 7, 1, 1, 2, 1, DARK).box(1, 6, 1, 4, 1, 1, DARK);
  c.box(-5, 9, -11, 10, 4, 3, (x) => (x === -3 || x === 2 ? "#6b4a2b" : "#6f8f55")).box(-1, 13, -10, 3, 1, 1, "#6b4a2b");
  return c;
}

function wheel() {
  const c = new Cubes();
  for (let j = -3; j <= 3; j++)
    for (let k = -3; k <= 3; k++) {
      const r = j * j + k * k;
      if (r > 11) continue;
      c.box(-1, j, k, 2, 1, 1, r < 3 ? (r ? CREAM : DARK) : TYRE);
    }
  return c;
}

/** Poupie's car */
export class Car {
  readonly group = new Group();
  private readonly shell = new Group();
  private readonly wheels: Group[] = [];
  private readonly m;

  constructor(host: Host, rug: ReturnType<typeof wool>) {
    const m = (this.m = cubeMaterial(host, rug));
    const cast = (mesh: Mesh) => Object.assign(mesh, { castShadow: true, receiveShadow: true });
    this.shell.add(cast(new Mesh(body().geometry(), m)));
    const round = wheel().geometry().translate(0, -0.5 * CUBE, 0);
    for (const z of [-7, 7])
      for (const x of [-6.5, 7.5]) {
        const w = new Group();
        w.add(cast(new Mesh(round, m)));
        w.position.set((x - 0.5) * CUBE, WHEEL * CUBE + CUBE * 0.5, z * CUBE);
        this.wheels.push(w);
        this.group.add(w);
      }
    this.group.add(this.shell);
    this.group.rotation.order = "YXZ";
    this.group.visible = false;
    host.scene.add(this.group);
  }

  /** `by`: how far it has rolled, in metres; `shake`: seconds, while the engine runs */
  place(x: number, y: number, z: number, turn: number, tilt: number, size: number, by: number, shake: number) {
    const g = this.group;
    g.visible = size > 0.01;
    g.position.set(x, y, z);
    g.rotation.set(tilt, turn, 0);
    g.scale.setScalar(SIZE * Math.max(0.01, size));
    this.shell.position.y = Math.sin(shake * 31) * 0.0011;
    this.shell.rotation.z = Math.sin(shake * 7.3) * 0.012;
    for (const w of this.wheels) w.rotation.x = by / (WHEEL * CUBE * SIZE);
    g.updateMatrixWorld();
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => (o as Mesh).geometry?.dispose());
    this.m.dispose();
  }
}
