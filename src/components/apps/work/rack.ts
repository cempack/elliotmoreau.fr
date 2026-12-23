import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  ShaderMaterial,
  Shape,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Material,
  type Texture,
} from "three";
import type { Fixture, Host } from "../../room/fixture";
import { axes, distance, frame, type Tube } from "./frame";

/**
 * Projects' disks: an oak rack of them beside the old computer, one behind
 * the other like cards in a tray, and the ride one takes into the drive.
 *
 * Everything is placed in the glass's own axes (right, up, towards you), so
 * the page can lay its buttons over the labels with plain sums (`spots`).
 */

export type Disk = { name: string; title: string; /** what it is, under the title */ line: string; colour: string };

/** a 3½-inch disk, in metres */
const [WIDE, HIGH, THICK] = [0.09, 0.094, 0.0032];
/** how much of each disk shows over the one in front, and how far apart they stand */
const [STEP, DEEP] = [0.0164, 0.0052];
/** where the rack stands from the middle of the glass, and the foot of its first disk */
const [ASIDE, FOOT] = [0.2875, -0.135];
/** the desk's top; the slot in the machine's front and the light beside it (scripts/room/room.py, computer) */
const DESK = 0.78;
const SLOT = new Vector3(2.169, 0.829, 0.636);
const LIGHT = new Vector3(2.2233, 0.813, 0.6475);
/** the rack holds this many; the others are found on the screen */
export const HELD = 11;
/** seconds from the rack to the drive */
const RIDE = 1.05;

const c01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const span = (t: number, a: number, b: number) => smooth(c01((t - a) / (b - a)));

type Piece = { disk: Disk; mesh: Mesh; face: MeshStandardMaterial; home: Vector3; /** 0 in the rack, 1 in the drive */ at: number; up: number };

/** a disk's front: the label it was given, the shutter, the two holes */
function print(disk: Disk) {
  const k = 5.34;
  const c = document.createElement("canvas");
  c.width = Math.round(WIDE * 1000 * k);
  c.height = Math.round(HIGH * 1000 * k);
  const g = c.getContext("2d")!;
  const box = (x: number, y: number, w: number, h: number, fill: string) => {
    g.fillStyle = fill;
    g.fillRect(x * k, y * k, w * k, h * k);
  };
  box(0, 0, 90, 94, disk.colour);
  // the plastic round the label is a little deeper than the label
  box(5.4, 1.6, 79.2, 53, "#0002");
  box(6, 2, 78, 52, "#f8edd3");
  box(6, 14.6, 78, 1.1, disk.colour);
  for (let y = 24; y < 52; y += 8) box(9, y, 72, 0.35, "#2e213040");
  // the shutter, with the window the head reads through
  box(20, 62, 48, 32, "#0003");
  box(21, 62.6, 46, 31.4, "#c9c6bd");
  box(21, 62.6, 46, 1, "#efece2");
  box(50, 67, 10, 24, disk.colour);
  box(50, 67, 10, 24, "#0005");
  box(4, 85, 5, 5, "#1b1412");
  g.fillStyle = "#2e2130";
  g.textBaseline = "middle";
  let size = 42;
  const font = () => (g.font = `500 ${size}px EmPixel, monospace`);
  font();
  while (size > 33 && g.measureText(disk.title).width > 74 * k) {
    size -= 3;
    font();
  }
  let text = disk.title;
  while (text.length > 3 && g.measureText(text).width > 74 * k) text = text.slice(0, -2).trimEnd() + "…";
  g.fillText(text, 8.4 * k, 9 * k);
  g.font = "500 30px EmPixel, monospace";
  g.fillStyle = "#5a4145";
  g.fillText(disk.line, 9 * k, 20.4 * k);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  t.repeat.set(1 / WIDE, 1 / HIGH);
  t.offset.set(0.5, 0.5);
  return t;
}

export class Rack implements Fixture {
  private readonly root = new Group();
  private readonly pieces: Piece[] = [];
  private readonly body: BufferGeometry;
  private readonly made: { dispose(): void }[] = [];
  private readonly wood: MeshStandardMaterial;
  private readonly lamp: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly slot = new Vector3();
  private readonly flat = new Quaternion();
  private furniture: Group | null = null;
  private count = 0;

  /** 0 folded away, 1 on the desk */
  private out = 0;
  private shown = false;
  private inDrive: Piece | null = null;
  private riding: { piece: Piece; t: number; done: () => void } | null = null;
  private reading = 0;
  private hovered = -1;
  private stirred = true;

  constructor(
    private readonly h: Host,
    private readonly tube: Tube
  ) {
    const { right, up } = axes(tube);
    this.root.matrixAutoUpdate = false;
    this.root.matrix.makeBasis(right, up, tube.out).setPosition(tube.at);
    this.root.visible = false;
    h.scene.add(this.root);
    const inside = this.root.matrix.clone().invert();
    this.slot.copy(SLOT).applyMatrix4(inside);

    // flat in the drive, label up, its shutter going in first; the glass leans back, the drive doesn't
    const lie = new Quaternion().setFromAxisAngle(new Vector3(0, Math.SQRT1_2, Math.SQRT1_2), Math.PI);
    this.flat.setFromAxisAngle(new Vector3(1, 0, 0), Math.asin(up.z)).multiply(lie);

    const s = new Shape();
    const [x, y, r] = [WIDE / 2, HIGH / 2, 0.002];
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r);
    s.lineTo(x, y - 0.005);
    s.lineTo(x - 0.005, y);
    s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r);
    s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    this.body = new ExtrudeGeometry(s, { depth: THICK - 0.0008, bevelThickness: 0.0004, bevelSize: 0.0004, bevelOffset: -0.0004, bevelSegments: 1, curveSegments: 3 });

    this.wood = new MeshStandardMaterial({ color: 0xc79a6a, roughness: 0.62 });
    new TextureLoader().load(`${process.env.ROOM_FILES ?? "/room/"}t-oak-s.webp`, (t) => {
      t.colorSpace = SRGBColorSpace;
      t.wrapS = t.wrapT = RepeatWrapping;
      t.repeat.set(2.2, 2.2);
      this.wood.map = t;
      this.wood.color.set(0xffffff);
      this.wood.needsUpdate = true;
      this.made.push(t);
      h.redraw();
    });

    this.lamp = new Mesh(new PlaneGeometry(0.019, 0.009), new MeshBasicMaterial({ transparent: true, opacity: 0 }));
    this.lamp.material.color.setRGB(7, 2.6, 0.5);
    this.lamp.position.copy(LIGHT);
    this.lamp.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-0.0998, 0.995));
    this.lamp.visible = false;
    h.scene.add(this.lamp);
    this.made.push(this.lamp.geometry, this.lamp.material, this.body, this.wood);
  }

  /** the disks to show, the first in front */
  fill(disks: Disk[]) {
    const held = disks.slice(0, HELD);
    if (held.length === this.count && held.every((d, i) => this.pieces[i]?.disk.name === d.name && this.pieces[i].disk.title === d.title)) return;
    this.pieces.splice(0).forEach((p) => this.scrap(p));
    this.inDrive = this.riding = null;
    this.count = held.length;
    held.forEach((d, i) => this.make(d, new Vector3(ASIDE, FOOT + HIGH / 2 + i * STEP, -i * DEEP)));
    this.build(Math.max(4, held.length));
    this.settle();
  }
  private make(disk: Disk, home: Vector3) {
    const face = new MeshStandardMaterial({ map: print(disk), roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.12 });
    face.emissiveMap = face.map;
    const side = new MeshStandardMaterial({ color: disk.colour, roughness: 0.5 });
    side.color.multiplyScalar(0.72);
    const mesh = new Mesh(this.body, [face, side]);
    mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    const p: Piece = { disk, mesh, face, home, at: 0, up: 0 };
    this.pieces.push(p);
    return p;
  }
  private scrap(p: Piece) {
    this.root.remove(p.mesh);
    p.face.map?.dispose();
    (p.mesh.material as Material[]).forEach((m) => m.dispose());
  }

  /** the rack itself: two sides cut to the slope of the disks, on a little chest of drawers */
  private build(n: number) {
    this.furniture?.traverse((x) => (x as Mesh).geometry?.dispose());
    if (this.furniture) this.root.remove(this.furniture);
    const g = (this.furniture = new Group());
    const back = -(n - 1) * DEEP - 0.014;
    const top = FOOT + (n - 1) * STEP;
    const under = FOOT - 0.008;
    const put = (geometry: BufferGeometry, material: Material, x: number, y: number, z: number) => {
      const m = new Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const s = new Shape();
    s.moveTo(0.012, under);
    s.lineTo(0.012, FOOT + 0.022);
    s.lineTo(back + 0.012, top + 0.03);
    s.lineTo(back, top + 0.03);
    s.lineTo(back, under);
    const board = new ExtrudeGeometry(s, { depth: 0.0046, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 1 });
    board.rotateY(-Math.PI / 2);
    put(board, this.wood, ASIDE - WIDE / 2 - 0.0016, 0, 0);
    put(board, this.wood, ASIDE + WIDE / 2 + 0.0062, 0, 0);
    const wide = WIDE + 0.0128;
    const deep = 0.02 - back;
    put(new BoxGeometry(wide, 0.007, deep), this.wood, ASIDE, under, 0.012 - deep / 2 + 0.004);
    put(new BoxGeometry(wide - 0.01, 0.02, 0.003), this.wood, ASIDE, FOOT + 0.004, 0.0085);
    // down to the desk, upright although the glass leans back
    const foot = new Vector3(0, DESK, 0).sub(this.tube.at).y / axes(this.tube).up.y;
    const tall = under - foot;
    put(new BoxGeometry(wide - 0.006, tall, deep - 0.004), this.wood, ASIDE, foot + tall / 2, 0.012 - deep / 2);
    const brass = new MeshStandardMaterial({ color: 0xd9a94e, roughness: 0.3, metalness: 0.9 });
    const line = new MeshStandardMaterial({ color: 0x3a2115, roughness: 1 });
    this.made.push(brass, line);
    for (let i = 0; i < 3; i++) {
      const y = foot + (tall * (i + 0.5)) / 3;
      if (i) put(new BoxGeometry(wide - 0.004, 0.0014, 0.002), line, ASIDE, foot + (tall * i) / 3, 0.0105);
      const knob = put(new CylinderGeometry(0.0042, 0.003, 0.009, 12), brass, ASIDE, y, 0.016);
      knob.rotation.x = Math.PI / 2;
    }
    const soft = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec2 vUv; void main(){ vec2 d = abs(vUv - .5)*2.; float a = (1. - smoothstep(.45, 1., d.x))*(1. - smoothstep(.45, 1., d.y)); gl_FragColor = vec4(.05, .02, .015, .6*a); }",
    });
    this.made.push(soft);
    const shade = put(new PlaneGeometry(wide * 1.7, deep * 2), soft, ASIDE, foot + 0.0012, 0.012 - deep / 2);
    shade.rotation.x = -Math.PI / 2;
    shade.castShadow = shade.receiveShadow = false;
    this.root.add(g);
  }

  /** on the desk while Projects is open */
  show(on: boolean) {
    this.shown = on;
    if (this.h.calm) this.out = on ? 1 : 0;
    this.stir();
  }
  hover(i: number) {
    this.hovered = i;
    this.stir();
  }

  /** a disk goes into the drive; resolves once it's in, whatever happens on the way */
  insert(disk: Disk): Promise<void> {
    this.finish();
    let piece = this.pieces.find((p) => p.disk.name === disk.name);
    // one the rack has no room for comes in from beside it
    piece ??= this.make(disk, new Vector3(ASIDE + 0.24, FOOT, 0.12));
    if (this.inDrive === piece) return Promise.resolve();
    this.inDrive = piece;
    this.reading = 0;
    return new Promise((done) => {
      this.riding = { piece: piece!, t: piece!.at, done };
      if (this.h.calm) this.finish();
      this.stir();
    });
  }
  /** already in when the visitor came by a link */
  hold(disk: Disk | null) {
    if (disk && this.inDrive?.disk.name === disk.name) return;
    this.finish();
    if (!disk) {
      this.inDrive = null;
      this.reading = 0;
    } else {
      const piece = this.pieces.find((p) => p.disk.name === disk.name) ?? this.make(disk, new Vector3(ASIDE + 0.24, FOOT, 0.12));
      this.inDrive = piece;
      piece.at = 1;
    }
    this.stir();
  }
  /** straight to the end of the ride */
  finish() {
    const r = this.riding;
    if (!r) return;
    this.riding = null;
    r.piece.at = 1;
    this.reading = 1.1;
    this.stir();
    r.done();
  }
  private stir() {
    this.stirred = true;
    this.h.redraw();
  }

  /** where each label lies in a window this size, in CSS px, with the camera square to the glass */
  spots(W: number, H: number) {
    const f = frame(W, H);
    const far = distance(H, f);
    const [mx, my] = [f.x + f.w / 2, f.y + f.h / 2];
    const at = (x: number, y: number, z: number) => {
      const k = far / (far - z);
      return [W / 2 + (mx + x * f.ppm - W / 2) * k, H / 2 + (my - y * f.ppm - H / 2) * k];
    };
    return this.pieces.slice(0, this.count).map(({ home }, i) => {
      const [x0, y0] = at(home.x - WIDE / 2, home.y + HIGH / 2, home.z);
      const [x1, y1] = at(home.x + WIDE / 2, i ? home.y + HIGH / 2 - STEP : home.y - HIGH / 2, home.z);
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    });
  }

  frame(now: number, dt: number) {
    let moved = this.stirred;
    this.stirred = false;
    const to = this.shown ? 1 : 0;
    if (this.out !== to) {
      this.out = Math.abs(to - this.out) < 0.004 ? to : this.out + (to - this.out) * (1 - Math.exp(-(to ? 7 : 11) * dt));
      moved = true;
      if (this.out === to) this.h.gl.shadowMap.needsUpdate = true;
    }
    if (!this.out && !moved) return false;
    const r = this.riding;
    if (r) {
      r.t += dt / RIDE;
      r.piece.at = Math.min(1, r.t);
      moved = true;
      if (r.t >= 1) {
        this.riding = null;
        this.reading = 1.1;
        r.done();
      }
    }
    for (const [i, p] of this.pieces.entries()) {
      if (p !== this.inDrive && p.at > 0) {
        p.at = this.h.calm ? 0 : Math.max(0, p.at - dt * 1.5);
        moved = true;
      }
      const up = i === this.hovered && p.at === 0 ? 1 : 0;
      if (p.up !== up) {
        p.up = this.h.calm || Math.abs(up - p.up) < 0.01 ? up : p.up + (up - p.up) * (1 - Math.exp(-16 * dt));
        moved = true;
      }
    }
    if (this.reading > 0) {
      this.reading -= dt;
      moved = true;
    }
    if (moved) this.settle(now);
    // one that came from beside the rack leaves for good once it's back out
    for (let i = this.pieces.length - 1; i >= this.count; i--) {
      const p = this.pieces[i];
      if (p !== this.inDrive && p.at === 0) {
        this.pieces.splice(i, 1);
        this.scrap(p);
      }
    }
    return moved;
  }

  private readonly m = new Matrix4();
  private settle(now = 0) {
    // it stands up from the desk rather than fading in
    const k = this.out;
    this.root.visible = k > 0.004;
    const { right, up } = axes(this.tube);
    const foot = this.tube.at.clone().addScaledVector(right, ASIDE).addScaledVector(up, (DESK - this.tube.at.y) / up.y);
    this.root.matrix.makeBasis(right, up, this.tube.out).setPosition(this.tube.at);
    if (k < 1) this.root.matrix.premultiply(this.m.makeTranslation(-foot.x, -foot.y, -foot.z)).premultiply(this.m.makeScale(1, k, 1)).premultiply(this.m.makeTranslation(foot.x, foot.y, foot.z));
    this.root.matrixWorldNeedsUpdate = true;

    for (const p of this.pieces) {
      const { mesh, home, at } = p;
      // up and out of the rack, over to the slot, and in
      const lift = span(at, 0, 0.3);
      const over = span(at, 0.16, 0.74);
      const push = span(at, 0.72, 1);
      const front = this.slot.z + HIGH / 2 + 0.03 - push * (HIGH - 0.006 + 0.03);
      mesh.position.set(
        home.x + (this.slot.x - home.x) * over,
        home.y + p.up * 0.006 + lift * 0.03 * (1 - over) + (this.slot.y + THICK / 2 - home.y) * over,
        home.z + p.up * 0.004 + lift * 0.1 * (1 - over) + (front - home.z) * over
      );
      mesh.quaternion.identity().slerp(this.flat, over);
      mesh.visible = at > 0 || p.home.x < ASIDE + 0.1;
    }
    this.lamp.visible = this.reading > 0 || !!this.inDrive;
    this.lamp.material.opacity = this.reading > 0 ? (Math.floor(now / 90) % 2 ? 1 : 0.15) : 0.5;
  }

  dispose() {
    this.pieces.forEach((p) => {
      p.face.map?.dispose();
      (p.mesh.material as Material[]).forEach((m) => m.dispose());
    });
    this.made.forEach((m) => m.dispose());
  }
}

/** what the glass shows while nobody looks at it straight: the machine reading a disk */
export function reading(title: string, line: string): Texture {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 480;
  const g = c.getContext("2d")!;
  g.fillStyle = "#12261f";
  g.fillRect(0, 0, 640, 480);
  g.fillStyle = "#ffc46b";
  g.fillRect(0, 0, 640, 42);
  g.fillStyle = "#12261f";
  g.textBaseline = "middle";
  g.font = "500 34px EmPixel, monospace";
  g.fillText("emOS", 20, 22);
  g.fillStyle = "#9beac0";
  g.font = "500 30px EmPixel, monospace";
  g.fillText(line, 40, 190, 560);
  g.fillStyle = "#e2f5e4";
  g.font = "500 48px EmPixel, monospace";
  g.fillText(title, 40, 246, 560);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = i < 9 ? "#ffc46b" : "#2c4f42";
    g.fillRect(40 + i * 40, 300, 32, 18);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
