import { DataTexture, NearestFilter, RedFormat, ShaderMaterial, UnsignedByteType, Vector3, type PerspectiveCamera } from "three";
import { clock, COLS, name, plain, reel, river, ROWS, song, type Dots, type Sky } from "./dots";
import { c01 } from "./ease";
import { lightDecl, type Shared } from "./surface";

/** from one disc to the next, in metres; where the face's top left corner is, and how far out it stands (scripts/room/room.py, board) */
const PITCH = 0.0255;
const LEFT = 1.95 - (COLS / 2) * PITCH;
const TOP = 2.03 + ROWS * PITCH;
const OUT = 0.0446;
/** seconds a disc takes to turn over */
const TURN = 0.17;
/** how fast a change runs across the board, in discs a second */
const SPREAD = 74;
/** how long the name stays before something else shows */
const REST = 15;

/** what the site knows that the board can show */
export type News = { /** "15:20" in Toulouse */ time: () => string; city: string; sky: Sky; temp: number | null; song: { title: string; artist: string } | null };
type Scene = "name" | "clock" | "river" | "song";

/** round discs that turn about a line from corner to corner, each drawn where the eye really meets it */
function face(shared: Shared, groups: number, dots: DataTexture) {
  const l = lightDecl(groups);
  return new ShaderMaterial({
    uniforms: { ...shared, uDots: { value: dots }, uOn: { value: 0 } },
    vertexShader: `${l.decl} varying vec3 vAt; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vAt = w.xyz; ${l.sum} gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vAt, vBaked; uniform sampler2D uDots; uniform float uOn;
      const float R = .435;
      float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
      void main(){
        vec2 p = vec2(vAt.x - ${LEFT.toFixed(4)}, ${TOP.toFixed(4)} - vAt.y)/${PITCH};
        vec2 id = clamp(floor(p), vec2(0.), vec2(${COLS - 1}., ${ROWS - 1}.));
        vec2 c = p - id - .5; c.y = -c.y;
        float px = max(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y))));
        vec3 ray = normalize(vAt - cameraPosition);
        float turn = (texelFetch(uDots, ivec2(id), 0).r*255. - 16.)/223.;
        // no two hang quite the same
        float odd = hash(id + 3.);
        float a = 3.14159*(1. - turn) + (odd - .5)*.13;
        vec3 n = vec3(sin(a)*.7071, sin(a)*.7071, cos(a));
        float slope = dot(n, ray);
        if (abs(slope) < .02) slope = .02;
        vec2 hit = c - ray.xy*(dot(n.xy, c)/slope);
        float far = length(vec3(hit, -dot(n.xy, c)/slope*ray.z));
        // a bite out of the rim lets the disc past its magnet
        float bite = length(vec3(hit, -dot(n.xy, c)/slope*ray.z) - vec3(-.7071, .7071, 0.)*R*1.02) - .085;
        float soft = px*max(1., .8/max(abs(slope), .25));
        float disc = clamp((min(R - far, bite))/soft + .5, 0., 1.);
        bool bright = slope < 0.;
        vec3 up = bright ? n : -n;

        // the tube over the board, close to its top edge; and the room, from in front and above
        vec3 tube = normalize(vec3(0., 2.92 - vAt.y, .16));
        const vec3 day = vec3(-.42, .37, .83);
        float lit = mix(clamp(dot(up, day)/day.z, 0., 1.7), clamp(dot(up, tube)/max(tube.z, .3), 0., 2.2), uOn*.8);
        vec3 paint = bright ? vec3(1.22, .74, -.012) : vec3(.0165, .0168, .0195);
        float worn = .93 + .14*hash(id*1.7 + 9.);
        vec3 col = paint*worn*lit*vBaked*1.25;
        vec3 mid = normalize(mix(day, tube, uOn) - ray);
        col += vBaked*pow(max(dot(up, mid), 0.), 46.)*(bright ? .10 : .075);
        // (matte, all of them: they catch the light, they don't give any)
        col /= 1. + .45*max(col.r - .6, 0.);
        // the rim catches a little more, and gives the disc its edge
        float rim = smoothstep(R - .07, R - .015, far)*smoothstep(.34, .12, px);
        float edge = dot(hit/max(far, .01), normalize(mix(vec2(-.6, .8), vec2(0., 1.), uOn)));
        col *= 1. - .16*rim + .34*rim*edge;
        col += vBaked*vec3(.05)*rim*max(edge, 0.);

        // behind it: a black well, darker where the disc keeps the light out
        vec2 wall = abs(c);
        float well = smoothstep(.5, .43, max(wall.x, wall.y));
        float shade = smoothstep(R + .13, R - .12, length(c - vec2(.04, -.1)))*abs(cos(a));
        vec3 back = vec3(.03, .029, .033)*vBaked*mix(.4, 1., well)*(1. - .88*shade);
        gl_FragColor = vec4(mix(back, col, disc), 1.); }`,
  });
}

/**
 * The board over the desk. It says who lives here, and now and then something
 * true about this moment: the time, the sky over the Garonne, the record that
 * is on. The name always comes back. Pressed, it shows the next thing; a
 * pointer that brushes over it turns the discs it touches.
 */
export class Board {
  readonly material: ShaderMaterial;
  private readonly texture: DataTexture;
  private readonly bytes = new Uint8Array(COLS * ROWS);
  /** the side each disc should be on, how far it is, how long it still waits, and how long a pointer keeps it turned */
  private want: Dots;
  private readonly at = new Float32Array(COLS * ROWS);
  private readonly wait = new Float32Array(COLS * ROWS);
  private readonly held = new Float32Array(COLS * ROWS);
  private busy = false;
  private scene: Scene = "name";
  private last: Scene = "name";
  private left = REST * 0.6;
  private since = 0;
  private step = -1;
  private up: number | null = 1;
  private news: News | null = null;

  constructor(
    shared: Shared,
    groups: number,
    private readonly calm: boolean
  ) {
    this.want = name(this.up);
    this.at.set(this.want);
    this.texture = new DataTexture(this.bytes, COLS, ROWS, RedFormat, UnsignedByteType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.texture.unpackAlignment = 1;
    this.write();
    this.material = face(shared, groups, this.texture);
  }

  /** what there is to show from now on */
  tell(n: News | null) {
    this.news = n;
    if (n && this.scene !== "name") this.show(this.picture(this.scene), null);
  }
  /** how high the sun is, in degrees */
  sun(elevation: number) {
    const up = elevation < -3 ? null : c01(elevation / 40);
    const other = (up == null) !== (this.up == null);
    this.up = up;
    if (!other || this.scene !== "name") return;
    this.show(name(up), null);
    // nobody has seen it yet: it starts right
    if (!this.news) {
      this.at.set(this.want);
      this.write();
    }
  }

  private scenes(): Scene[] {
    const s = this.news?.song;
    return this.news ? ["clock", "river", ...(s && plain(s.title).length > 1 ? (["song"] as const) : [])] : [];
  }
  private picture(s: Scene): Dots {
    const n = this.news;
    if (!n || s === "name") return name(this.up);
    if (s === "clock") return clock(n.time(), n.city, this.step % 2 !== 1);
    if (s === "river") return river(n.sky, this.up, n.temp, this.step);
    return n.song ? song(n.song.title, n.song.artist, this.step - 14, this.step) : name(this.up);
  }
  /** pictures a second */
  private get rate() {
    return { name: 0, clock: 1, river: 5, song: 10 }[this.scene];
  }
  private go(s: Scene, from: readonly [number, number] | null) {
    this.scene = s;
    if (s !== "name") this.last = s;
    this.since = 0;
    this.step = 0;
    const n = this.news?.song;
    this.left = s === "name" ? REST : s === "clock" ? 6 : s === "river" ? 9 : Math.min(16, 5 + (n ? reel(n.title, n.artist) / 10 : 0));
    this.show(this.picture(s), from ?? [0, ROWS / 2]);
  }
  /** what of it lies under a point of the window (−1 to 1 across it), in metres in the room; null beside it */
  under(camera: PerspectiveCamera, nx: number, ny: number): [number, number] | null {
    const eye = camera.position;
    const way = new Vector3(nx, ny, 0.5).unproject(camera).sub(eye);
    if (way.z >= 0) return null;
    const t = (OUT - eye.z) / way.z;
    const [x, y] = [eye.x + way.x * t, eye.y + way.y * t];
    return x < LEFT || x > LEFT + COLS * PITCH || y > TOP || y < TOP - ROWS * PITCH ? null : [x, y];
  }
  /** the next thing, from where it was pressed (metres in the room); true if there was one */
  press(x?: number, y?: number) {
    const all = this.scenes();
    if (!all.length) return false;
    const next = this.scene === "name" ? all[(all.indexOf(this.last) + 1) % all.length] : "name";
    this.held.fill(0);
    this.go(next, x == null || y == null ? null : [(x - LEFT) / PITCH, (TOP - y) / PITCH]);
    return true;
  }
  /** a pointer passes over it: the discs under it turn, and turn back */
  brush(x: number, y: number) {
    if (this.calm) return;
    const [i, j] = [(x - LEFT) / PITCH, (TOP - y) / PITCH];
    for (let q = Math.max(0, Math.floor(j - 3)); q <= Math.min(ROWS - 1, j + 3); q++)
      for (let p = Math.max(0, Math.floor(i - 3)); p <= Math.min(COLS - 1, i + 3); p++) if ((p + 0.5 - i) ** 2 + (q + 0.5 - j) ** 2 < 5.4) this.held[q * COLS + p] = 0.42;
    this.busy = true;
  }

  /** every disc that isn't on the right side yet; `from`: the change starts there and runs outwards */
  private show(d: Dots, from: readonly [number, number] | null) {
    for (let i = 0; i < d.length; i++) {
      if (d[i] === this.want[i]) continue;
      this.want[i] = d[i];
      const [x, y] = [i % COLS, Math.floor(i / COLS)];
      this.wait[i] = from ? Math.hypot(x - from[0], y - from[1]) / SPREAD + Math.random() * 0.09 : Math.random() * 0.05;
    }
    this.busy = true;
    if (this.calm) {
      this.at.set(this.want);
      this.write();
    }
  }

  /** `here`: the visitor is in the middle of the room and may look at it; says whether a disc moved */
  frame(dt: number, here: boolean): boolean {
    if (!here) {
      // whoever comes back finds the name
      if (this.scene !== "name") this.go("name", null);
      this.left = Math.max(this.left, 5);
    } else if (this.news) {
      this.since += dt;
      this.left -= dt;
      const all = this.scenes();
      // (asked for less movement: only a press changes it)
      if (this.left <= 0 && all.length && !(this.calm && this.scene === "name")) this.go(this.scene === "name" ? all[(all.indexOf(this.last) + 1) % all.length] : "name", null);
      else if (this.rate && !this.calm) {
        const step = Math.floor(this.since * this.rate);
        // (not before the last of its discs is there)
        if (step !== this.step && this.since > 1.1) {
          this.step = step;
          this.show(this.picture(this.scene), null);
        }
      }
    }
    if (!this.busy) return false;
    this.busy = false;
    const { at, wait, held, want } = this;
    for (let i = 0; i < at.length; i++) {
      if (held[i] > 0) {
        held[i] -= dt;
        this.busy = true;
      }
      const to = held[i] > 0 ? 1 - want[i] : want[i];
      if (at[i] === to) continue;
      this.busy = true;
      if (held[i] <= 0 && wait[i] > 0) {
        wait[i] -= dt;
        continue;
      }
      at[i] = to ? Math.min(1, at[i] + dt / TURN) : Math.max(0, at[i] - dt / TURN);
    }
    this.write();
    return true;
  }

  private write() {
    for (let i = 0; i < this.at.length; i++) {
      const [v, to] = [this.at[i], this.want[i]];
      const p = to ? v : 1 - v;
      // the magnet pulls harder as it gets nearer; then it knocks, and bounces back a touch
      const q = p >= 1 ? 1 : p < 0.72 ? (p / 0.72) ** 2 : 1 - 0.07 * Math.sin(((p - 0.72) / 0.28) * Math.PI);
      this.bytes[i] = 16 + Math.round((to ? q : 1 - q) * 223);
    }
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
    this.material.dispose();
  }
}
