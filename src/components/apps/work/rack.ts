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
} from "three";
import type { Fixture, Host } from "../../room/fixture";
import { axes, distance, frame, HELD, type Tube } from "./frame";

/**
 * Projects' disks: an oak rack of them beside the old computer, one behind
 * the other like cards in a tray, and the ride one takes into the drive.
 *
 * Everything is placed in the glass's own axes (right, up, towards you), so
 * the page can lay its buttons over the labels with plain sums (`spots`).
 */

export type Disk = { name: string; title: string; /** what it is, under the title */ line: string; /** and in a sentence, on the ruled lines */ about: string; colour: string };
/** the words on the two cards that stand among the disks */
export type Cards = { /** where the disk in the drive was */ taken: string; /** at the back, when there are more than it holds */ more: string };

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
/** seconds from the rack to the drive, and when in that the drive catches the disk */
const RIDE = 0.88;
const CATCH = 0.93;

const FACING = new Vector3(0, 0, 1);
const c01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const span = (t: number, a: number, b: number) => smooth(c01((t - a) / (b - a)));

/** how far in: slid most of the way, held a moment by the spring, then caught and dropped home */
const pushed = (t: number) => (t < 0.55 ? 0.86 * smooth(t / 0.55) : t < 0.68 ? 0.86 + (t - 0.55) * 0.2 : t < 0.8 ? 0.886 + 0.15 * span(t, 0.68, 0.8) : 1.036 - 0.036 * span(t, 0.8, 1));

type Card = { mesh: Mesh; face: MeshStandardMaterial; home: Vector3; draw: (g: Print) => void };
type Piece = Card & { disk: Disk; /** 0 in the rack, 1 in the drive */ at: number; up: number; /** the card in its place while it's away */ slip: Card | null; out: number };

/** something to print on: millimetres from the top left corner, letters on whole pixels */
type Print = {
  box(x: number, y: number, w: number, h: number, fill: string): void;
  pixel(text: string, x: number, y: number, wide: number, fill: string): void;
  type(text: string, x: number, y: number, wide: number, fill: string, lines?: number, lead?: number): void;
};
/**
 * A face printed at the size it's seen: one point of the picture to one of
 * the screen's (`k` in a millimetre, `ox` and `oy` where its corner falls
 * between two of them), or the pixel font would blur.
 */
type Grain = { k: number; ox: number; oy: number; ratio: number; /** points in one of the font's own */ n: number };
function print({ k, ox, oy, ratio, n: size }: Grain, draw: (p: Print) => void) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(WIDE * 1000 * k + 1);
  c.height = Math.ceil(HIGH * 1000 * k + 1);
  const g = c.getContext("2d")!;
  const typed = getComputedStyle(document.documentElement).getPropertyValue("--font-type").trim() || "Courier New";
  g.textBaseline = "alphabetic";
  const fit = (text: string, wide: number) => {
    if (g.measureText(text).width <= wide) return text;
    let t = text;
    while (t.length > 2 && g.measureText(t + "…").width > wide) t = t.slice(0, -1).trimEnd();
    return t + "…";
  };
  draw({
    box(x, y, w, h, fill) {
      g.fillStyle = fill;
      g.fillRect(Math.round(ox + x * k), Math.round(oy + y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    },
    // 11 to the em, whole; only the longest names go smaller than the others
    pixel(text, x, y, wide, fill) {
      let n = size;
      const least = 1.25 * ratio;
      const font = () => (g.font = `500 ${11 * n}px EmPixel, monospace`);
      for (font(); n > least && g.measureText(text).width > wide * k; font()) n = Math.max(least, n - (n > 2 ? 1 : 0.25));
      g.fillStyle = fill;
      g.fillText(fit(text, wide * k), Math.round(ox + x * k), Math.round(oy + y * k + n * 4));
    },
    type(text, x, y, wide, fill, lines = 1, lead = 0) {
      g.font = `400 ${Math.round(Math.max(13 * ratio, k * 5.6))}px ${typed}, monospace`;
      g.fillStyle = fill;
      const words = text.split(/\s+/);
      for (let i = 0; i < lines && words.length; i++) {
        let line = words.shift()!;
        while (words.length && (i === lines - 1 || g.measureText(`${line} ${words[0]}`).width <= wide * k)) line += ` ${words.shift()}`;
        g.fillText(fit(line, wide * k), Math.round(ox + x * k), Math.round(oy + (y + i * lead) * k));
      }
    },
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  t.repeat.set((k * 1000) / c.width, (k * 1000) / c.height);
  t.offset.set(((WIDE / 2) * 1000 * k + ox) / c.width, 1 - ((HIGH / 2) * 1000 * k + oy) / c.height);
  return t;
}

/** a disk's front: the label it was given, the shutter, the two holes */
const front = (d: Disk) => (p: Print) => {
  p.box(0, 0, 90, 94, d.colour);
  // the plastic round the label is a little deeper than the label
  p.box(5.4, 1.6, 79.2, 53, "#0002");
  p.box(6, 2, 78, 52, "#f8edd3");
  p.box(6, 14.6, 78, 1.1, d.colour);
  for (let y = 24.6; y < 44; y += 8) p.box(9, y, 72, 0.35, "#2e213040");
  // the shutter, with the window the head reads through
  p.box(20, 62, 48, 32, "#0003");
  p.box(21, 62.6, 46, 31.4, "#c9c6bd");
  p.box(21, 62.6, 46, 1, "#efece2");
  p.box(50, 67, 10, 24, d.colour);
  p.box(50, 67, 10, 24, "#0005");
  p.box(4, 85, 5, 5, "#1b1412");
  p.pixel(d.title, 8.6, 8.6, 73, "#2e2130");
  p.type(d.about, 9, 22.8, 72, "#43303a", 3, 8);
  p.type(d.line, 9, 50.6, 72, "#6a4c50");
};
/** a card of the same size, for what isn't a disk */
const card = (title: string, line: string, fill: string) => (p: Print) => {
  p.box(0, 0, 90, 94, "#8a5a24");
  p.box(0.5, 0.5, 89, 93, fill);
  p.pixel(title, 8.6, 8.6, 73, "#2e2130");
  p.box(6, 14.6, 78, 0.5, "#2e213060");
  p.type(line, 9, 22.8, 72, "#43303a");
};

export class Rack implements Fixture {
  private readonly root = new Group();
  private readonly pieces: Piece[] = [];
  private readonly body: BufferGeometry;
  private readonly made: { dispose(): void }[] = [];
  private readonly wood: MeshStandardMaterial;
  private readonly lamp: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private rest: Card | null = null;
  private cards: Cards = { taken: "", more: "" };
  private grain: Grain = { k: 5.34, ox: 0, oy: 0, ratio: 2, n: 4 };
  private readonly slot = new Vector3();
  private readonly flat = new Quaternion();
  private furniture: Group | null = null;
  private count = 0;

  /** 0 folded away, 1 on the desk */
  private out = 0;
  private shown = false;
  private inDrive: Piece | null = null;
  private riding: { piece: Piece; t: number; done: (() => void) | null } | null = null;
  private reading = 0;
  private raised = "";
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
  fill(disks: Disk[], cards: Cards) {
    const held = disks.slice(0, HELD);
    this.cards = cards;
    if (held.length === this.count && held.every((d, i) => this.pieces[i]?.disk.name === d.name && this.pieces[i].disk.title === d.title)) return;
    this.pieces.splice(0).forEach((p) => this.scrap(p));
    this.inDrive = this.riding = null;
    this.count = held.length;
    held.forEach((d, i) => this.make(d, this.place(i)));
    if (this.rest) this.drop(this.rest);
    this.rest = disks.length > HELD ? this.stand(card(cards.more, "", "#efe0bd"), "#cdb98c", this.place(HELD)) : null;
    this.build(Math.max(4, held.length + (this.rest ? 1 : 0)));
    this.settle();
  }
  private place = (i: number) => new Vector3(ASIDE, FOOT + HIGH / 2 + i * STEP, -i * DEEP);
  private stand(draw: Card["draw"], edge: string, home: Vector3): Card {
    const face = new MeshStandardMaterial({ map: print(this.grain, draw), roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.12 });
    face.emissiveMap = face.map;
    const side = new MeshStandardMaterial({ color: edge, roughness: 0.5 });
    side.color.multiplyScalar(0.72);
    const mesh = new Mesh(this.body, [face, side]);
    mesh.position.copy(home);
    mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    return { mesh, face, home, draw };
  }
  private make(disk: Disk, home: Vector3) {
    const p: Piece = { ...this.stand(front(disk), disk.colour, home), disk, at: 0, up: 0, slip: null, out: 0 };
    this.pieces.push(p);
    return p;
  }
  private drop(c: Card) {
    this.root.remove(c.mesh);
    c.face.map?.dispose();
    (c.mesh.material as Material[]).forEach((m) => m.dispose());
  }
  private scrap(p: Piece) {
    this.drop(p);
    if (p.slip) this.drop(p.slip);
  }

  /** the faces are printed for the size they have in this window */
  fit(W: number, H: number) {
    const f = frame(W, H);
    const far = distance(H, f);
    const ratio = this.h.gl.getPixelRatio();
    const spots = this.spots(W, H);
    // one size for the titles, that four in five of them fit
    const g = document.createElement("canvas").getContext("2d")!;
    g.font = "500 11px EmPixel, monospace";
    const long = this.pieces.map((p) => g.measureText(p.disk.title).width).sort((a, b) => a - b);
    const k = (f.ppm / 1000) * ratio;
    const n = Math.max(1, Math.ceil(1.5 * ratio), Math.min(Math.round((k * 8.6) / 11), Math.floor((70 * k) / (long[Math.floor(long.length * 0.8)] ?? 1))));
    const of = (z: number, s?: { x: number; y: number }): Grain => {
      const part = (v = 0) => (v * ratio) % 1;
      return { k: ((f.ppm * far) / (far - z) / 1000) * ratio, ox: part(s?.x), oy: part(s?.y), ratio, n };
    };
    this.grain = of(0);
    const again = (c: Card, g: Grain) => {
      c.face.map?.dispose();
      c.face.map = c.face.emissiveMap = print(g, c.draw);
    };
    this.pieces.forEach((p, i) => {
      const g = of(p.home.z, spots[i]);
      again(p, g);
      if (p.slip) again(p.slip, g);
    });
    if (this.rest) again(this.rest, of(this.rest.home.z, spots[this.count]));
    this.stir();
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
  /** the one being pointed at, here or in the city, stands up out of the others */
  raise(name: string) {
    if (name === this.raised) return;
    this.raised = name;
    this.stir();
  }

  /** a disk goes into the drive; resolves as the drive catches it, whatever happens on the way */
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
    if (r.done) this.reading = 0.8;
    this.stir();
    r.done?.();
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
    return [...this.pieces.slice(0, this.count), ...(this.rest ? [this.rest] : [])].map(({ home }, i) => {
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
      if (r.t >= CATCH && r.done) {
        const { done } = r;
        r.done = null;
        this.reading = 0.8;
        done();
      }
      if (r.t >= 1) this.riding = null;
    }
    for (const p of this.pieces) {
      if (p !== this.inDrive && p.at > 0) {
        p.at = this.h.calm ? 0 : Math.max(0, p.at - dt * 1.9);
        moved = true;
      }
      const gone = p === this.inDrive && p.at > 0.3 && p.home.x < ASIDE + 0.1 ? 1 : 0;
      if (p.out !== gone) {
        p.out = this.h.calm ? gone : gone ? Math.min(1, p.out + dt * 4) : Math.max(0, p.out - dt * 6);
        moved = true;
      }
      const up = p.disk.name === this.raised && p.at === 0 ? 1 : 0;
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
      const lift = span(at, 0, 0.26);
      const over = span(at, 0.13, 0.62);
      const push = at > 0.62 ? pushed((at - 0.62) / 0.38) : 0;
      const nose = this.slot.z + HIGH / 2 + 0.022 - push * (HIGH - 0.006 + 0.022);
      mesh.position.set(
        home.x + (this.slot.x - home.x) * over,
        home.y + p.up * 0.011 + lift * 0.03 * (1 - over) + (this.slot.y + THICK / 2 - home.y) * over,
        home.z + p.up * 0.004 + lift * 0.1 * (1 - over) + (nose - home.z) * over
      );
      // it swings a little behind the hand that carries it
      mesh.quaternion.setFromAxisAngle(FACING, Math.sin(Math.PI * over) * -0.16).slerp(this.flat, over);
      p.face.emissiveIntensity = 0.12 + p.up * 0.16;
      mesh.visible = at > 0 || p.home.x < ASIDE + 0.1;
      if (p.out > 0 && !p.slip) p.slip = this.stand(card(p.disk.title, this.cards.taken, "#ffc46b"), "#d99a3e", home);
      if (p.slip) {
        p.slip.mesh.visible = p.out > 0;
        p.slip.mesh.position.y = home.y - (1 - smooth(p.out)) * STEP;
        p.slip.face.emissiveIntensity = 0.34;
      }
    }
    this.lamp.visible = this.reading > 0 || (!!this.inDrive && this.inDrive.at >= CATCH);
    this.lamp.material.opacity = this.reading > 0 ? (Math.floor(now / 90) % 2 ? 1 : 0.15) : 0.5;
  }

  dispose() {
    this.pieces.forEach((p) => this.scrap(p));
    if (this.rest) this.drop(this.rest);
    this.made.forEach((m) => m.dispose());
  }
}

/**
 * What the glass shows while the camera is away from it: a cursor waiting
 * for a disk, then (`read`, 0 to 1) the machine going through it.
 */
export function readout(title: string, line: string) {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 480;
  const g = c.getContext("2d")!;
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  const read = (share: number) => {
    // (the tube makes everything brighter: these come out as the page's own colours)
    g.fillStyle = "#060f0c";
    g.fillRect(0, 0, 640, 480);
    g.fillStyle = "#f0a540";
    g.fillRect(0, 0, 640, 40);
    g.fillStyle = "#060f0c";
    g.textBaseline = "middle";
    g.font = "500 33px EmPixel, monospace";
    g.fillText("emOS", 20, 22);
    if (share < 0) {
      g.fillStyle = "#f0a540";
      g.fillRect(40, 176, 16, 28);
    } else {
      g.fillStyle = "#9beac0";
      g.fillText(line, 40, 190, 560);
      g.fillStyle = "#e2f5e4";
      g.font = "500 44px EmPixel, monospace";
      g.fillText(title, 40, 246, 560);
      for (let i = 0; i < BLOCKS; i++) {
        g.fillStyle = i < share * BLOCKS ? "#f0a540" : "#1b332a";
        g.fillRect(40 + i * 40, 300, 32, 18);
      }
    }
    texture.needsUpdate = true;
  };
  read(-1);
  return { texture, read };
}
export const BLOCKS = 14;
