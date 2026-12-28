import { Gather, type Stage } from "./gather";
import {
  AgXToneMapping,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  Material,
  Matrix4,
  Mesh,
  Object3D,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoBlending,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  Euler,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { hourAt, type Hour } from "./hours";
import { Written } from "./written";
import type { Fixture, Host } from "./fixture";
import { near } from "./near";
import { Still } from "./still";
import { breathe } from "./breathe";
import { Rehearsal, drained, oneByOne } from "./rehearse";
import { Machine, type Page } from "./machine";
import type { RoomFile } from "./load";
import { facing } from "../apps/work/frame";
import { Gait, round, type Perch, type Stand } from "./gait";
import { RUG, TOP } from "./rug";
import { dress, glass, LightMix, picture, pictured, pictures, surface, type Shared } from "./surface";
import { Motes, swing } from "./air";
import { Board } from "./board";
import { river, type River } from "./river";
import { spill } from "./spill";

/**
 * Elliot's room, running. Everything that moves in it lives here: the
 * camera, the light, the record, the globe and Poupie.
 */

export type Place = "home" | "work" | "blog" | "now" | "atlas" | "contact";
export type Lamp = "lantern" | "shelf" | "desk" | "board";
type Shot = { eye: [number, number, number]; look: [number, number, number]; fov: number; lean?: number; /** how far the eye opens up close to it */ gain?: number; /** never widened for a narrow window */ exact?: boolean; /** straight down at the floor */ down?: boolean };
/** the part of the window a place leaves free for its object, as fractions: left, top, right, bottom */
export type Clear = [number, number, number, number];

/** a book on the posts' shelf: its middle along it, in metres, its size next to the model's, and its cloth */
export type Shelved = { x: number; size: number; cloth: string };

/** where you stand for each app */
const SHOTS: Record<Place, Shot> = {
  home: { eye: [0.1, 1.72, 7.9], look: [0.02, 0.84, 0], fov: 38, lean: 1 },
  work: { eye: [1.99, 1.17, 1.5], look: [2.08, 1.08, 0.3], fov: 36, lean: 0.25, gain: 1.1 },
  blog: { eye: [-2.04, 1.62, 1.75], look: [-2.04, 1.56, 0.2], fov: 42, lean: 0.12, gain: 1.3 },
  now: { eye: [-0.7, 1.19, 1.38], look: [-2.5, 0.912, 1.38], fov: 33, lean: 0.12, gain: 2.1 },
  atlas: { eye: [1.35, 1.42, 4.0], look: [2.5, 0.8, 1.98], fov: 38, lean: 0.35, gain: 1.45 },
  contact: { eye: [1.0, 1.6, 1.9], look: [1.13, 1.1, 0.3], fov: 30, lean: 0, gain: 1.4 },
};

/**
 * A phone held upright is too narrow for the whole room, so it gets four
 * views of its own, side by side, and a swipe steps from one to the next.
 * They look high enough for the name to hang clear of the bar at the top.
 */
const STOPS: Shot[] = [
  { eye: [-1.6, 1.5, 6.2], look: [-2.3, 1.2, 0], fov: 40, lean: 0.4 },
  { eye: [-0.3, 1.5, 6.4], look: [-0.36, 1.17, 0], fov: 40, lean: 0.4 },
  // from the middle of the room, so the globe stays out of one and the name out of the other
  { eye: [0.05, 1.5, 6.3], look: [1.95, 1.17, 0], fov: 40, lean: 0.4 },
  { eye: [0.3, 1.5, 5.6], look: [3.95, 0.92, 0], fov: 40, lean: 0.4 },
];
/** from here you see the paper plane all the way out */
const LOOKOUT = new Vector3(0.42, 1.56, 4.7);
/** the view a phone starts on: the name, the desk and Poupie */
export const FIRST_STOP = 2;
export const LAST_STOP = STOPS.length - 1;
const upright = (a: number) => a < 1.15;

/** what can be opened, switched or petted: a box round each, in metres */
export const SPOTS = {
  blog: [-2.94, 1.08, 0, -1.6, 2.74, 0.36],
  work: [1.85, 0.78, 0.2, 2.36, 1.27, 0.78],
  contact: [0.86, 0.78, 0.15, 1.42, 1.34, 0.72],
  now: [-2.96, 0.64, 0.7, -2.46, 1.12, 2.0],
  atlas: [2.06, 0.3, 1.62, 2.88, 1.14, 2.4],
  poupie: [-0.16, 0.02, 2.24, 0.3, 0.5, 2.78],
  lantern: [-0.13, 2.28, 2.09, 0.29, 2.72, 2.51],
  board: [1.12, 2.02, 0, 2.78, 2.86, 0.06],
  window: [-0.98, 0.95, 0, 0.28, 2.4, 0],
  // the bare wall over the turntable, for the note (NOTE in now/places.ts)
  wall: [-2.99, 1.088, 1.515, -2.99, 1.392, 2.035],
} as const;
export type Spot = keyof typeof SPOTS;
/** what shines by itself, and isn't lit like the rest */
export type Shine = "dots" | "tube" | "lantern" | "lampglow" | "screen" | "view";
/** a thing the Terminal can call by its name */
export type Named = { spot?: Spot; parts?: readonly string[]; box?: readonly number[]; shines?: readonly Shine[] };

/** the lights out, for a film: a little blue from the window, and the shelves' and the desk's lamps turned low */
const DARK = { sky: new Vector3(0.028, 0.042, 0.1), flat: new Vector3(0.03, 0.036, 0.075), paint: new Color(0.075, 0.1, 0.36), exposure: 1.8 };
const LOW: Record<Lamp, number> = { lantern: 0, shelf: 0.34, desk: 0.42, board: 0 };
/** behind the words, when the room is written in code */
const CODED = new Color().setRGB(0.026, 0.054, 0.15, "srgb");
const UNLIT = new Color(0.0045, 0.0056, 0.0165);
const DUSK = new Vector3(0.36, 0.31, 0.25);
const LAMPS: Lamp[] = ["lantern", "shelf", "desk", "board"];
const LAMP_LEVEL: Record<Lamp, number> = { lantern: 0.48, shelf: 1.1, desk: 0.95, board: 0.8 };

/** a part that turns about its own pivot, written in room coordinates */
class Joint {
  readonly group = new Group();
  readonly turn = new Quaternion();
  readonly shift = new Vector3();
  readonly scale = new Vector3(1, 1, 1);
  private readonly back: Matrix4;
  private readonly m = new Matrix4();
  constructor(readonly pivot: Matrix4) {
    this.back = pivot.clone().invert();
    this.group.matrixAutoUpdate = false;
  }
  apply() {
    this.group.matrix.copy(this.pivot).multiply(this.m.compose(this.shift, this.turn, this.scale)).multiply(this.back);
    this.group.matrixWorldNeedsUpdate = true;
  }
}

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** a move that leaves at once and settles softly: nobody waits for it to start or to stop */
const glide = (t: number) => {
  const u = Math.max(0, t) ** 0.72;
  return u * u * (3 - 2 * u);
};
const c01 = (v: number) => Math.min(1, Math.max(0, v));
const toward = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt));

/** how far the arm swings in from its rest to the first groove, and from there to the last, in radians */
const ARM_IN = 0.72;
const ARM_OVER = 0.38;

/** Poupie naps a little further up the rug than where the model has her, clear of the Dock */
const NAP = -0.3;

/** how much of the paint each surface takes: the floor is a shade deeper, and so is the inside of the bookcase */
const COAT: Record<string, number> = { green: 1.25, greenin: 1.1 };

/** what it is all drawn with; `fast`: not on a machine without a graphics card of its own to do it */
export const pencil = (canvas: HTMLCanvasElement, fast: boolean) => new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, failIfMajorPerformanceCaveat: fast });

export class Room {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(37, 1.6, 0.05, 40);
  at: Place = "home";
  /** something has to be drawn even if nothing moves */
  stale = true;
  hour!: Hour;
  readonly lampOn: Record<Lamp, number> = { lantern: 0, shelf: 0, desk: 0, board: 0 };

  private readonly weights: Vector3[];
  private readonly mix: LightMix;
  private readonly shared: Shared;
  private readonly sun = new DirectionalLight(0xffffff, 1);
  private readonly parts = new Map<string, Mesh[]>();
  private readonly joints = new Map<string, Joint>();
  /** walls and ceiling, then the floor: what the hour, or what's going on in the room, paints */
  private readonly painted: MeshStandardMaterial[] = [];
  /** the colour on them now, and the one something in the room asked for */
  readonly paint = new Color();
  private readonly asked = new Color();
  /** the asked colour as far as the brush has got: one scene colour runs into the next */
  private readonly worked = new Color();
  private worn = 0;
  /** the sheers, drawn (1) while there is something to look at on the rug: at noon the sun falls right across it */
  private veil = 0;
  private wearing = false;
  private readonly halo: ReturnType<typeof spill>;
  private readonly glow: Record<"dots" | "tube" | "lantern" | "lampglow", ShaderMaterial>;
  /** the name over the desk, and what else it has to say */
  readonly board: Board;
  private readonly river: River;
  private readonly motes: Motes;
  /** the air at the open window: its own time, which stands still for whoever wants no movement, and the wind */
  private readonly air = { value: new Vector2(40, 0) };
  private readonly pane: ShaderMaterial;
  private readonly crt: ShaderMaterial;
  /** Mail: the typewriter, its sheet, and the plane the sheet turns into */
  readonly machine: Machine;
  private readonly fixtures = new Map<string, Fixture>();
  private readonly seats = new Map<Place, (W: number, H: number) => Partial<Shot>>();
  private readonly host: Host;
  private chase = 0;
  private back = 0;
  private readonly chased = new Vector3();
  /** called once each frame is drawn */
  private readonly after = new Set<() => void>();
  /** the page follows what was just drawn */
  tell() {
    this.after.forEach((run) => run());
  }
  private readonly pm: PMREMGenerator;
  private env: WebGLRenderTarget | null = null;
  private envDue = 0;
  /** nothing to reflect yet */
  private unlit = true;
  private exposure = 1;
  private gain = 1;

  private rt!: WebGLRenderTarget;
  private bloom: WebGLRenderTarget[] = [];
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly flatScene = new Scene();
  private readonly flatCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly down: ShaderMaterial;
  private readonly up: ShaderMaterial;
  private readonly finish: ShaderMaterial;

  private from: Shot = SHOTS.home;
  private to: Shot = SHOTS.home;
  private travel = 1;
  /** how far the way there swings out, up and back */
  private readonly bow = new Vector3(0, 0.12, 0);
  private lasts = 1.7;
  private readonly pointer = new Vector2();
  private readonly lean = new Vector2();
  /** which of a phone's views is in front, and anything between two of them */
  pan = FIRST_STOP;
  private panNow = FIRST_STOP;
  private W = 1;
  private H = 1;
  private readonly eye = new Vector3();
  private readonly look = new Vector3();

  // Poupie: up on four feet, or curled up on the rug
  private readonly awake = new Group();
  private readonly curled = new Group();
  private pose = 1;
  private upUntil = 0;
  private readonly gaze = new Vector2();
  private blink = 2;
  private wag = 0;
  private aloud = false;
  private twitch = 0;

  spinning = false;
  private spin = 0;

  constructor(
    readonly gl: WebGLRenderer,
    readonly file: RoomFile,
    layers: Texture[],
    private readonly o: { base: string; small: boolean; calm: boolean }
  ) {
    gl.outputColorSpace = "srgb";
    gl.toneMapping = AgXToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.info.autoReset = false;
    // (asking after each shader makes the page wait for it)
    gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";

    this.weights = file.groups.map(() => new Vector3());
    this.shared = {
      uWeight: { value: this.weights },
      uPeak: { value: file.groups.map((g) => file.vpeak[g]) },
      uBoxMin: { value: new Vector3(-3, 0, 0) },
      uBoxMax: { value: new Vector3(3, 3.05, 8.4) },
      uBoxAt: { value: new Vector3(0.2, 1.45, 3.4) },
      uMeanLight: { value: 0.2 },
      uTime: { value: 0 },
      uHot: { value: 0 },
      uHotMin: { value: new Vector3() },
      uHotMax: { value: new Vector3() },
      uReal: { value: 0 },
      uRealMin: { value: new Vector3() },
      uRealMax: { value: new Vector3() },
    };
    this.mix = new LightMix(layers, file.groups.map((g) => file.peak[g]), this.weights, o.small ? 1024 : 2048);
    this.pm = new PMREMGenerator(gl);

    // the sun: only what the window lets in
    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.setScalar(o.small ? 1536 : 3072);
    s.shadow.camera.left = s.shadow.camera.bottom = -4.4;
    s.shadow.camera.right = s.shadow.camera.top = 4.4;
    s.shadow.camera.near = 0.5;
    s.shadow.camera.far = 22;
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.012;
    s.shadow.radius = 2.2;
    s.target.position.set(0, 0.9, 3);
    this.scene.add(s, s.target);
    this.motes = new Motes(this.air, s, o.small ? 70 : 150);
    this.scene.add(this.motes);

    const glowing = (hot: [number, number, number], paper: boolean, body: [number, number, number] = [1, 1, 1]) =>
      new ShaderMaterial({
        uniforms: { uOn: { value: 1 }, uBody: { value: new Vector3(...body) }, uTint: { value: new Vector3(...hot) }, uDay: { value: new Vector3() }, uTime: this.shared.uTime },
        vertexShader: "varying vec3 vN, vV; varying float vY; void main(){ vec4 w = modelMatrix*vec4(position,1.); vN = normal; vV = cameraPosition - w.xyz; vY = position.y; gl_Position = projectionMatrix*viewMatrix*w; }",
        fragmentShader: paper
          ? `varying vec3 vN, vV; varying float vY; uniform vec3 uTint, uDay, uBody; uniform float uOn;
             void main(){ vec3 n = normalize(vN); float f = max(dot(n, normalize(vV)), 0.); float rib = .9 + .1*sin(vY*430.);
               // unlit it still lets the window through, and takes some of the floor's colour from below
               vec3 c = uDay * uBody * rib * (.46 + .5*max(dot(n, vec3(-.52,.12,-.6)) + .22, 0.) + .2*pow(1. - f, 2.) + vec3(.3,.15,.05)*max(-n.y + .15, 0.)) + uTint * uOn * (.35 + .95*pow(f, 1.4)) * rib; gl_FragColor = vec4(c, 1.); }`
          : `varying vec3 vN, vV; uniform vec3 uTint, uDay; uniform float uOn;
             void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.); vec3 off = vec3(.75,.6,.56)*uDay + pow(1.-f, 3.)*uDay;
               vec3 c = mix(off, uTint*5. + vec3(3.2,1.9,1.5)*pow(f, 2.2), uOn); gl_FragColor = vec4(c, 1.); }`,
      });
    this.board = new Board(this.shared, file.groups.length, o.calm);
    this.glow = { dots: this.board.material, tube: glowing([1.5, 1.15, 0.76], false), lantern: glowing([2.1, 1.3, 0.66], true, [1.12, 1.0, 0.83]), lampglow: glowing([3, 1.15, 0.42], true, [0.62, 0.13, 0.05]) };

    this.river = river(this.air, o.small);
    this.pane = this.river.material;

    this.crt = new ShaderMaterial({
      side: DoubleSide,
      uniforms: { uTex: { value: picture(`${process.env.ROOM_FILES ?? "/room/"}t-screen.webp`, { srgb: true }) }, uTime: this.shared.uTime, uDay: { value: 0 }, uUsed: { value: 0 }, uLift: { value: 1 } },
      vertexShader: "varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vN = normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }",
      fragmentShader: `uniform sampler2D uTex; uniform float uTime, uDay, uUsed, uLift; varying vec2 vUv; varying vec3 vN, vV;
        void main(){ vec3 c = texture2D(uTex, vUv).rgb*max(1. - uUsed, 0.); float line = .9 + .1*sin(vUv.y*3.14159*2.*192.);
          float y = fract(vUv.y + uTime*.11); float roll = smoothstep(0., .1, y)*(1. - smoothstep(.9, 1., y));
          vec2 q = vUv - .5; c = (c*1.5 + vec3(.012,.03,.026)*(uUsed > 1. ? .12 : uLift))*line*(.96 + .04*roll)*(1. - dot(q,q)*.7);
          // the window, faintly, across the bulge of the glass
          vec3 r = reflect(-normalize(vV), gl_FrontFacing ? normalize(vN) : -normalize(vN)); c += uDay*vec3(.7,.85,1.)*smoothstep(.55, 1., r.y*.6 - r.x*.8)*.03;
          gl_FragColor = vec4(c, 1.); }`,
    });
    this.furnish();
    this.host = {
      scene: this.scene,
      gl,
      camera: this.camera,
      file,
      shared: this.shared,
      light: this.mix.target.texture,
      calm: o.calm,
      small: o.small,
      part: (n) => this.parts.get(n) ?? [],
      joint: (n) => this.joint(n),
      redraw: () => this.redraw(),
    };
    this.machine = new Machine(this.host);

    // the dogs were lit without touching the floor: a soft shadow under each
    const soft = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec2 vUv; void main(){ float d = length(vUv - .5)*2.; gl_FragColor = vec4(.004, .002, .003, .9*pow(max(1. - d, 0.), .8)); }",
    });
    for (const [who, x, z, w, d, turn] of [
      [this.awake, 0.05, 2.46, 0.42, 0.62, -0.62],
      [this.curled, 0.77, 2.63, 0.62, 0.56, 0],
    ] as const) {
      const m = new Mesh(new PlaneGeometry(w, d), soft);
      m.rotation.set(-Math.PI / 2, 0, turn);
      m.position.set(x, 0.0145, z);
      m.renderOrder = 1;
      who.add(m);
      this.scene.add(who);
    }

    // nothing but the window lets the sun in: solid walls that only cast shadows
    const wall = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    for (const [x0, y0, z0, x1, y1, z1] of [
      [-3.6, 3.07, -0.4, 3.6, 3.5, 9],
      [-3.6, -0.2, -0.4, -3.03, 3.5, 9],
      [3.03, -0.2, -0.4, 3.6, 3.5, 9],
      [-3.6, -0.2, -0.3, -1.14, 3.5, -0.04],
      [0.44, -0.2, -0.3, 3.6, 3.5, -0.04],
      [-1.2, 2.54, -0.3, 0.5, 3.5, -0.04],
    ]) {
      const m = new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), wall);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      m.castShadow = true;
      this.scene.add(m);
    }

    this.halo = spill();
    this.scene.add(this.halo);

    // (named in the Terminal, they are left out of the code like everything else: written.ts)
    for (const m of [...Object.values(this.glow), this.crt, this.pane]) {
      m.uniforms.uSelf = { value: 0 };
      m.fragmentShader = `uniform float uSelf;\n${m.fragmentShader.replace(/}\s*$/, " gl_FragColor.a = 1. - uSelf; }")}`;
    }
    this.quad.frustumCulled = false;
    this.flatScene.add(this.quad);
    const pass = (uniforms: ShaderMaterial["uniforms"], fragmentShader: string) =>
      new ShaderMaterial({ uniforms, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending });
    this.down = pass(
      { uTex: { value: null }, uPx: { value: new Vector2() }, uFirst: { value: 0 } },
      `uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst; varying vec2 vUv;
       vec3 s(vec2 o){ vec3 c = min(texture2D(uTex, vUv + o*uPx).rgb, vec3(24.)); if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.1, 3.2, l); } return c; }
       void main(){ vec3 c = s(vec2(0.))*4. + s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.)); gl_FragColor = vec4(c/8., 1.); }`
    );
    this.up = pass(
      { uTex: { value: null }, uAdd: { value: null }, uPx: { value: new Vector2() } },
      `uniform sampler2D uTex, uAdd; uniform vec2 uPx; varying vec2 vUv;
       void main(){ vec2 p = uPx; vec3 c = texture2D(uTex, vUv+vec2(-2.,0.)*p).rgb + texture2D(uTex, vUv+vec2(2.,0.)*p).rgb + texture2D(uTex, vUv+vec2(0.,2.)*p).rgb + texture2D(uTex, vUv+vec2(0.,-2.)*p).rgb
         + 2.*(texture2D(uTex, vUv+vec2(-1.,1.)*p).rgb + texture2D(uTex, vUv+vec2(1.,1.)*p).rgb + texture2D(uTex, vUv+vec2(1.,-1.)*p).rgb + texture2D(uTex, vUv+vec2(-1.,-1.)*p).rgb);
         gl_FragColor = vec4(c/12.*.9 + texture2D(uAdd, vUv).rgb, 1.); }`
    );
    this.finish = pass(
      { uTex: { value: null }, uWas: { value: null }, uNew: { value: 1 }, uPx: { value: new Vector2() }, uSharp: { value: 0.3 }, uBloom: { value: null }, uSeed: { value: 0 }, uDeep: { value: 0.55 }, uAspect: { value: 1.6 }, uGlow: { value: this.o.small ? 0.19 : 0.16 } },
      `uniform sampler2D uTex, uWas, uBloom; uniform float uSeed, uDeep, uAspect, uGlow, uNew, uSharp; uniform vec2 uPx; varying vec2 vUv;
       // (as bright as the eye would find it: the sun would drown everything next to it)
       vec3 at(vec2 o){ vec3 c = max(texture2D(uTex, vUv + o*uPx).rgb, 0.); if (uNew < 1.) c = mix(max(texture2D(uWas, vUv + o*uPx).rgb, 0.), c, uNew); return c/(1. + max(c.r, max(c.g, c.b))); }
       vec3 crisp(){
         vec3 c = at(vec2(0.)), n = at(vec2(0., 1.)), s = at(vec2(0., -1.)), e = at(vec2(1., 0.)), w = at(vec2(-1., 0.));
         vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
         // each edge a little steeper, never past its own two sides by more than a trace
         vec3 r = clamp(c + (c - (n + s + e + w)*.25)*uSharp, lo - (hi - lo)*.08, hi + (hi - lo)*.08);
         r = clamp(r, 0., .995); return r/(1. - max(r.r, max(r.g, r.b)));
       }
       float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
       void main(){
         vec3 c = crisp() + texture2D(uBloom, vUv).rgb*uGlow;
         vec2 q = (vUv - .5)*vec2(min(uAspect, 1.4), 1.);
         c *= 1. - dot(q, q)*.42;
         gl_FragColor = vec4(c, 1.);
         #include <tonemapping_fragment>
         // a touch of the darkroom: deeper shadows, richer middle
         vec3 g = gl_FragColor.rgb; float l = dot(g, vec3(.2126,.7152,.0722));
         g = mix(vec3(l), g, 1.16); g = mix(g, g*g*(3.-2.*g), uDeep); gl_FragColor.rgb = max(g, 0.);
         #include <colorspace_fragment>
         gl_FragColor.rgb += (hash(gl_FragCoord.xy + uSeed) - .5)*.018;
       }`
    );
    this.finish.toneMapped = true;
    this.still = new Still(this.scene, o.small);
    this.rehearsal = new Rehearsal(gl, this.scene, [this.sun], o.small ? 2 : 4, (x) => !o.small || !!x.userData.big);
  }

  private readonly rehearsal: Rehearsal;
  private readonly still: Still;
  /** the old computer's glass: its lines run, and it has a screensaver */
  private readonly tubes: Mesh[] = [];
  /** who stays alive in front of the still picture */
  private get alive(): Object3D[] {
    const cloth = (this.parts.get("curtain") ?? []).filter((m) => (m.material as Material).name === "linen");
    return [this.awake, this.curled, ...this.tubes, ...(this.parts.get("board") ?? []).filter((m) => m.material === this.board.material), ...cloth, ...(this.parts.get("lantern") ?? []), this.motes, ...this.panes];
  }
  /** what is seen through the window, and the glass in front of it */
  private readonly panes: Mesh[] = [];
  /** the river runs too, but stays in the photograph: the edges of the balcony are mixed with it */
  private readonly views: Mesh[] = [];
  private get lights(): Object3D[] {
    return this.scene.children.filter((x) => "isLight" in x);
  }
  private restless = 0;
  private stirred = 0;
  /** as sharp on the way as it is standing still, or nearly */
  private brisk = false;
  /** where the eye was in the last picture */
  private eyed: number[] = [];
  /** the picture a photograph comes over */
  private under: WebGLRenderTarget | null = null;
  /** it is standing still, and getting finer or as fine as it goes: how fast that is says nothing about the machine */
  resting = false;
  /** so many ms for one whole picture here */
  slow(ms: number) {
    this.still.strips = Math.max(1, Math.min(10, Math.ceil(ms / 9)));
  }
  private readonly materials = new Map<string, Material>();
  /** Poupie as she isn't at this hour comes in after the room (scripts/room/lighten.py) */
  add(more: RoomFile) {
    this.furnish(more.parts);
    this.gl.shadowMap.needsUpdate = true;
    this.stale = true;
  }
  /** sharper pictures of the light have come: they fade in over the first ones */
  async sharpen(layers: Texture[], gone: () => boolean) {
    for (const t of layers) {
      await this.quiet();
      if (gone()) return;
      this.gl.initTexture(t);
    }
    this.mix.sharpen(layers, this.o.calm);
    this.relight();
    this.stale = true;
  }
  /** put every part where it belongs, with its material */
  private furnish(parts = this.file.parts) {
    const { file, o, materials } = this;
    const aniso = Math.min(this.gl.capabilities.getMaxAnisotropy(), o.small ? 4 : 8);
    const pane = glass();
    const parent = (node: string): Group | Scene => this.joint(node)?.group ?? this.scene;
    // (all of Poupie's joints, whichever of her is here)
    for (const n of ["dog", "doghead", "dogsleep"]) this.joint(n);
    for (const p of parts) {
      let m: Material;
      const key = `${p.mat}|${p.mapped}`;
      if (p.mat === "glass") m = pane;
      else if (p.mat === "view") m = this.pane;
      else if (p.mat === "screen") m = this.crt;
      else if (p.mat === "dots" || p.mat === "tube" || p.mat === "lantern" || p.mat === "lampglow") m = this.glow[p.mat];
      else {
        m = materials.get(key) ?? surface(file, p.mat, o.base, p.mapped, this.mix, this.shared, aniso, o.small, this.air);
        if (!materials.has(key) && ["wallpaint", "green", "greenin"].includes(p.mat)) {
          this.painted.push(m as MeshStandardMaterial);
        }
        materials.set(key, m);
      }
      // the coat hooks: bare, and only ever seen by very wide windows
      // (and the ball has a life of its own: ball.ts)
      if (p.node === "hooks" || p.node === "ball") continue;
      const mesh = new Mesh(p.geometry, m);
      mesh.name = `${p.node}/${p.mat}`;
      // (what a phone's reflections are made of: the walls, the floor, and whatever shines)
      mesh.userData.big = p.mapped || ["view", "screen", "tube", "lantern", "lampglow"].includes(p.mat);
      const lit = !["glass", "view", "dots", "tube", "lantern", "lampglow"].includes(p.mat);
      mesh.castShadow = lit;
      mesh.receiveShadow = lit;
      if (p.mat === "glass") {
        mesh.renderOrder = 5;
        this.panes.push(mesh);
      }
      if (p.mat === "view") this.views.push(mesh);
      if (p.mat === "screen") {
        this.measureTube(p.geometry);
        this.tubes.push(mesh);
      }
      if (p.mat.startsWith("cover")) this.evenLight(p.geometry);
      if (/^lp\d$/.test(p.mat)) this.sameLight(p.geometry);
      parent(p.node).add(mesh);
      if (/^(dog|doghead|tail|collar|ear[LR])$/.test(p.node) && !this.coat.includes(m as MeshStandardMaterial)) this.coat.push(m as MeshStandardMaterial);
      const list = this.parts.get(p.node) ?? [];
      list.push(mesh);
      this.parts.set(p.node, list);
    }
  }

  /** the bake can leave the edge of a cover in the dark: it borrows the light from the lit side */
  private evenLight(g: BufferGeometry) {
    const p = g.getAttribute("position");
    const l = g.getAttribute("uv1");
    if (!l) return;
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const right = Array.from({ length: p.count }, (_, i) => i).filter((i) => p.getX(i) > max.x - 0.002);
    for (let i = 0; i < p.count; i++) {
      const by = (p.getX(i) - min.x) / (max.x - min.x);
      if (by > 0.98) continue;
      const beside = right.reduce((a, b) => (Math.abs(p.getY(b) - p.getY(i)) < Math.abs(p.getY(a) - p.getY(i)) ? b : a));
      const keep = 0.3;
      l.setXY(i, l.getX(beside) + (l.getX(i) - l.getX(beside)) * keep, l.getY(beside) + (l.getY(i) - l.getY(beside)) * keep);
    }
  }

  /** the sleeves were lit leaning on each other, so what one hid of the next came out black: each takes its mean */
  private sameLight(g: BufferGeometry) {
    for (let k = 0, l; (l = g.getAttribute(`aLight${k}`)); k++)
      for (let c = 0; c < l.itemSize; c++) {
        const lit = Array.from({ length: l.count }, (_, i) => l.getComponent(i, c)).filter((v) => v > 0.004);
        const mean = lit.length ? lit.reduce((a, b) => a + b, 0) / lit.length : 0;
        for (let i = 0; i < l.count; i++) l.setComponent(i, c, mean);
      }
  }

  private joint(node: string): Joint | undefined {
    const have = this.joints.get(node);
    if (have) return have;
    const at = this.file.pivots.get(node);
    if (!at || node === "view" || node === "room") return;
    const j = new Joint(at);
    this.joints.set(node, j);
    const up = /^(ear|eye|lid)[LR]$/.test(node) ? "doghead" : node === "disc" || node === "arm" || node === "label" ? "turntable" : null;
    const home = /^(dog|doghead|tail|collar)$/.test(node) ? this.awake : node === "dogsleep" ? this.curled : this.scene;
    (up ? this.joint(up)!.group : home).add(j.group);
    j.apply();
    return j;
  }

  /** swap the picture on something: the screen, the letter, a cover */
  show(material: string, t: Texture) {
    this.scene.traverse((x) => {
      const m = (x as Mesh).material as MeshStandardMaterial | undefined;
      if (m?.name === material && "map" in m) pictured(m, t);
    });
    this.stale = true;
  }
  /** a note taped to the wall by the turntable, in the light that falls on that wall */
  private pinned: Mesh<PlaneGeometry, MeshStandardMaterial> | null = null;
  pin(t: Texture | null) {
    this.stale = true;
    if (this.pinned) this.pinned.visible = !!t;
    if (!t) return;
    if (this.pinned) {
      this.pinned.material.map?.dispose();
      this.pinned.material.map = t;
      return;
    }
    const [x, y0, z0, , y1, z1] = SPOTS.wall;
    const g = new PlaneGeometry(z1 - z0, y1 - y0, 6, 4);
    const turned = new Matrix4().makeRotationY(Math.PI / 2).setPosition(x, (y0 + y1) / 2, (z0 + z1) / 2);
    g.applyMatrix4(turned);
    // where each corner's light is on the room's light picture: behind it, on the wall
    const walls = near((this.parts.get("room") ?? []).filter((m) => m.geometry.hasAttribute("uv1")), new Box3(new Vector3(x - 0.3, y0 - 0.01, z0 - 0.01), new Vector3(x + 0.25, y1 + 0.01, z1 + 0.01)));
    const p = g.getAttribute("position");
    const uv = new Float32Array(p.count * 2);
    const ray = new Raycaster();
    for (let i = 0; i < p.count; i++) {
      ray.set(new Vector3().fromBufferAttribute(p, i).setX(x + 0.2), new Vector3(-1, 0, 0));
      const hit = ray.intersectObjects(walls, false).find((h) => h.uv1);
      if (!hit) return void g.dispose();
      hit.uv1!.toArray(uv, i * 2);
    }
    g.setAttribute("uv1", new BufferAttribute(uv, 2));
    const m = new MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0, alphaTest: 0.5, lightMap: this.mix.target.texture, lightMapIntensity: 0 });
    // the wall's light is warm from the plaster; the paper is not plaster
    m.color.setRGB(1.35, 1.5, 1.8);
    dress(m, this.shared, this.file.groups.length, { mapped: true, print: true });
    this.pinned = new Mesh(g, m);
    this.pinned.receiveShadow = true;
    this.scene.add(this.pinned);
  }
  /** what the old computer shows */
  screen(t: Texture): Texture {
    const was = this.crt.uniforms.uTex.value as Texture;
    this.crt.uniforms.uTex.value = t;
    this.stale = true;
    return was;
  }
  private abroad: Texture | null = null;
  /** another country in the window for as long as it takes; null: Toulouse */
  visit(t: Texture | null) {
    this.abroad = t;
    this.river.visit(t);
    this.stale = true;
  }

  /** `ratio`: how fine the picture is once it stands still; `share`: how much of that it has while things move */
  size(w: number, h: number, ratio: number, share = 1) {
    this.W = w;
    this.H = h;
    // (to the very point: half of one more, and the browser would stretch it all and blur it)
    this.gl.setDrawingBufferSize((Math.round(w * ratio) + 0.01) / ratio, (Math.round(h * ratio) + 0.01) / ratio, ratio);
    this.brisk = share > 0.68;
    this.under = null;
    // (a machine that draws a whole one in time needn't cut it up)
    if (this.brisk) this.still.strips = 1;
    this.still.size(this.gl.domElement.width, this.gl.domElement.height);
    const W = Math.round(w * ratio * share);
    const H = Math.round(h * ratio * share);
    this.rt?.dispose();
    this.bloom.forEach((b) => b.dispose());
    const opt = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: LinearSRGBColorSpace } as const;
    this.rt = new WebGLRenderTarget(W, H, { ...opt, samples: this.o.small ? 2 : 4 });
    // (a phone's glow starts at a quarter of the size: soft anyway, and a third of the work)
    this.bloom = (this.o.small ? [2, 3, 4, 5] : [1, 2, 3, 4, 5]).map((k) => new WebGLRenderTarget(Math.max(2, W >> k), Math.max(2, H >> k), { ...opt, depthBuffer: false }));
    this.camera.aspect = w / h;
    this.finish.uniforms.uAspect.value = w / h;
    this.lettering();
    this.stale = true;
  }

  /** the old computer's glass: its middle, and which way it faces */
  readonly tube = { at: new Vector3(2.1, 1.1, 0.62), out: new Vector3(0, 0, 1) };
  /** the page has moved off the glass: it shows its own picture again */
  private bared = false;
  bare(on: boolean) {
    this.bared = on;
    this.stale = true;
  }
  private measureTube(g: BufferGeometry) {
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const { at, out } = this.tube;
    at.set(0, 0, 0);
    out.set(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      at.add(new Vector3().fromBufferAttribute(p, i));
      out.add(new Vector3().fromBufferAttribute(n, i));
    }
    at.divideScalar(p.count);
    out.normalize();
    // the glass was modelled inside out; it faces the visitor all the same
    if (out.z < 0) out.negate();
  }

  /** something new for the room, made once and then kept; `name` finds it again */
  fix<F extends Fixture>(name: string, make: (h: Host) => F): F {
    const have = this.fixtures.get(name);
    if (have) return have as F;
    const f = make(this.host);
    this.fixtures.set(name, f);
    this.stale = true;
    return f;
  }
  /** something is late: dust gathers where it will be, until the function returned is called (gather.ts) */
  gather(stage: Stage) {
    return this.fix("gather", (h) => new Gather(h)).wait(stage);
  }
  /** gets what was put in the room since ready to be drawn, between the moves and a little at a time */
  async prepare() {
    if (!oneByOne()) await this.build();
    await this.rehearsal.run(this.camera, () => this.over, undefined, () => this.quiet());
  }
  private over = false;
  /** still behind its photo */
  unseen = true;
  /** all the shaders at once, away from the page: where the browser can */
  private build() {
    // (for the picture they will be drawn into: for another one, all of the room's would be built again, for nothing)
    this.gl.setRenderTarget(this.rt);
    const built = this.gl.compileAsync(this.scene, this.camera);
    this.gl.setRenderTarget(null);
    return built;
  }
  /** comes true once nothing is on its way anywhere: the time for whatever would hold a picture up */
  async quiet() {
    // (before it is shown for the first time, nothing is)
    while (!this.unseen && (this.busy || this.fading || this.gait.busy)) await new Promise((f) => window.setTimeout(f, 60));
  }
  /**
   * An app says where the camera stands while it's open, in a window of this
   * size. Asked again whenever the window changes; call `seat` again to move
   * within the place (in so many seconds), and the function returned to give
   * the place back.
   */
  seat(p: Place, where: (W: number, H: number) => Partial<Shot>, lasts = 0.8) {
    if (this.at === p && this.travel > 0) this.depart(SHOTS[p], lasts);
    this.seats.set(p, where);
    this.stale = true;
    return () => {
      if (this.seats.get(p) !== where) return;
      // back to the usual spot on foot, not in a jump
      if (this.at === p && this.travel > 0) this.depart(SHOTS[p], 0.9);
      this.seats.delete(p);
    };
  }

  /** a shot, opened up or panned so the room fits this window */
  private frameShot(s: Shot): Shot {
    const a = this.W / this.H;
    if (s.exact) return s;
    for (const [p, where] of this.seats) if (s === SHOTS[p]) return { ...s, ...where(this.W, this.H) };
    if (s === SHOTS.work) return { ...s, ...facing(this.tube, this.W, this.H) };
    if (s === SHOTS.contact) return { ...s, ...this.machine.shot(this.W, this.H) };
    const home = s === SHOTS.home;
    // keep at least this much of the scene across
    const across = home ? 1.5 : 1.15;
    if (a >= across) return s;
    if (s === SHOTS.now) s = { ...s, eye: [s.eye[0], s.eye[1], 1.48], look: [s.look[0], s.look[1], 1.48] };
    if (!home) {
      const half = Math.tan((s.fov * Math.PI) / 360) * across;
      return { ...s, fov: Math.min(62, (Math.atan(half / a) * 360) / Math.PI) };
    }
    const n = Math.min(LAST_STOP, Math.max(0, this.panNow));
    const i = Math.min(LAST_STOP - 1, Math.floor(n));
    const [p, q, k] = [STOPS[i], STOPS[i + 1], n - i];
    const l = (u: number[], v: number[]) => u.map((x, j) => x + (v[j] - x) * k) as [number, number, number];
    // tall enough for the wall, and wide enough for the name on it
    const fov = (Math.atan(Math.max(4.2, 2.16 / a) / 2 / 6.3) * 360) / Math.PI;
    return { eye: l(p.eye, q.eye), look: l(p.look, q.look), fov, lean: 0.4 };
  }

  go(p: Place, now = false) {
    if (p === this.at) return;
    this.wake = 1;
    const was = this.at;
    this.at = p;
    this.depart(SHOTS[p], 0);
    // from one object to another you step back and over the furniture; a longer way takes a little longer
    const [s, e] = [this.frameShot(this.from).eye, this.frameShot(this.to).eye];
    const inside = was !== "home" && p !== "home";
    this.bow.set(0, inside ? 0.26 : 0.1, inside ? Math.max(0, 3.4 - (s[2] + e[2]) / 2) * 0.5 : 0);
    this.lasts = Math.min(1.35, 0.82 + Math.hypot(e[0] - s[0], e[1] - s[1], e[2] - s[2]) * 0.09);
    this.travel = now || this.o.calm ? 1 : 0;
    this.stale = true;
    this.foretell();
  }
  /** set off for a shot from wherever the camera is this instant, even halfway to another */
  private depart(to: Shot, lasts: number) {
    const resting = this.travel >= 1 && this.chase === 0 && this.back === 0;
    this.from =
      resting && lasts === 0
        ? this.to
        : { eye: this.eye.toArray(), look: this.look.toArray(), fov: this.camera.fov, gain: this.gain, lean: this.leaning, exact: true };
    this.to = to;
    this.chase = this.back = 0;
    if (lasts === 0) return;
    this.bow.set(0, 0, 0);
    this.lasts = lasts;
    this.travel = this.o.calm || this.unseen ? 1 : 0;
  }
  private leaning = 0.4;
  /** 0 while a fault has the lights out, 1 once the hour's light is back */
  private wake = 1;
  /** seconds since the rug lay flat and Poupie left it, or -1 */
  private landing = -1;
  /**
   * The first look at the room: straight down at the rug, `share` of the
   * window wide, just as Poupie unrolled it. Then you come down into the
   * room, and she hops to her place.
   */
  arrive(share: number) {
    if (this.o.calm || this.at !== "home") return;
    // from under the ceiling, whatever the window's shape
    const high = 2.7;
    const fov = (Math.atan(RUG.w / share / (this.W / this.H) / 2 / high) * 360) / Math.PI;
    this.from = { eye: [RUG.x, high, RUG.z + 0.02], look: [RUG.x, 0, RUG.z], fov, lean: 0, exact: true, down: true };
    this.to = SHOTS.home;
    this.travel = 0;
    this.bow.set(0, 0, 0);
    this.lasts = 1.9;
    this.landing = 0;
    this.gait.stand(null);
    this.pose = 1;
    this.upUntil = 4;
    this.stale = true;
  }
  /** her hop from the edge of the rug to her place, on a phone too */
  private land(dt: number, home: Stand): Perch | null {
    if (this.landing < 0) return null;
    this.landing += dt;
    const t = this.landing;
    const k = c01((t - 0.36) / 0.62);
    const after = t - 0.98;
    if (after > 0.7 || this.at !== "home") {
      this.landing = -1;
      return null;
    }
    const { x, z } = home;
    const from = { x: RUG.x + 0.98, z: RUG.z + 0.22 };
    return {
      x: from.x + (x - from.x) * smooth(k),
      y: TOP + 0.42 * 4 * k * (1 - k),
      z: from.z + (z - from.z) * smooth(k),
      turn: -0.9 * (1 - smooth(k)),
      squash: after > 0 ? 1 - 0.18 * Math.exp(-after * 11) * Math.cos(after * 22) : 1 + 0.06 * Math.sin(k * Math.PI),
    };
  }
  get calm() {
    return this.o.calm;
  }
  get moving() {
    return this.travel < 1;
  }
  /** pictures should be coming one after the other just now */
  get busy() {
    return this.travel < 1 || this.machine.busy;
  }

  /** where Mail's sheet lies on the screen */
  page(): Page {
    return this.machine.page(this.W, this.H);
  }
  /** the letter of the typewriter's key at a point of the window */
  keyAt(x: number, y: number) {
    const p = new Vector3((x / this.W) * 2 - 1, 1 - (y / this.H) * 2, 0.5).unproject(this.camera);
    return this.machine.keyAt(this.camera.position, p.sub(this.camera.position).normalize());
  }
  /** the camera stands where Mail wants it */
  /** nearly back at the machine: time to bring the next sheet in */
  get arriving() {
    return this.at === "contact" && this.travel >= 1 && this.chase < 0.45 && this.back < 0.45;
  }
  get seated() {
    return this.at === "contact" && this.travel >= 1 && this.chase === 0 && this.back === 0;
  }

  /** where the object should sit while its app covers the rest of the window */
  clear: Clear = [0, 0, 1, 1];
  private readonly off = new Vector2();

  /** the part of the window that's free just now */
  free(c: Clear) {
    this.clear = c;
    this.stale = true;
  }
  /** a phone's view: 0 to LAST_STOP, or between two */
  swing(to: number) {
    this.pan = to;
    this.stale = true;
  }
  /** the record turns; `aloud`: the visitor hears it, and so does Poupie */
  play(on: boolean, aloud = false) {
    this.spinning = on;
    if (on) this.groove ??= 0;
    this.aloud = aloud;
    this.stale = true;
  }
  /** something the page lays over the room has moved: draw, and once more after that */
  redraw() {
    this.stale = true;
    this.again = true;
  }
  private again = false;
  /** `run` after every frame; the function returned stops it */
  onFrame(run: () => void) {
    // (several at once: between two places, one is still leaving while the other lays itself out)
    this.after.add(run);
    run();
    return () => void this.after.delete(run);
  }
  /** warm light on what the pointer is over */
  private hot: Spot | null = null;
  hover(s: Spot | null) {
    if (s === this.hot) return;
    this.hot = s;
    if (s) {
      const b = SPOTS[s];
      this.shared.uHotMin.value.set(b[0], b[1], b[2]);
      this.shared.uHotMax.value.set(b[3], b[4], b[5]);
    }
    this.stale = true;
  }

  point(x: number, y: number) {
    this.pointer.set(x, y);
  }

  private sway = 0;

  private last = 0;
  light(ms: number) {
    this.last = ms;
    const was = this.hour?.paint;
    const h = (this.hour = hourAt(ms));
    if (was && Math.abs(was.r - h.paint.r) + Math.abs(was.g - h.paint.g) + Math.abs(was.b - h.paint.b) > 0.15) this.foretell();
    this.board.sun(h.elevation);
    this.river.light(h);
    this.sun.color.copy(h.direct);
    this.sun.intensity = 1;
    this.sun.position.copy(this.sun.target.position).addScaledVector(h.toward, 11);
    // (it stays there at night, black: one light less, and every shader in the room would have to be built again)
    this.gl.shadowMap.needsUpdate = true;
    this.relight();
  }

  /** a lamp by hand; null gives it back to the hour */
  private readonly hand: Partial<Record<Lamp, boolean>> = {};
  toggle(l: Lamp, on = !(this.hand[l] ?? this.auto(l) > 0.5)) {
    this.hand[l] = on;
    this.stale = true;
    return on;
  }
  isOn(l: Lamp) {
    return this.goal(l) > 0.5;
  }
  private auto(l: Lamp) {
    // the strip over the posts comes on for whoever walks up to the bookcase
    if (l === "shelf" && this.at === "blog") return 1;
    return this.hour.evening;
  }
  private goal(l: Lamp) {
    if (this.dimmed) return LOW[l];
    if (this.fault) return l === "board" ? this.lampOn.board : 0;
    const h = this.hand[l];
    return h == null ? this.auto(l) : h ? 1 : 0;
  }

  /** how far the visitor is at the bookcase, where the evening is lifted enough to see into the shelves */
  private browsing = 0;
  /** and how far at the turntable: by day only what bounces off the wood gets there, so the window's own light is helped along */
  private tuned = 0;
  /** what goes on in the room paints it in a colour of its own; null gives it back to the sky */
  dye(c: Color | null) {
    if (c) {
      this.asked.copy(c);
      if (!this.wearing && this.worn === 0) this.worked.copy(c);
    }
    this.wearing = !!c;
    this.stale = true;
    this.foretell();
  }
  /** the lights go out; what's shown in the dark lends the room its colour, `c`. null: back to the hour */
  dim(c: Color | null) {
    this.dimmed = !!c;
    if (c) this.film.copy(c);
    this.stale = true;
    this.foretell();
  }
  private dimmed = false;
  /** what Poupie is made of */
  private readonly coat: MeshStandardMaterial[] = [];
  private dark = 0;
  private readonly film = new Color();
  /** the colour on the room so far: one picture's runs into the next */
  private readonly cast = new Color(0, 0, 0);
  private relight() {
    const { file, hour: h, weights, paint } = this;
    const out = smooth(this.dark);
    const up = smooth(this.wake);
    paint.copy(h.paint).lerp(this.worked, smooth(this.worn)).lerp(DARK.paint, out);
    // (what's on the screen is to be read: less contrast in the dark)
    this.finish.uniforms.uDeep.value = 0.55 - 0.21 * out;
    for (const m of this.painted) m.color.copy(paint).multiplyScalar(COAT[m.name] ?? 1);
    // painted walls throw their colour back at everything else
    const lum = 0.3 * paint.r + 0.55 * paint.g + 0.15 * paint.b;
    const cast = (w: Vector3, k: number) => w.set(w.x * (1 + (paint.r / lum - 1) * k), w.y * (1 + (paint.g / lum - 1) * k), w.z * (1 + (paint.b / lum - 1) * k));
    file.groups.forEach((g, i) => {
      const w = weights[i];
      if (g === "sky" || g === "flat" || g === "sun") {
        w.copy(h.weight[g]).multiplyScalar(up);
        if (g === "flat") w.addScaledVector(DUSK, this.browsing * h.evening * up);
        if (g === "sky") w.addScaledVector(h.weight.sky, this.tuned * (1 - h.evening) * 3 * up);
        w.lerp(g === "sun" ? new Vector3() : DARK[g], out);
        if (g === "flat") w.add(new Vector3(this.cast.r, this.cast.g, this.cast.b).multiplyScalar(0.2 * out));
        cast(w, 0.24 * (1 - out));
      } else w.setScalar(this.lampOn[g as Lamp] * LAMP_LEVEL[g as Lamp] * (g === "board" ? 1 : up));
    });
    const day = h.weight.flat.clone().multiplyScalar(0.5).addScaledVector(h.weight.sky, 0.32).multiplyScalar(up * (1 - 0.86 * out));
    this.sun.color.copy(h.direct).multiplyScalar(up * (1 - 0.62 * smooth(this.veil)) * (1 - out));
    for (const m of Object.values(this.glow)) m.uniforms.uDay?.value.copy(day);
    this.glow.dots.uniforms.uOn.value = this.glow.tube.uniforms.uOn.value = this.lampOn.board;
    this.glow.lantern.uniforms.uOn.value = this.lampOn.lantern * up;
    this.glow.lampglow.uniforms.uOn.value = this.lampOn.shelf * up;
    this.halo.material.uniforms.uOn.value = this.lampOn.desk * up;
    this.pane.uniforms.uGain.value = h.view * up * (1 - 0.9 * out);
    this.crt.uniforms.uDay.value = h.weight.flat.x * (1 - out);
    // the lamp and the name on the wall would hang right in the picture: the one goes up, the other out of sight
    this.raised = out * 1.1;
    swing(this.parts.get("lantern") ?? [], this.air.value.x, this.air.value.y, this.raised);
    for (const m of this.parts.get("board") ?? []) m.visible = out < 0.6 && !m.userData.away;
    // and Poupie sits in the light of the film
    for (const m of this.coat) m.color.setScalar(1 + 1.9 * out);
    this.exposure = (1.9 + (h.exposure - 1.9) * up) * (1 + 0.24 * this.tuned * (1 - h.evening));
    this.exposure += (DARK.exposure - this.exposure) * out;
    const mean = up * (1 - 0.8 * out) * (0.16 * h.weight.sky.y + 0.3 * h.weight.flat.y + 0.03 * h.weight.sun.y + 0.12 * this.lampOn.lantern + 0.04 * (this.lampOn.shelf + this.lampOn.desk)) + 0.02 * this.lampOn.board;
    this.shared.uMeanLight.value = mean;
    this.machine?.bright(1.3 - 0.12 * h.evening);
    this.mixDue = true;
    // Reflections cost hundreds of draws, and that would be felt as a jolt at the end
    // of every move. They are only made again for another hour or a lamp switched by
    // hand; what an app does to the light just dims them.
    const sign = `${Math.round(h.exposure * 12)} ${Math.round(h.view * 12)} ${LAMPS.map((l) => +(this.hand[l] ?? (h.evening > 0.5))).join("")}`;
    const more = mean / Math.max(0.01, this.lit.mean);
    if (this.wake >= 1 && this.dark === 0 && sign !== this.lit.sign) this.envDue = 1;
    this.scene.environmentIntensity = this.unlit ? 1 : Math.min(this.lit.sign ? 2 : 8, more);
    // (made with the lights out they'll do until the lights are on again)
    this.lit.next = { mean, sign: this.dark > 0 ? "" : sign };
    this.stale = true;
  }
  private mixDue = true;
  private odd = false;
  /** the light the reflections were made in: how much of it there was, and which */
  private lit: { mean: number; sign: string; next?: { mean: number; sign: string } } = { mean: 1, sign: "" };

  private reflect() {
    const old = this.env;
    const dusty = this.motes.visible;
    this.motes.visible = false;
    // on a phone the small things, which nobody could find in a reflection, are left out of it
    const out: Object3D[] = [];
    if (this.o.small)
      this.scene.traverse((x) => {
        if (!(x as Mesh).isMesh || x.userData.big || !x.layers.isEnabled(0)) return;
        out.push(x);
        x.layers.disable(0);
      });
    this.env = this.pm.fromScene(this.scene, 0, 0.05, 30, { size: this.o.small ? 128 : 256, position: this.shared.uBoxAt.value });
    this.motes.visible = dusty;
    for (const x of out) x.layers.enable(0);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 1;
    if (this.lit.next) this.lit = this.lit.next;
    old?.dispose();
  }

  /**
   * The turntable: the arm swings over to where the song is and the record
   * turns while it plays. It stops with the music, the needle where it was.
   */
  private arm = 0;
  private drop = 1;
  private groove: number | null = null;
  /** where in the song the needle is, 0 to 1; null: nothing on, the arm on its rest */
  needle(at: number | null) {
    if (at === this.groove) return;
    this.groove = at;
    this.nudged = true;
  }
  /** something small has moved: a picture, but the floor is the same */
  private nudged = false;
  /** the receiver, this many times taller than the model's; the turntable stands on it */
  receiver(tall: number) {
    const amp = this.joints.get("amp");
    const table = this.joints.get("turntable");
    if (!amp || !table || amp.scale.y === tall) return;
    amp.scale.y = tall;
    table.shift.y = ((tall - 1) * 0.15) / 1.12;
    amp.apply();
    table.apply();
    this.gl.shadowMap.needsUpdate = true;
    this.stale = true;
  }
  /** true while the arm moves; a record that only turns asks for half as many pictures */
  private deck(dt: number) {
    this.drop = Math.min(1, this.drop + dt / 1.25);
    const on = this.groove != null && this.drop >= 1;
    const to = on ? ARM_IN + ARM_OVER * this.groove! : 0;
    const was = this.arm;
    this.arm = Math.abs(to - was) < 0.0004 ? to : toward(was, to, 3.2, dt);
    const swings = this.arm !== was;
    const lands = Math.abs(to - this.arm) < 0.02 && on;
    if (this.spinning && (lands || !on)) this.spin += 3.49 * dt;
    if (swings) {
      const arm = this.joints.get("arm");
      arm?.turn.setFromEuler(new Euler(0, -this.arm, 0));
      // up on its way over the record, down at the groove
      arm?.shift.set(0, 0.014 * c01(Math.abs(to - this.arm) * 12), 0);
      arm?.apply();
    }
    if (this.spinning)
      for (const n of ["disc", "label"]) {
        const j = this.joints.get(n);
        j?.turn.setFromEuler(new Euler(0, -this.spin, 0));
        j?.apply();
      }
    return swings || this.drop < 1;
  }
  /** the posts' books: how far each leans out of the row, and the row itself */
  private readonly books = [0, 0, 0];
  private row: readonly Shelved[] = [];
  private laid = false;
  private pulled: number | null = null;
  private away: number | null = null;
  /** which books stand on the posts' shelf, left to right; the others leave it */
  shelve(row: readonly Shelved[]) {
    this.row = row;
    this.laid = false;
    row.forEach((b, i) => this.bind(i, b.cloth));
    this.gl.shadowMap.needsUpdate = true;
    this.stale = true;
  }
  /** a book leans out of the row */
  pull(slot: number | null) {
    this.pulled = slot;
    this.stale = true;
  }
  /** a book is in the visitor's hands (the page draws it there), so it isn't on the shelf; null puts it back */
  lend(slot: number | null) {
    this.away = slot;
    this.laid = false;
    this.stale = true;
  }
  /** the boards of book `i` in another cloth; its pages stay as they are */
  private bind(i: number, cloth: string) {
    const c = new Color(cloth);
    for (const m of this.parts.get(`post${i}`) ?? []) {
      const paint = m.geometry.getAttribute("aColor") as BufferAttribute | undefined;
      if (!paint) continue;
      // the pages are the pale part
      const boards: number[] = (m.userData.boards ??= Array.from({ length: paint.count }, (_, v) => v).filter((v) => paint.getZ(v) < 0.6));
      // (surface.ts squares these)
      for (const v of boards) paint.setXYZ(v, Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b));
      paint.needsUpdate = true;
    }
  }
  private shelf(dt: number) {
    let moved = false;
    this.books.forEach((was, i) => {
      const to = this.pulled === i ? 1 : 0;
      const v = this.o.calm || Math.abs(to - was) < 0.005 ? to : toward(was, to, 11, dt);
      const j = this.joint(`post${i}`);
      if (!j || (v === was && this.laid)) return;
      moved ||= v !== was;
      this.books[i] = v;
      const at = this.row[i];
      // (a pivot carries the size its model was made at)
      const e = j.pivot.elements;
      j.shift.set(at ? (at.x - e[12]) / e[0] : 0, v * 0.011, v * 0.1);
      j.scale.setScalar(at && this.away !== i ? at.size : 0.0001);
      j.apply();
    });
    this.laid = true;
    return moved;
  }
  /** another record goes on: the arm waits on its rest until it's there (the page brings it over) */
  swap() {
    if (this.o.calm) return;
    this.drop = 0;
    this.stale = true;
  }

  /** asleep at night, unless someone says hello */
  perch: Perch | null = null;
  /** how dark it is out, 0 to 1 */
  get evening() {
    return this.hour?.evening ?? 0;
  }
  private get tired() {
    // (until the other Poupie is here, she stays as she is)
    if (!this.parts.has("dog")) return true;
    if (!this.parts.has("dogsleep")) return false;
    return !this.perch && this.landing < 0 && this.hour.elevation < -8 && this.upUntil <= 0;
  }
  /** curled up, or only just getting to her feet: nothing may come up from under her yet */
  get asleep() {
    return this.pose < 1 || !this.parts.has("dog");
  }
  /** wakes her for something; asked again and again until she is up */
  rouse() {
    // (without movement, one picture of her counts for ten seconds)
    this.upUntil = Math.max(this.upUntil, this.o.calm ? 12 : 2);
    this.rousing = true;
  }
  private rousing = false;
  private readonly gait = new Gait();
  /** something that is worth more than a pointer: her ball */
  eyeing: Vector3 | null = null;
  /** where she belongs when nothing goes on */
  get place(): Stand {
    return this.spots()[0];
  }
  /** the rug is something else now */
  get elsewhere() {
    return this.bared || this.fault;
  }
  /** where Poupie is this very moment, on her way or not */
  get stands(): Stand {
    return this.gait.at ?? this.spots()[0];
  }
  /** her place on the rug, and where she naps; on a phone she waits by the desk, where the first view looks */
  private spots(): [Stand, Stand] {
    const by = upright(this.W / this.H) ? 1.42 : 0;
    // (and a little further off, clear of the Dock)
    const off = by ? 0.24 : 0;
    const e = this.joints.get("dog")?.pivot.elements;
    const rest = { y: 0.012, turn: 0, squash: 1, size: 1 };
    return [
      { x: (e?.[12] ?? 0.1) + by, z: (e?.[14] ?? 2.5) - off, ...rest },
      { x: 0.77 + by * 0.34, z: 2.68 + NAP - off, ...rest },
    ];
  }
  /** called away: for a moment she stays where she was let go of, in case it's to somewhere else */
  private lost = 0;
  private left: Perch | null = null;
  private poupie(now: number, dt: number) {
    const j = (n: string) => this.joints.get(n);
    const head = j("doghead");
    const body = j("dog");
    if (!head || !body) return;
    this.upUntil -= dt;
    const [home, nap] = this.spots();
    const { gait } = this;
    const tired = this.tired;
    const was = this.pose;
    if (!gait.at) {
      gait.stand(tired ? nap : home);
      if (this.landing < 0) this.pose = tired ? 0 : 1;
    }
    if (this.perch) this.lost = 0.12;
    else this.lost -= dt;
    const on = this.perch ?? this.land(dt, home) ?? (this.lost > 0 ? this.left : null);
    this.left = on;
    // tired, she goes to where she naps first, and only then curls up; and that is where she gets up again
    const to = tired && (was < 1 || (!gait.busy && Math.hypot(gait.at!.x - nap.x, gait.at!.z - nap.z) < 0.02)) ? 0 : 1;
    // (at night only the sleeping one is here at first: she takes no step before she can get up)
    const alone = !this.parts.has("dog");
    this.pose = this.o.calm || alone ? +!tired : was + Math.sign(to - was) * Math.min(Math.abs(to - was), dt * 2.8);
    if (alone) gait.stand(nap);
    else if (this.o.calm) gait.stand(on ? { size: 1, ...on } : tired ? nap : home);
    else if (this.pose > 0.72) gait.step(on ? { size: 1, ...on } : tired ? nap : home, dt);
    const at = gait.at!;
    // she stretches out of one pose into a crouch of the other, both as high at that moment
    const up = this.pose * 2 - 1;
    this.awake.visible = up >= 0;
    this.curled.visible = up < 0;
    const rise = up >= 1 ? 1 : to ? 1 - (1 - up) ** 3 * Math.cos(up * 7) : smooth(Math.max(0, up));
    {
      const e = body.pivot.elements;
      const g = this.awake;
      const k = (0.5 + 0.5 * rise) * at.squash;
      const wide = Math.min(1.22, 1 + (1 - k) * 0.6);
      g.rotation.y = at.turn;
      g.scale.set(wide, k, wide).multiplyScalar(at.size);
      const p = new Vector3(e[12], 0.012, e[14]).multiply(g.scale).applyEuler(g.rotation);
      g.position.set(at.x - p.x, at.y - p.y, at.z - p.z);
      g.updateMatrixWorld();
    }
    const by = home.x;
    const curl = this.curled;
    curl.scale.set(1, (1 + 0.22 * smooth(c01(this.pose * 2))) * (1 + Math.sin(now * 0.0014) * 0.018), 1);
    curl.position.set(nap.x - 0.77, 0.012 * (1 - curl.scale.y), NAP);
    // (the shadows draw the whole room once more: on a phone they can be a picture or two behind her)
    if (gait.busy && (!this.o.small || ++this.paces % 3 === 0)) this.gl.shadowMap.needsUpdate = true;
    if (this.walked && !gait.busy) this.gl.shadowMap.needsUpdate = true;
    this.walked = gait.busy;
    if (was !== this.pose || this.by !== by) {
      this.gl.shadowMap.needsUpdate = true;
      this.by = by;
    }
    if (!this.awake.visible) return;
    // look where the visitor points, or at the visitor
    const eyes = new Vector3().setFromMatrixPosition(head.pivot).applyMatrix4(this.awake.matrixWorld);
    const see = new Vector3(this.pointer.x, this.pointer.y, 0.6).unproject(this.camera);
    see.sub(this.camera.position).normalize().multiplyScalar(eyes.distanceTo(this.camera.position) * 0.55).add(this.camera.position);
    // what lights up is worth a look
    if (this.hot && !on) {
      const b = SPOTS[this.hot];
      see.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2 + 1.2);
    }
    if (this.eyeing) see.copy(this.eyeing);
    // a paper plane is worth more than a pointer
    if (this.machine.airborne) {
      see.copy(this.machine.planeAt);
      this.wag = Math.max(this.wag, 0.8);
    }
    const d = see.sub(eyes).applyMatrix4(new Matrix4().extractRotation(this.awake.matrixWorld.clone().multiply(head.pivot)).invert()).normalize();
    const yaw = Math.max(-1, Math.min(1, Math.atan2(d.x, d.z)));
    const pitch = Math.max(-0.1, Math.min(0.12, -Math.asin(Math.max(-1, Math.min(1, d.y)))));
    // (one angle that isn't a number, and her head would be gone for good)
    if (!Number.isFinite(this.gaze.x + this.gaze.y)) this.gaze.set(0, 0);
    if (!Number.isFinite(yaw + pitch)) return;
    // (never so far that only the back of the head shows)
    this.gaze.x = toward(this.gaze.x, Math.max(-1.25, Math.min(1.25, Math.max(-0.9 - round(at.turn), Math.min(0.9 - round(at.turn), yaw)))), 5, dt);
    this.gaze.y = toward(this.gaze.y, pitch, 5, dt);
    const breath = Math.sin(now * 0.0026);
    // now and then the head tips to one side, the way dogs ask what you said
    const ask = smooth(c01(Math.sin(now * 0.00041) * 6 - 4.6)) * 0.09;
    head.turn.setFromEuler(new Euler(this.gaze.y, this.gaze.x, this.gaze.x * -0.03 + ask + this.wag * Math.sin(now * 0.004) * 0.05, "YXZ"));
    head.shift.set(0, breath * 0.0014, 0);
    head.apply();
    body.scale.set(1 + breath * 0.008, 1 + breath * 0.003, 1);
    body.apply();
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.5 + Math.random() * 4.5;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0;
    this.twitch = Math.max(0, this.twitch - dt * 3);
    if (Math.random() < dt * 0.12) this.twitch = 1;
    for (const side of ["L", "R"] as const) {
      const eye = j(`eye${side}`);
      eye?.scale.set(1 + shut * 0.15, Math.max(0.1, 1 - shut), 1);
      eye?.apply();
      const ear = j(`ear${side}`);
      const s = side === "L" ? -1 : 1;
      ear?.turn.setFromEuler(new Euler(0, 0, s * (ask * 0.6 + this.wag * 0.1 * (1 + Math.sin(now * 0.02)) + (side === "R" ? this.twitch * Math.sin(now * 0.03) * 0.2 : 0))));
      ear?.apply();
    }
    this.wag = Math.max(this.aloud ? 0.45 : 0, this.wag - dt * 0.35);
    // up in the air, it swings from side to side
    const tail = j("tail");
    tail?.turn.setFromEuler(new Euler(0, 0, Math.sin(now * (this.wag > 0.02 ? 0.024 : 0.005)) * (0.14 + this.wag * 0.5)));
    tail?.apply();
  }
  private by: number | null = null;
  private paces = 0;
  private walked = false;
  /** someone said hello to the dog */
  pet() {
    this.wag = 1;
    this.upUntil = 24;
    this.stale = true;
  }

  private fault = false;
  /** a power cut: no lamp works, the hour's light barely gets in, and the sign gives off `glow`; over, the light comes back */
  short(on: boolean, glow = 0) {
    if (this.fault !== on) this.wake = on ? 0.25 : this.o.calm ? 1 : this.wake;
    this.fault = on;
    this.lampOn.board = glow;
    this.relight();
  }

  frame(now: number, dt: number) {
    // (behind the photo everything is where it's going at once: what comes into view is what the photo shows)
    const calm = this.o.calm || this.unseen;
    if (!this.hour) return false;
    // what moved this time; nothing did: nothing is drawn, and the phone stays cool
    let moved = this.stale || this.nudged || (this.wake < 1 && !this.fault) || this.travel < 1;
    const settle = (v: number, to: number, rate: number, near = 0.001) => {
      if (v === to) return v;
      moved = true;
      return calm || Math.abs(to - v) < near ? to : toward(v, to, rate, dt);
    };
    // lamps warm up
    let changed = false;
    for (const l of LAMPS) {
      const to = this.goal(l);
      const v = this.lampOn[l];
      if (Math.abs(to - v) > 0.002) {
        this.lampOn[l] = calm ? to : toward(v, to, 7, dt);
        if (Math.abs(to - this.lampOn[l]) <= 0.004) this.lampOn[l] = to;
        changed = true;
      }
    }
    const browsing = this.at === "blog" ? 1 : 0;
    if (this.browsing !== browsing) {
      const v = toward(this.browsing, browsing, 4, dt);
      this.browsing = calm || Math.abs(browsing - v) < 0.004 ? browsing : v;
      changed = true;
    }
    const tuned = this.at === "now" ? 1 : 0;
    if (this.tuned !== tuned) {
      const v = toward(this.tuned, tuned, 4, dt);
      this.tuned = calm || Math.abs(tuned - v) < 0.004 ? tuned : v;
      changed = true;
    }
    if (this.dark !== +this.dimmed) {
      const to = +this.dimmed;
      this.dark = calm ? to : this.dark + Math.sign(to - this.dark) * Math.min(Math.abs(to - this.dark), dt / 0.75);
      changed = true;
    }
    if (this.dimmed && !this.cast.equals(this.film)) {
      const { cast: w, film: to } = this;
      w.lerp(to, calm ? 1 : 1 - Math.exp(-6 * dt));
      if (Math.abs(w.r - to.r) + Math.abs(w.g - to.g) + Math.abs(w.b - to.b) < 0.004) w.copy(to);
      changed = true;
    }
    if (this.veil !== +this.bared) {
      const to = +this.bared;
      this.veil = calm ? to : this.veil + Math.sign(to - this.veil) * Math.min(Math.abs(to - this.veil), dt / 0.7);
      changed = true;
    }
    if (this.worn !== +this.wearing) {
      const to = +this.wearing;
      this.worn = calm ? to : this.worn + Math.sign(to - this.worn) * Math.min(Math.abs(to - this.worn), dt / 0.9);
      changed = true;
    }
    if (this.wearing && !this.worked.equals(this.asked)) {
      const { worked: w, asked: to } = this;
      w.lerp(to, calm ? 1 : 1 - Math.exp(-5 * dt));
      if (Math.abs(w.r - to.r) + Math.abs(w.g - to.g) + Math.abs(w.b - to.b) < 0.004) w.copy(to);
      changed = true;
    }
    if (this.wake < 1 && !this.fault) {
      this.wake = Math.min(1, this.wake + dt / 2.7);
      changed = true;
    }
    if (this.mix.fade(dt)) changed = true;
    if (changed) {
      this.relight();
      moved = true;
    }
    this.fading = changed;
    this.shared.uTime.value = now / 1000;
    if (!calm) {
      const air = this.air.value;
      air.x += Math.min(dt, 0.1);
      air.y = Math.min(1, air.y + dt / 3);
      swing(this.parts.get("lantern") ?? [], air.x, air.y, this.raised);
      this.dust = toward(this.dust, this.at === "home" && !this.dimmed && this.wake >= 1 ? 1 : 0, 1.6, dt);
      this.motes.light(this.dust * 0.28, this.rt.height);
    } else this.motes.visible = false;

    // (still, until the drawn rug has given way to this one)
    if (this.travel < 1 && !(this.from.down && this.landing >= 0 && this.landing < 0.24)) this.travel = Math.min(1, this.travel + dt / this.lasts);
    this.panNow = settle(this.panNow, this.pan, 11);
    this.lean.x = calm ? 0 : settle(this.lean.x, this.pointer.x, 4);
    this.lean.y = calm ? 0 : settle(this.lean.y, this.pointer.y, 4);
    const k = glide(this.travel);
    const a = this.frameShot(this.from);
    const b = this.frameShot(this.to);
    const cam = this.camera;
    const lean = this.leaning = (a.lean ?? 0.4) + ((b.lean ?? 0.4) - (a.lean ?? 0.4)) * k;
    this.gain = (a.gain ?? 1) + ((b.gain ?? 1) - (a.gain ?? 1)) * k;
    this.eye.fromArray(a.eye).lerp(new Vector3(...b.eye), k);
    // the head turns first, the feet follow
    this.look.fromArray(a.look).lerp(new Vector3(...b.look), glide(Math.min(1, this.travel * 1.12)));
    // looking straight down there is no ahead: hold the heading, or the floor would spin
    if (this.from.down && this.travel < 1) {
      const ahead = Math.atan2(b.look[0] - b.eye[0], b.eye[2] - b.look[2]) * k;
      this.look.x = this.eye.x + (this.eye.z - this.look.z) * Math.tan(ahead);
    }
    // a letter on its way: the eye steps back and goes with it
    if (this.machine.frame(now, dt)) moved = true;
    for (const f of this.fixtures.values()) if (f.frame(now, dt)) moved = true;
    const turned = this.board.frame(dt, this.at === "home" && this.travel >= 1 && !this.dimmed && !this.fault && !this.elsewhere && !this.written?.on && !!this.rect("board"));
    const rewriting = !!this.written?.move(dt, !!calm);
    if (rewriting) moved = this.again = true;
    const flying = this.machine.airborne;
    const wide = this.machine.wide ? 1 : 0;
    // (the ends of these are eased: under 0.03 the eye is there to the pixel, and the letter can be written on)
    this.back = Math.abs(wide - this.back) < (wide ? 0.002 : 0.03) ? wide : toward(this.back, wide, 6.5, dt);
    if (this.back > 0) {
      moved = true;
      const s = this.machine.aside(this.W, this.H);
      this.eye.lerp(s.eye, smooth(this.back));
      this.look.lerp(s.look, smooth(this.back));
    }
    if (flying && this.chase === 0) this.chased.copy(this.look);
    this.chase = Math.abs((flying ? 1 : 0) - this.chase) < (flying ? 0.002 : 0.03) ? (flying ? 1 : 0) : toward(this.chase, flying ? 1 : 0, flying ? 4.4 : 7, dt);
    if (this.chase > 0) {
      moved = true;
      if (flying) this.chased.lerp(this.machine.planeAt, 1 - Math.exp(-8 * dt));
      const c = smooth(this.chase);
      this.eye.lerp(LOOKOUT, c);
      this.look.lerp(this.chased, c);
    }
    // the way there bows, like a step rather than a zoom
    this.eye.addScaledVector(this.bow, Math.sin(k * Math.PI));
    cam.position.copy(this.eye).add(new Vector3(this.lean.x * 0.34 * lean, this.lean.y * 0.13 * lean, 0));
    // without a pointer to lean with, nothing would say this isn't a picture: at home the eye is never quite still
    if (this.o.small && !calm) {
      // (after a while it is, and the picture gets as fine as it goes)
      if (this.travel < 1 || this.panNow !== this.pan || this.pointer.lengthSq() > 0) this.stirred = now;
      this.sway = toward(this.sway, this.at === "home" && now - this.stirred < 6000 ? 1 : 0, 0.9, dt);
      if (this.sway > 0.01) {
        moved = true;
        cam.position.x += Math.sin(now * 0.00052) * 0.085 * this.sway;
        cam.position.y += Math.sin(now * 0.00037 + 1) * 0.035 * this.sway;
      }
    }
    cam.fov = a.fov + (b.fov - a.fov) * k;
    cam.fov += (Math.min(62, upright(this.W / this.H) ? 58 : 42) - cam.fov) * smooth(this.chase);
    // slide the picture so the object lands in the part of the window left clear
    const c = this.clear;
    const ox = ((c[0] + c[2]) / 2 - 0.5) * this.W;
    const oy = ((c[1] + c[3]) / 2 - 0.5) * this.H;
    if (calm || this.travel >= 1 && this.off.lengthSq() === 0) this.off.set(ox, oy);
    else this.off.set(settle(this.off.x, ox, 6, 0.3), settle(this.off.y, oy, 6, 0.3));
    if (Math.abs(this.off.x) + Math.abs(this.off.y) > 0.5) cam.setViewOffset(this.W, this.H, -this.off.x, -this.off.y, this.W, this.H);
    else cam.clearViewOffset();
    cam.lookAt(this.look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    // the armchair makes way for whoever wants to see the records
    const make = this.at === "now" && !this.bared ? smooth(c01(this.travel * 1.9)) : this.from === SHOTS.now && !this.bared ? 1 - smooth(c01(this.travel * 1.6 - 0.6)) : 0;
    const aside = make * 1.9;
    if (aside !== this.aside) {
      this.aside = aside;
      for (const m of this.parts.get("prop.mid_century_lounge_chair") ?? []) m.position.x = aside;
    }

    if (this.shelf(dt)) moved = true;

    // Projects takes over the old computer's screen once the camera is there
    this.crt.uniforms.uUsed.value = this.fault ? 2 : this.at === "work" && this.W >= 1024 && !this.bared ? smooth(Math.min(1, Math.max(0, this.travel * 4 - 2.6))) : 0;
    // what it shows of its own then is as dark as the page it stands in for
    this.crt.uniforms.uLift.value = this.bared ? 0.3 : 1;
    const heat = this.shared.uHot;
    heat.value = settle(heat.value, this.hot ? 1 : 0, 10);

    // Poupie and the globe never quite keep still: half as many pictures do for them
    let ambient = this.at === "home" || !!this.perch || (this.at === "blog" && !this.bared);
    if (this.rousing || this.gait.busy || (this.pose > 0 && this.pose < 1) || this.lost > 0) ambient = moved = true;
    if (calm && this.rousing) this.stale = true;
    this.rousing = false;
    if (!calm && (ambient || this.travel < 1 || this.tagged !== this.at)) {
      // (coming straight to an app, there is no way there during which they would go)
      this.tagged = this.at;
      this.poupie(now, dt);
    } else if (calm && (this.stale || this.perch)) {
      this.poupie(0, 10);
    }
    if (this.deck(calm ? 10 : dt) && this.at === "now") moved = true;
    else if (this.spinning && this.at === "now") ambient = !calm;
    if (this.envDue && !this.fading && this.travel >= 1) moved = true;
    let rising = false;
    // nothing moves but her: the picture becomes a photograph, a little finer each time
    const { still } = this;
    this.resting = !moved && !changed && !this.envDue && !this.mixDue && this.wake >= 1 && !this.written?.on && !this.unseen;
    if (!this.resting) {
      still.reset();
      this.restless = now;
    } else if (!still.ready) {
      if (now - this.restless > 90 || calm) {
        still.step(this.gl, this.camera, this.alive, (m, to) => this.pass(m, to));
        this.stale = calm;
        // (she goes on in between, in the pictures that are due)
        if (!turned && (calm || !(ambient && now - this.drawn > 30))) return false;
      }
    } else if (still.shown < 1) {
      still.shown = calm ? 1 : Math.min(1, still.shown + dt / 0.28);
      rising = true;
    }
    if (!moved && !rising && !turned && !(ambient && now - this.drawn > 30)) return false;
    // While the eye stands still, 30 pictures a second do for what plays in front of it;
    // the way somewhere has them all.
    if (moved && !calm && now - this.drawn < 30 && this.travel >= 1 && this.panNow === this.pan && Math.abs(this.lean.x - this.pointer.x) + Math.abs(this.lean.y - this.pointer.y) < 0.02 && !this.machine.busy && !this.chase && !this.back && !rewriting && !this.gait.busy) {
      this.nudged = true;
      return false;
    }
    this.nudged = false;
    this.drawn = now;
    this.draw();
    if (changed || this.stale || this.travel < 1) this.toned = false;
    // (measured once everything has come to rest: until then what was foretold holds)
    if (!this.toned && this.travel >= 1 && this.wake >= 1 && !changed && (calm || now - this.asking > 140)) {
      this.asking = now;
      this.toned = true;
      this.tone();
    } else if (!this.toned) this.again = true;
    // reflections still to come: with nothing moving, ask for one more frame
    this.stale = this.again || (calm && this.envDue > 0);
    this.again = false;
    return true;
  }
  private toned = false;
  private asking = 0;
  /** the floor's colour in each place the eye has rested, and how much light there was */
  private readonly floors = new Map<Place, { floor: Color; mean: number }>();
  /**
   * Setting off, the page is told at once what colour the floor will have
   * where it's going, and turns to it in one go (globals.css): following the
   * light picture by picture, it would get there in a dozen visible steps.
   */
  private foretell() {
    if (!this.onFloor || !this.hour || this.fault) return;
    const plain = this.plain();
    if (plain) return this.onFloor(plain);
    const mean = this.shared.uMeanLight.value as number;
    const seen = this.floors.get(this.at);
    this.onFloor(seen ? seen.floor.clone().multiplyScalar(mean / seen.mean) : this.wood());
  }
  /** the boards at this hour, the same brown whatever the walls wear */
  private wood() {
    const e = this.hour.elevation;
    return new Color(0.058, 0.0127, 0.003).lerp(new Color(0.158, 0.019, 0.0015), c01((e + 10) / 10)).lerp(new Color(0.14, 0.05, 0.02), c01(e / 14));
  }
  /** where the paint alone says it better than what is seen of the floor */
  private plain(): Color | null {
    if (this.inCode) return CODED;
    // with the lights out it's the same dark whatever is being shown
    if (this.dimmed) return UNLIT;
    const paint = this.wearing ? this.asked : this.hour.paint;
    // in front of the bookcase there are things all over
    // (a warm light takes the blue out of a warm wall)
    if (this.at === "blog") {
      const c = paint.clone().multiplyScalar(0.62);
      return c.r > c.b ? c.setRGB(c.r, c.g * 0.92, c.b * 0.7) : c;
    }
    // upright, the rug lies right under the Dock: the boards around it
    if (upright(this.W / this.H) && this.at === "home") return this.wood();
    return null;
  }
  /** told the colour of the picture where the page writes on it and where the Dock stands, as it was just drawn */
  onFloor: ((c: Color) => void) | null = null;
  private tone() {
    if (!this.onFloor) return;
    const plain = this.plain();
    if (plain) return this.onFloor(plain);
    const gl = this.gl.getContext() as WebGL2RenderingContext;
    const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    const tall = w / h < 1.15;
    // a few short rows where the words are, and one where the Dock is; most of what's in them is floor
    const rows: number[][] = this.bared ? (tall ? [[0.05, 0.36], [0.05, 0.27], [0.05, 0.18]] : [[0.03, 0.4], [0.03, 0.31], [0.03, 0.22]]) : [[0.04, 0.05], [0.72, 0.05], [0.04, 0.1]];
    const n = 48;
    const span = Math.min(w, n + Math.round(2 * (tall ? 0.3 : 0.08) * w));
    // one stretch per row, fetched without making the page wait for the graphics card
    // (a wait of several pictures in Safari): the answer comes a moment later
    const asked = ++this.askedFloor;
    const from = this.at;
    const pack = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, rows.length * span * 4, gl.STREAM_READ);
    rows.forEach(([x, y], i) => gl.readPixels(Math.min(w - span, Math.round(x * w)), Math.round(y * h), span, 1, gl.RGBA, gl.UNSIGNED_BYTE, i * span * 4));
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let tries = 0;
    const look = () => {
      if (gl.isContextLost()) return;
      const there = !done || gl.clientWaitSync(done, 0, 0) !== gl.TIMEOUT_EXPIRED;
      if (!there && ++tries < 40) return void window.setTimeout(look, 24);
      const px = new Uint8Array(rows.length * span * 4);
      if (there) {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      }
      gl.deleteSync(done);
      gl.deleteBuffer(pack);
      // (something newer was asked, or the eye has gone elsewhere)
      if (there && asked === this.askedFloor && from === this.at) this.floorIs(px);
    };
    window.setTimeout(look, 16);
  }
  private askedFloor = 0;
  private floorIs(px: Uint8Array) {
    if (!this.onFloor) return;
    const all: number[][] = [];
    for (let k = 0; k < px.length; k += 16) all.push([px[k], px[k + 1], px[k + 2]]);
    // the middle ones by brightness, on the shady side: a chair's leg or a patch of sun has no say
    all.sort((a, b) => a[0] + 2 * a[1] + a[2] - b[0] - 2 * b[1] - b[2]);
    const mid = all.slice(Math.floor(all.length * 0.22), Math.ceil(all.length * 0.5));
    const c = [0, 1, 2].map((k) => mid.reduce((s, p) => s + p[k], 0) / mid.length / 255);
    if (c[0] + c[1] + c[2] <= 0.004) return;
    const floor = new Color().setRGB(c[0], c[1], c[2], "srgb");
    this.floors.set(this.at, { floor, mean: Math.max(0.01, this.shared.uMeanLight.value as number) });
    this.onFloor(floor);
  }
  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = m;
    this.gl.setRenderTarget(to);
    this.gl.render(this.flatScene, this.flatCam);
  }

  /** the view is only so wide: seen from the side, it slides along so its edge never shows */
  private framed() {
    const { x, z } = this.camera.position;
    if (z < 0.2) return;
    const across = (jamb: number) => ((x + ((jamb - x) * (z + 7)) / (z + 0.1) + 0.2) / 12.8) * 1.7 + 0.8;
    const left = across(-1.16);
    const right = across(0.46);
    const fit = this.pane.uniforms.uFit.value as Vector4;
    const image = this.abroad?.image as { width: number; height: number } | undefined;
    // a view of its own shows itself whole, as wide as the window looks from here
    const px = image ? (0.86 * image.width) / ((right - left) * 432) : 0;
    if (image) fit.set((left + right) / 2, 0.24, (px * 432) / image.width, (px * 270) / image.height);
    else fit.set(0, 0, 0, 0);
    this.pane.uniforms.uAt.value = image ? 0.8 : 0.8 + (right - left > 1 ? 0.5 - (left + right) / 2 : right > 0.995 ? 0.995 - right : left < 0.005 ? 0.005 - left : 0);
  }

  private tagged: Place | null = null;
  /** how much dust is seen, and how far up the lamp has gone */
  private dust = 0;
  private raised = 0;
  private fading = false;
  private drawn = 0;
  private draw() {
    const { gl, bloom } = this;
    gl.info.reset();
    // (on a phone, a light that is changing is worked out for every other picture)
    if (this.mixDue && (!this.o.small || !this.fading || (this.odd = !this.odd))) {
      this.mix.run(gl);
      this.mixDue = false;
    } else if (this.mixDue) this.again = true;
    // reflections follow the light once it has settled and the camera stands still: they cost several frames
    // (and they borrow the sun's shadows from the last picture, which has everything in it)
    if (this.envDue && gl.shadowMap.needsUpdate) this.again = true;
    else if (this.envDue && (this.unlit || (!this.fading && this.travel >= 1))) {
      this.unlit = false;
      this.envDue = 0;
      this.reflect();
    }
    this.framed();
    const { still, finish, camera } = this;
    const settled = this.resting && still.shown > 0;
    // something moves, but not the eye: no reason to see it any less sharply, if this machine can
    const from = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements];
    const fixed = this.brisk && !!still.full && this.travel >= 1 && from.every((v, i) => Math.abs(v - this.eyed[i]) < 1e-6);
    this.eyed = from;
    const seen = settled || fixed ? still.full! : this.rt;
    if (settled) still.compose(gl, camera, [...this.views, ...this.alive], this.lights);
    else {
      seen.resolveDepthBuffer = false;
      gl.setRenderTarget(seen);
      gl.render(this.scene, camera);
    }
    if (!settled) this.under = seen;
    let src: WebGLRenderTarget = seen;
    bloom.forEach((b, i) => {
      this.down.uniforms.uTex.value = src.texture;
      const far = src.width / b.width / 2;
      this.down.uniforms.uPx.value.set(far / src.width, far / src.height);
      this.down.uniforms.uFirst.value = i ? 0 : 1;
      this.pass(this.down, b);
      src = b;
    });
    // back up into fresh copies, widest glow first
    for (let i = bloom.length - 2; i >= 0; i--) {
      this.up.uniforms.uTex.value = src.texture;
      this.up.uniforms.uAdd.value = bloom[i].texture;
      this.up.uniforms.uPx.value.set(0.5 / src.width, 0.5 / src.height);
      const to = (this.wide[i] ??= bloom[i].clone());
      if (to.width !== bloom[i].width || to.height !== bloom[i].height) to.setSize(bloom[i].width, bloom[i].height);
      this.pass(this.up, to);
      src = to;
    }
    finish.uniforms.uTex.value = seen.texture;
    finish.uniforms.uWas.value = (this.under ?? this.rt).texture;
    finish.uniforms.uNew.value = settled ? smooth(still.shown) : 1;
    finish.uniforms.uPx.value.set(1 / seen.width, 1 / seen.height);
    finish.uniforms.uBloom.value = src.texture;
    
    gl.toneMappingExposure = this.exposure * this.gain;
    if (this.written?.on) this.written.draw(this.rt.texture, src.texture, this.shared.uTime.value % 1000, (m, to) => this.pass(m, to));
    else this.pass(this.finish, null);
  }

  /** the Terminal has the room written in its own code (written.ts) */
  private written: Written | null = null;
  private inCode = false;
  /** `from`: where on the page that starts; the words stand at the bottom left */
  write(on: boolean, from?: { x: number; y: number }) {
    if (on && !this.written) {
      this.written = new Written(this.finish.uniforms.uGlow.value, this.o.small, () => this.redraw());
      this.lettering();
    }
    const w = this.written;
    if (!w) return;
    this.inCode = on;
    this.foretell();
    const r = this.gl.getPixelRatio();
    w.paint(this.paint);
    w.write(on, from ? new Vector2(from.x, from.y).multiplyScalar(r) : new Vector2(this.W * 0.72, this.H * 0.5).multiplyScalar(r), new Vector2(this.W * 0.06, this.H * 0.9).multiplyScalar(r));
    // (what was named stays itself while the rest comes back round it)
    if (on) this.name(null);
    this.toned = false;
    this.redraw();
  }
  private lettering() {
    const r = this.gl.getPixelRatio();
    const { width, height } = this.gl.domElement;
    this.written?.size(width, height, r, this.W);
  }
  /** a word all over the room, "" for its code again */
  spell(word: string) {
    this.written?.say(word);
    this.redraw();
  }
  /** where the words stand, which is kept dark for them */
  words(at: { x: number; y: number }) {
    this.written?.foot(new Vector2(at.x, at.y).multiplyScalar(this.gl.getPixelRatio()));
    this.redraw();
  }
  /** parts of it can be gone for a while */
  put(parts: readonly string[], on: boolean) {
    for (const n of parts) for (const m of this.parts.get(n) ?? []) m.visible = on;
    this.redraw();
  }
  struck() {
    this.written?.pulse();
    this.redraw();
  }
  /** where a thing is in the room: a spot, or the parts it is made of */
  boxOf(t: Named): readonly number[] | null {
    if (t.box) return t.box;
    if (t.spot === "poupie") return this.basket();
    if (t.spot) return SPOTS[t.spot];
    const all = new Box3();
    for (const n of t.parts ?? []) for (const m of this.parts.get(n) ?? []) if (m.visible) all.expandByObject(m);
    return all.isEmpty() ? null : [...all.min.toArray(), ...all.max.toArray()];
  }
  /** this alone is itself again, in the middle of all the code; null: nothing is */
  name(t: Named | null) {
    const box = t && this.boxOf(t);
    this.written?.thing(!!box, () => {
      this.shared.uReal.value = box ? 1 : 0;
      if (box) {
        // (never the floor or the shelf it stands on, nor the wall behind)
        (this.shared.uRealMin.value as Vector3).set(box[0] - 0.012, Math.max(0.012, box[1] + (t!.parts ? 0.004 : -0.012)), Math.max(0.012, box[2] - 0.012));
        (this.shared.uRealMax.value as Vector3).set(box[3] + 0.012, box[4] + 0.012, box[5] + 0.012);
      }
      const shine = new Set(t?.shines);
      for (const [n, m] of [...Object.entries(this.glow), ["screen", this.crt], ["view", this.pane]] as const) m.uniforms.uSelf.value = shine.has(n as Shine) ? 1 : 0;
    });
    this.redraw();
  }
  private readonly wide: WebGLRenderTarget[] = [];
  private aside = 0;

  /** Poupie isn't always in the same spot */
  private basket(): readonly number[] {
    const { x, y, z, size } = this.stands;
    const [w, h, d] = this.pose > 0.5 ? [0.23, 0.48, 0.27] : [0.29, 0.24, 0.28];
    return [x - w * size, y, z - d * size, x + w * size, y + h * size, z + d * size];
  }

  /** where something (or a box in the room) stands on screen, in CSS px; null when it's out of sight */
  rect(s: Spot | readonly number[], by: PerspectiveCamera = this.camera): { x: number; y: number; w: number; h: number } | null {
    const b = typeof s !== "string" ? s : s === "poupie" ? this.basket() : SPOTS[s];
    const v = new Vector3();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      v.set(b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]).project(by);
      if (v.z > 1) return null;
      const x = ((v.x + 1) / 2) * this.W;
      const y = ((1 - v.y) / 2) * this.H;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return x1 < 0 || y1 < 0 || x0 > this.W || y0 > this.H ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  get calls() {
    return { draws: this.gl.info.render.calls, triangles: this.gl.info.render.triangles };
  }

  /**
   * Everything that would make the first moves stutter, done behind the
   * photo and a little at a time, so the page can be used all along: the
   * pictures are fetched and sent over one by one, the shaders are built, and
   * each thing is drawn once.
   */
  async ready(progress: (part: number) => void, gone: () => boolean) {
    const t = await pictures((p) => progress(p * 0.45));
    let since = performance.now();
    for (const x of [...this.mix.first, ...t]) {
      if (gone()) return;
      this.gl.initTexture(x);
      if (performance.now() - since < 7) continue;
      await breathe();
      since = performance.now();
    }
    // the shaders come out as they'll be used: into this picture, with something to reflect
    this.env = this.pm.fromScene(new Scene(), 0, 0.05, 30, { size: this.o.small ? 128 : 256 });
    this.scene.environment = this.env.texture;
    await drained(this.gl);
    if (!oneByOne()) await Promise.race([this.build(), new Promise((f) => window.setTimeout(f, 4000))]);
    if (gone()) return;
    await this.rehearsal.run(this.camera, gone, (p) => progress(0.45 + p * 0.55));
    this.unlit = true;
  }

  /** how long one picture takes, in ms, from asking for it to having it: the quickest of three */
  async trial(ms: number, gone: () => boolean) {
    this.light(ms);
    // what they need before that, each in a turn of its own: the light, the sun's shadows with a first picture, the reflections
    // (all of it as bright as it will be once the light has come up: nothing has to be made again then)
    const [wake, lamps] = [this.wake, { ...this.lampOn }];
    this.wake = 1;
    for (const l of LAMPS) this.lampOn[l] = this.goal(l);
    this.relight();
    this.mix.run(this.gl);
    await drained(this.gl);
    if (gone()) return 0;
    this.unlit = false;
    this.envDue = 0;
    this.stale = true;
    this.frame(performance.now(), 0.016);
    await drained(this.gl);
    if (gone()) return 0;
    this.reflect();
    this.envDue = 0;
    this.wake = wake;
    Object.assign(this.lampOn, lamps);
    this.relight();
    await drained(this.gl);
    let best = Infinity;
    for (let i = 0; i < 4 && !gone(); i++) {
      const from = performance.now();
      this.stale = true;
      this.frame(from, 0.016);
      await drained(this.gl);
      // (the first one still builds things)
      if (i) best = Math.min(best, performance.now() - from);
      // so slow that asking again would only add to it
      if (i && best > 250) break;
    }
    return best;
  }

  dispose() {
    this.over = true;
    this.rehearsal.dispose();
    this.machine.dispose();
    this.written?.dispose();
    this.fixtures.forEach((f) => f.dispose());
    this.scene.traverse((x) => (x as Mesh).geometry?.dispose());
    this.env?.dispose();
    this.pm.dispose();
    this.mix.dispose();
    this.rt?.dispose();
    this.still.dispose();
    this.board.dispose();
    [...this.bloom, ...this.wide].forEach((b) => b?.dispose());
    this.gl.dispose();
  }
}

