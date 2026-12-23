import {
  AgXToneMapping,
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
  RepeatWrapping,
  Euler,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { hourAt, type Hour } from "./hours";
import type { Fixture, Host } from "./fixture";
import { Machine, type Page } from "./machine";
import type { RoomFile } from "./load";
import { dress, glass, LightMix, picture, pictures, surface, type Shared } from "./surface";


/**
 * Elliot's room, running. Everything that moves in it lives here: the
 * camera, the light, the record, the globe and Poupie.
 */

export type Place = "home" | "work" | "blog" | "now" | "atlas" | "contact";
export type Lamp = "lantern" | "shelf" | "desk" | "neon";
type Shot = { eye: [number, number, number]; look: [number, number, number]; fov: number; lean?: number; /** how far the eye opens up close to it */ gain?: number; /** never widened for a narrow window */ exact?: boolean };
/** the part of the window a place leaves free for its object, as fractions: left, top, right, bottom */
export type Clear = [number, number, number, number];

/** a book on the posts' shelf: its middle along it, in metres, its size next to the model's, and its cloth */
export type Shelved = { x: number; size: number; cloth: string };

/** where you stand for each app */
const SHOTS: Record<Place, Shot> = {
  home: { eye: [0.1, 1.66, 7.5], look: [0.02, 1.33, 0], fov: 37, lean: 1 },
  work: { eye: [1.99, 1.17, 1.5], look: [2.08, 1.08, 0.3], fov: 36, lean: 0.25, gain: 1.1 },
  blog: { eye: [-2.04, 1.62, 1.75], look: [-2.04, 1.56, 0.2], fov: 42, lean: 0.12, gain: 1.3 },
  now: { eye: [-0.7, 1.19, 1.38], look: [-2.5, 0.912, 1.38], fov: 33, lean: 0.12, gain: 2.1 },
  atlas: { eye: [1.35, 1.42, 4.0], look: [2.5, 0.8, 1.98], fov: 38, lean: 0.35, gain: 1.45 },
  contact: { eye: [1.0, 1.6, 1.9], look: [1.13, 1.1, 0.3], fov: 30, lean: 0, gain: 1.4 },
};

/**
 * A phone held upright is too narrow for the whole room, so it gets four
 * views of its own, side by side, and a swipe steps from one to the next.
 */
const STOPS: Shot[] = [
  { eye: [-1.6, 1.5, 6.2], look: [-2.3, 0.98, 0], fov: 40, lean: 0.4 },
  { eye: [-0.3, 1.5, 6.4], look: [-0.36, 0.95, 0], fov: 40, lean: 0.4 },
  // from the middle of the room, so the globe stays out of one and the name out of the other
  { eye: [0.05, 1.5, 6.3], look: [1.95, 0.95, 0], fov: 40, lean: 0.4 },
  { eye: [0.3, 1.5, 5.6], look: [3.95, 0.7, 0], fov: 40, lean: 0.4 },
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
  lantern: [0.41, 2.28, 2.09, 0.83, 2.72, 2.51],
  neon: [1.0, 2.08, 0.02, 2.9, 2.36, 0.12],
  window: [-0.98, 0.95, 0, 0.28, 2.4, 0],
  // the front of the receiver, the row of records, and the bare wall over the turntable
  amp: [-2.52, 0.664, 1.444, -2.52, 0.782, 2.076],
  row: [-2.54, 0.645, 0.691, -2.54, 0.954, 1.391],
  wall: [-2.99, 1.13, 1.7, -2.99, 1.356, 1.99],
} as const;
export type Spot = keyof typeof SPOTS;

/** how many records stand on the cabinet, and how far apart */
const ROW = 4;
const APART = 0.13;

/** the longitude the globe was modelled facing the visitor with */
const FRONT = -55;
const DUSK = new Vector3(0.36, 0.31, 0.25);
const LAMPS: Lamp[] = ["lantern", "shelf", "desk", "neon"];
const LAMP_LEVEL: Record<Lamp, number> = { lantern: 0.62, shelf: 1.1, desk: 0.95, neon: 1.1 };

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
  const u = t ** 0.72;
  return u * u * (3 - 2 * u);
};
const c01 = (v: number) => Math.min(1, Math.max(0, v));
const toward = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt));

/** how far the arm swings in from its rest, in radians */
const ARM_IN = 0.42;

/** Poupie naps a little further up the rug than where the model has them, clear of the Dock */
const NAP = -0.3;

export class Room {
  readonly gl: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(37, 1.6, 0.05, 40);
  at: Place = "home";
  /** something has to be drawn even if nothing moves */
  stale = true;
  hour!: Hour;
  readonly lampOn: Record<Lamp, number> = { lantern: 0, shelf: 0, desk: 0, neon: 1 };

  private readonly weights: Vector3[];
  private readonly mix: LightMix;
  private readonly shared: Shared;
  private readonly sun = new DirectionalLight(0xffffff, 1);
  private readonly parts = new Map<string, Mesh[]>();
  private readonly joints = new Map<string, Joint>();
  private readonly glow: Record<"neon" | "lantern" | "lampglow", ShaderMaterial>;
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
  /** paints what is outside; kept here so it outlives a change of hour */
  view: import("./outside").Outside | null = null;
  /** called once each frame is drawn */
  after: (() => void) | null = null;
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
    canvas: HTMLCanvasElement,
    readonly file: RoomFile,
    layers: Texture[],
    private readonly o: { base: string; small: boolean; calm: boolean }
  ) {
    const gl = (this.gl = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false }));
    gl.outputColorSpace = "srgb";
    gl.toneMapping = AgXToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.info.autoReset = false;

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
    this.glow = { neon: glowing([1, 0.15, 0.055], false), lantern: glowing([2.1, 1.3, 0.66], true, [1.12, 1.0, 0.83]), lampglow: glowing([3, 1.15, 0.42], true, [0.62, 0.13, 0.05]) };

    this.pane = new ShaderMaterial({
      uniforms: { uTex: { value: picture("/studio/day.png", { srgb: true, pixel: true }) }, uGain: { value: 1 }, uAt: { value: 0.8 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform sampler2D uTex; uniform float uGain, uAt; varying vec2 vUv; void main(){ vec2 q = (vUv - .5)*1.7 + vec2(uAt, .46); if(q.y < 0.) q.y = .14 - abs(mod(-q.y, .28) - .14); gl_FragColor = vec4(texture2D(uTex, q).rgb*uGain, 1.); }",
    });

    this.crt = new ShaderMaterial({
      side: DoubleSide,
      uniforms: { uTex: { value: picture(`${process.env.ROOM_FILES ?? "/room/"}t-screen.webp`, { srgb: true }) }, uTime: this.shared.uTime, uDay: { value: 0 }, uUsed: { value: 0 } },
      vertexShader: "varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vN = normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }",
      fragmentShader: `uniform sampler2D uTex; uniform float uTime, uDay, uUsed; varying vec2 vUv; varying vec3 vN, vV;
        void main(){ vec3 c = texture2D(uTex, vUv).rgb*max(1. - uUsed, 0.); float line = .9 + .1*sin(vUv.y*3.14159*2.*192.);
          float y = fract(vUv.y + uTime*.11); float roll = smoothstep(0., .1, y)*(1. - smoothstep(.9, 1., y));
          vec2 q = vUv - .5; c = (c*1.5 + vec3(.012,.03,.026)*(uUsed > 1. ? .12 : 1.))*line*(.96 + .04*roll)*(1. - dot(q,q)*.7);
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
      fragmentShader: "varying vec2 vUv; void main(){ float d = length(vUv - .5)*2.; gl_FragColor = vec4(.05, .015, .02, .62*pow(max(1. - d, 0.), 1.35)); }",
    });
    for (const [who, x, z, w, d, turn] of [
      [this.awake, 0.04, 2.45, 0.34, 0.56, -0.62],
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
      { uTex: { value: null }, uBloom: { value: null }, uSeed: { value: 0 }, uAspect: { value: 1.6 } },
      `uniform sampler2D uTex, uBloom; uniform float uSeed, uAspect; varying vec2 vUv;
       float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
       void main(){
         vec3 c = texture2D(uTex, vUv).rgb + texture2D(uBloom, vUv).rgb*.16;
         vec2 q = (vUv - .5)*vec2(min(uAspect, 1.4), 1.);
         c *= 1. - dot(q, q)*.42;
         gl_FragColor = vec4(c, 1.);
         #include <tonemapping_fragment>
         // a touch of the darkroom: deeper shadows, richer middle
         vec3 g = gl_FragColor.rgb; float l = dot(g, vec3(.2126,.7152,.0722));
         g = mix(vec3(l), g, 1.16); g = mix(g, g*g*(3.-2.*g), .34); gl_FragColor.rgb = max(g, 0.);
         #include <colorspace_fragment>
         gl_FragColor.rgb += (hash(gl_FragCoord.xy + uSeed) - .5)*.018;
       }`
    );
    this.finish.toneMapped = true;
  }

  /** put every part where it belongs, with its material */
  private furnish() {
    const { file, o } = this;
    const materials = new Map<string, Material>();
    const aniso = Math.min(this.gl.capabilities.getMaxAnisotropy(), o.small ? 4 : 8);
    const pane = glass();
    const parent = (node: string): Group | Scene => this.joint(node)?.group ?? this.scene;
    for (const p of file.parts) {
      let m: Material;
      const key = `${p.mat}|${p.mapped}`;
      if (p.mat === "glass") m = pane;
      else if (p.mat === "view") m = this.pane;
      else if (p.mat === "screen") m = this.crt;
      else if (p.mat === "neon" || p.mat === "lantern" || p.mat === "lampglow") m = this.glow[p.mat];
      else {
        m = materials.get(key) ?? surface(file, p.mat, o.base, p.mapped, this.mix, this.shared, aniso, o.small);
        materials.set(key, m);
      }
      const mesh = new Mesh(p.geometry, m);
      mesh.name = `${p.node}/${p.mat}`;
      const lit = !["glass", "view", "neon", "lantern", "lampglow"].includes(p.mat);
      mesh.castShadow = lit;
      mesh.receiveShadow = lit;
      if (p.mat === "glass") mesh.renderOrder = 5;
      if (p.mat === "screen") this.measureTube(p.geometry);
      if (p.node === "earth") {
        this.earth = (m as MeshStandardMaterial).map;
        if (this.earth) this.earth.wrapS = RepeatWrapping;
      }
      if (p.mat.startsWith("cover")) this.evenLight(p.geometry);
      parent(p.node).add(mesh);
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
      const m = (x as Mesh).material as { name?: string; map?: Texture; needsUpdate?: boolean } | undefined;
      if (m?.name === material && "map" in m) {
        m.map?.dispose();
        m.map = t;
        m.needsUpdate = true;
      }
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
    const walls = (this.parts.get("room") ?? []).filter((m) => m.geometry.hasAttribute("uv1"));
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
  outside(t: Texture) {
    this.pane.uniforms.uTex.value = t;
    this.stale = true;
  }

  size(w: number, h: number, ratio: number) {
    this.W = w;
    this.H = h;
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(w, h, false);
    const W = Math.round(w * ratio);
    const H = Math.round(h * ratio);
    this.rt?.dispose();
    this.bloom.forEach((b) => b.dispose());
    const opt = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: LinearSRGBColorSpace } as const;
    this.rt = new WebGLRenderTarget(W, H, { ...opt, samples: this.o.small ? 2 : 4 });
    this.bloom = [1, 2, 3, 4, 5].map((k) => new WebGLRenderTarget(Math.max(2, W >> k), Math.max(2, H >> k), { ...opt, depthBuffer: false }));
    this.camera.aspect = w / h;
    this.finish.uniforms.uAspect.value = w / h;
    this.stale = true;
  }

  /** the old computer's glass: its middle, and which way it faces */
  private readonly tube = { at: new Vector3(2.1, 1.1, 0.62), out: new Vector3(0, 0, 1), w: 0.335, h: 0.25 };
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

  /**
   * Where the glass lands on a wide window, in CSS px, when Projects runs
   * on it: the same sums as theme.css, which puts the app there.
   */
  glass(): { x: number; y: number; w: number; h: number } {
    const top = 52;
    const roomH = this.H - 144;
    const h = Math.min(roomH, (this.W - 220) / 1.34);
    const w = h * 1.34;
    return { x: (this.W - w) / 2, y: top + (roomH - h) / 2, w, h };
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
  /**
   * An app says where the camera stands while it's open, in a window of this
   * size. Asked again whenever the window changes; call `seat` again to move
   * within the place, and the function returned to give the place back.
   */
  seat(p: Place, where: (W: number, H: number) => Partial<Shot>) {
    if (this.at === p && this.travel > 0) this.depart(SHOTS[p], 0.8);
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
    if (s === SHOTS.work && this.W >= 1024 && this.H >= 560) {
      // square to the glass, at the distance where it fills its place exactly
      const g = this.glass();
      const fov = 30;
      const far = ((this.tube.h / g.h) * this.H) / (2 * Math.tan((fov * Math.PI) / 360));
      const down = ((g.y + g.h / 2 - this.H / 2) / g.h) * this.tube.h;
      const look = this.tube.at.clone();
      look.y += down;
      const eye = look.clone().addScaledVector(this.tube.out, far);
      return { ...s, eye: eye.toArray(), look: look.toArray(), fov, lean: 0 };
    }
    if (s === SHOTS.contact) return { ...s, ...this.machine.shot(this.W, this.H) };
    // with only a card beside it, the globe comes closer
    if (s === SHOTS.atlas && this.W >= 1024 && this.clear[0] < 0.48) return { ...s, look: [2.45, 0.8, 1.98], fov: 27 };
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
    this.travel = this.o.calm ? 1 : 0;
  }
  private leaning = 0.4;
  /** 0 in the dark with only the sign on, 1 once the hour's light is in */
  private wake = 1;
  /**
   * The first look at the room: the sign alone in the dark, `share` of the
   * window wide, then a step back as the light of the hour comes in.
   */
  arrive(share: number) {
    if (this.o.calm || this.at !== "home") return;
    const tan = Math.tan((37 * Math.PI) / 360);
    const far = Math.min(8.2, 1.84 / share / (2 * tan * (this.W / this.H)));
    const y = 2.21;
    this.from = { eye: [1.95, y, far], look: [1.95, y, 0], fov: 37, lean: 0, exact: true };
    this.to = SHOTS.home;
    this.travel = 0;
    this.bow.set(0, 0.12, 0);
    this.lasts = 3.4;
    this.wake = 0;
    this.lampOn.neon = 1;
    this.off.set(0, 0);
    this.relight();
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
    this.after = run;
    run();
    return () => {
      if (this.after === run) this.after = null;
    };
  }
  setPainter(o: import("./outside").Outside) {
    this.view = o;
  }

  /** warm light on what the pointer is over, and its tag swings */
  private hot: Spot | null = null;
  hover(s: Spot | null) {
    if (s === this.hot) return;
    this.hot = s;
    if (s) {
      const b = SPOTS[s];
      this.shared.uHotMin.value.set(b[0], b[1], b[2]);
      this.shared.uHotMax.value.set(b[3], b[4], b[5]);
      this.nudge(s);
    }
    this.stale = true;
  }
  nudge(s: Spot, force = 2.6) {
    const t = this.tags.get(s);
    if (t) t.speed += force;
  }
  private readonly tags = new Map<Spot, { at: number; speed: number }>((["blog", "work", "contact", "now", "atlas"] as const).map((s) => [s, { at: 0, speed: 0 }]));

  point(x: number, y: number) {
    this.pointer.set(x, y);
  }

  private last = 0;
  light(ms: number) {
    this.last = ms;
    const h = (this.hour = hourAt(ms));
    this.sun.color.copy(h.direct);
    this.sun.intensity = 1;
    this.sun.position.copy(this.sun.target.position).addScaledVector(h.toward, 11);
    this.sun.visible = h.direct.r + h.direct.g + h.direct.b > 0.02;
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
    return l === "neon" ? 0.6 + 0.4 * this.hour.evening : this.hour.evening;
  }
  private goal(l: Lamp) {
    if (this.fault) return l === "neon" ? this.lampOn.neon : 0;
    const h = this.hand[l];
    return h == null ? this.auto(l) : h ? 1 : 0;
  }

  /** how far the visitor is at the bookcase, where the evening is lifted enough to see into the shelves */
  private browsing = 0;
  private relight() {
    const { file, hour: h, weights } = this;
    const up = smooth(this.wake);
    file.groups.forEach((g, i) => {
      const w = weights[i];
      if (g === "sky" || g === "flat" || g === "sun") {
        w.copy(h.weight[g]).multiplyScalar(up);
        if (g === "flat") w.addScaledVector(DUSK, this.browsing * h.evening * up);
      } else w.setScalar(this.lampOn[g as Lamp] * LAMP_LEVEL[g as Lamp] * (g === "neon" ? 1 : up));
    });
    const day = h.weight.flat.clone().multiplyScalar(0.5).addScaledVector(h.weight.sky, 0.32).multiplyScalar(up);
    this.sun.color.copy(h.direct).multiplyScalar(up);
    for (const m of Object.values(this.glow)) m.uniforms.uDay.value.copy(day);
    this.glow.neon.uniforms.uOn.value = this.lampOn.neon;
    this.glow.lantern.uniforms.uOn.value = this.lampOn.lantern * up;
    this.glow.lampglow.uniforms.uOn.value = this.lampOn.shelf * up;
    this.pane.uniforms.uGain.value = h.view * up;
    this.crt.uniforms.uDay.value = h.weight.flat.x;
    this.exposure = 1.9 + (h.exposure - 1.9) * up;
    const mean = up * (0.16 * h.weight.sky.y + 0.3 * h.weight.flat.y + 0.03 * h.weight.sun.y + 0.12 * this.lampOn.lantern + 0.04 * (this.lampOn.shelf + this.lampOn.desk)) + 0.02 * this.lampOn.neon;
    this.shared.uMeanLight.value = mean;
    this.machine?.bright(1.72 - 0.54 * h.evening);
    this.mixDue = true;
    if (this.wake >= 1) this.envDue = 1;
    this.stale = true;
  }
  private mixDue = true;

  private reflect() {
    const old = this.env;
    this.env = this.pm.fromScene(this.scene, 0, 0.05, 30, { size: this.o.small ? 128 : 256, position: this.shared.uBoxAt.value });
    this.scene.environment = this.env.texture;
    old?.dispose();
  }

  /**
   * The turntable: the arm swings over and the record starts to turn. A new
   * record first lifts the old one away, then comes down in its place.
   */
  private arm = 0;
  private drop = 1;
  /** the receiver steps out where the page brings its own to the foot of the window; the turntable stands on the cabinet */
  receiver(there: boolean) {
    const amp = this.joints.get("amp");
    const table = this.joints.get("turntable");
    if (!amp || !table) return;
    amp.scale.setScalar(there ? 1 : 0.0001);
    table.shift.set(0, there ? 0 : -0.15 / 1.12, 0);
    amp.apply();
    table.apply();
    this.gl.shadowMap.needsUpdate = true;
    this.stale = true;
  }
  private deck(dt: number) {
    const ready = this.drop >= 1;
    this.drop = Math.min(1, this.drop + dt / 1.1);
    const was = this.arm;
    this.arm = toward(was, this.spinning && ready ? 1 : 0, 3.2, dt);
    if (this.spinning && this.arm > 0.9) this.spin += 3.49 * dt;
    if (Math.abs(this.arm - was) < 1e-5 && !this.spinning && ready) return false;
    const arm = this.joints.get("arm");
    arm?.turn.setFromEuler(new Euler(0, this.arm * ARM_IN, 0));
    arm?.apply();
    const up = Math.sin(Math.PI * this.drop) ** 2 * 0.24;
    for (const n of ["disc", "label"]) {
      const j = this.joints.get(n);
      j?.turn.setFromEuler(new Euler(0, -this.spin, 0));
      j?.shift.set(0, up, 0);
      j?.apply();
    }
    return true;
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
  /**
   * The records on the cabinet: record `n` is `n - at` places from the front.
   * A few sleeves stand in for all of them, each taking over from the one that
   * has just left. Going forward, the front one tips towards you and drops
   * away, as when you flip through a crate.
   */
  private rowGoal = 0;
  private rowAt = 0;
  private count = ROW;
  private readonly sleeves = new Map<number, Texture>();
  private readonly holds: (number | null)[] = [0, 1, 2, 3];
  records(count: number) {
    this.count = count || ROW;
    this.arrange();
  }
  /** what record `n` looks like */
  sleeve(n: number, t: Texture) {
    this.sleeves.get(n)?.dispose();
    this.sleeves.set(n, t);
    this.holds.forEach((m, k) => m === n && this.dressSleeve(k, n));
    this.stale = true;
  }
  hasSleeve(n: number) {
    return this.sleeves.has(n);
  }
  forgetSleeves() {
    this.sleeves.forEach((t) => t.dispose());
    this.sleeves.clear();
  }
  /** bring record `to` to the front; `held`: it follows a hand, so there and then */
  flip(to: number, held = false) {
    this.rowGoal = to;
    if (held || this.o.calm) {
      this.rowAt = to;
      this.arrange();
    }
    this.stale = true;
  }
  get front() {
    return this.rowAt;
  }
  private dressSleeve(k: number, n: number) {
    const t = this.sleeves.get(n);
    for (const m of this.parts.get(`lp${k}`) ?? []) {
      const mat = m.material as MeshStandardMaterial;
      if (mat.name !== `lp${k}` || !t || mat.map === t) continue;
      mat.map = t;
      mat.needsUpdate = true;
    }
  }
  private arrange() {
    const first = this.joints.get("lp0");
    if (!first) return;
    const home = new Vector3();
    const lean = new Quaternion();
    first.pivot.decompose(home, lean, new Vector3());
    const tip = new Quaternion();
    const side = new Vector3(1, 0, 0);
    for (let k = 0; k < ROW; k++) {
      const j = this.joints.get(`lp${k}`);
      if (!j) continue;
      // the record this sleeve is just now: the one at most ROW - 1 places behind the front
      const n = Math.ceil((this.rowAt - 0.999 - k) / ROW) * ROW + k;
      const d = n - this.rowAt;
      if (this.holds[k] !== n) {
        this.holds[k] = n;
        this.dressSleeve(k, n);
      }
      const gone = Math.max(0, -d);
      const at = home.clone();
      at.x += -0.013 * Math.max(0, d) + gone * 0.05;
      at.z -= APART * Math.max(0, d);
      at.y -= gone * gone * 0.62;
      const m = new Matrix4().compose(at, lean.clone().multiply(tip.setFromAxisAngle(side, gone * 1.5 - (((n * 5) % 3) + 3) % 3 * 0.012)), new Vector3().setScalar(n < 0 || n >= this.count || gone > 0.97 ? 0.0001 : 1));
      j.group.matrix.copy(m).multiply(j.pivot.clone().invert());
      j.group.matrixWorldNeedsUpdate = true;
    }
    this.stale = true;
  }
  /** another record goes on */
  swap() {
    if (this.o.calm) return;
    this.drop = 0;
    this.stale = true;
  }

  /** asleep at night, unless someone says hello */
  private get tired() {
    return this.hour.elevation < -8 && this.upUntil <= 0;
  }
  private poupie(now: number, dt: number) {
    const j = (n: string) => this.joints.get(n);
    const head = j("doghead");
    const body = j("dog");
    if (!head || !body) return;
    this.upUntil -= dt;
    // one pose folds away, then the other pops up in its place
    const to = this.tired ? 0 : 1;
    const was = this.pose;
    this.pose = this.o.calm ? to : was + Math.sign(to - was) * Math.min(Math.abs(to - was), dt * 2.6);
    const pop = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : 1 - (1 - v) ** 3 * Math.cos(v * 9));
    const up = pop(this.pose * 2 - 1);
    const down = pop(1 - this.pose * 2);
    // on a phone Poupie waits by the desk, where the first view looks
    const by = upright(this.W / this.H) ? 1.42 : 0;
    const place = (g: Group, v: number, x: number, z: number, dx: number, squash: number, dz = 0) => {
      g.visible = v > 0.01;
      g.scale.set(2 - Math.min(v, 1) > 1.6 ? 1.6 : 1 + (1 - v) * 0.3, Math.max(0.01, v) * squash, 1 + (1 - v) * 0.3);
      g.position.set(x * (1 - g.scale.x) + dx, 0.012 * (1 - g.scale.y), z * (1 - g.scale.z) + dz);
    };
    place(this.awake, up, 0.1, 2.5, by, 1);
    place(this.curled, down, 0.78, 2.62, by * 0.34, 1 + Math.sin(now * 0.0014) * 0.018, NAP);
    if (was !== this.pose || this.by !== by) {
      this.gl.shadowMap.needsUpdate = true;
      this.by = by;
    }
    if (!this.awake.visible) return;
    // look where the visitor points, or at the visitor
    const at = new Vector3().setFromMatrixPosition(head.pivot);
    at.x += by;
    const see = new Vector3(this.pointer.x, this.pointer.y, 0.6).unproject(this.camera);
    see.sub(this.camera.position).normalize().multiplyScalar(at.distanceTo(this.camera.position) * 0.55).add(this.camera.position);
    // a paper plane is worth more than a pointer
    if (this.machine.airborne) {
      see.copy(this.machine.planeAt);
      this.wag = Math.max(this.wag, 0.8);
    }
    const d = see.sub(at).applyMatrix4(new Matrix4().extractRotation(head.pivot).invert()).normalize();
    const yaw = Math.max(-1, Math.min(1, Math.atan2(d.x, d.z)));
    const pitch = Math.max(-0.1, Math.min(0.12, -Math.asin(d.y)));
    this.gaze.x = toward(this.gaze.x, yaw, 5, dt);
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
  private by = 0;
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
    this.lampOn.neon = glow;
    this.relight();
  }

  frame(now: number, dt: number) {
    const calm = this.o.calm;
    if (!this.hour) return false;
    // what moved this time; nothing did: nothing is drawn, and the phone stays cool
    let moved = this.stale || (this.wake < 1 && !this.fault) || this.travel < 1;
    const settle = (v: number, to: number, rate: number, near = 0.001) => {
      if (v === to) return v;
      moved = true;
      return calm || Math.abs(to - v) < near ? to : toward(v, to, rate, dt);
    };
    // lamps warm up; the neon stutters first
    let changed = false;
    for (const l of LAMPS) {
      const to = this.goal(l);
      const v = this.lampOn[l];
      if (Math.abs(to - v) > 0.002) {
        this.lampOn[l] = calm ? to : l === "neon" && to > 0.5 && v < 0.55 ? (Math.random() < dt * 9 ? Math.min(to, v + 0.45) : Math.random() < 0.12 ? Math.random() * 0.25 : v) : toward(v, to, 7, dt);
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
    if (this.wake < 1 && !this.fault) {
      this.wake = Math.min(1, this.wake + dt / 2.7);
      changed = true;
    }
    if (changed) {
      this.relight();
      moved = true;
    }
    this.fading = changed;
    this.shared.uTime.value = now / 1000;

    if (this.travel < 1) this.travel = Math.min(1, this.travel + dt / this.lasts);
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
    // a letter on its way: the eye steps back and goes with it
    if (this.machine.frame(now, dt)) moved = true;
    for (const f of this.fixtures.values()) if (f.frame(now, dt)) moved = true;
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
    const make = this.at === "now" ? smooth(c01(this.travel * 1.9)) : this.from === SHOTS.now ? 1 - smooth(c01(this.travel * 1.6 - 0.6)) : 0;
    const aside = make * 1.9;
    if (aside !== this.aside) {
      this.aside = aside;
      for (const m of this.parts.get("prop.mid_century_lounge_chair") ?? []) m.position.x = aside;
    }

    if (this.shelf(dt)) moved = true;
    if (this.rowAt !== this.rowGoal) {
      moved = true;
      const gap = this.rowGoal - this.rowAt;
      this.rowAt = Math.abs(gap) < 0.002 ? this.rowGoal : this.rowAt + gap * (1 - Math.exp(-7.5 * dt));
      this.arrange();
    }

    // Projects takes over the old computer's screen once the camera is there
    this.crt.uniforms.uUsed.value = this.fault ? 2 : this.at === "work" && this.W >= 1024 ? smooth(Math.min(1, Math.max(0, this.travel * 4 - 2.6))) : 0;
    const heat = this.shared.uHot;
    heat.value = settle(heat.value, this.hot ? 1 : 0, 10);

    // Poupie, the tags and the globe never quite keep still: half as many pictures do for them
    let ambient = this.at === "home" || this.at === "atlas";
    if (!calm && (this.at === "home" || this.travel < 1 || this.tagged !== this.at)) {
      // (coming straight to an app, there is no way there during which they would go)
      this.tagged = this.at;
      this.poupie(now, dt);
      // the tags hang from their strings and catch the draught from the window
      let n = 0;
      for (const [s, t] of this.tags) {
        const wind = Math.sin(now * 0.0011 + n * 1.7) * Math.sin(now * 0.00043 + n) * 0.35;
        t.speed += (-46 * t.at - 1.9 * t.speed + wind) * Math.min(dt, 0.033);
        t.at += t.speed * Math.min(dt, 0.033);
        const j = this.joints.get(`tag${s}`);
        j?.turn.setFromEuler(new Euler(t.at * 0.25, t.at * 0.6, t.at));
        // once an app is open the tags have done their job
        j?.scale.setScalar(Math.max(0.001, this.at === "home" ? (this.travel < 1 ? k : 1) : 1 - Math.min(1, k * 2)));
        j?.apply();
        n++;
      }
    } else if (calm && this.stale) {
      this.poupie(0, 10);
      for (const s of this.tags.keys()) {
        const j = this.joints.get(`tag${s}`);
        j?.scale.setScalar(this.at === "home" ? 1 : 0.001);
        j?.apply();
      }
    }
    if (!calm && this.deck(dt) && this.at === "now") moved = true;
    // the globe turns under light that stays put, so its map slides rather
    // than the ball: idle it drifts, in Atlas it goes to the place that's open
    const earth = this.earth;
    if (earth && (!calm || this.stale)) {
      if (this.facing == null) {
        if (Math.abs(this.push) > 0.002) moved = true;
        this.push = calm ? 0 : toward(this.push, 0, 2.4, dt);
        earth.offset.x += dt * (0.006 + this.push);
      }
      else {
        const d = this.facing - earth.offset.x;
        if (Math.abs(d - Math.round(d)) > 0.0004 || calm) moved = true;
        else if (this.at === "atlas") ambient = false;
        earth.offset.x += (d - Math.round(d)) * (calm ? 1 : 1 - Math.exp(-2.2 * dt));
      }
    }
    if (this.envDue && !this.fading && this.travel >= 1) moved = true;
    if (!moved && !(ambient && now - this.drawn > 30)) return false;
    this.drawn = now;
    this.draw();
    // reflections still to come: with nothing moving, ask for one more frame
    this.stale = this.again || (calm && this.envDue > 0);
    this.again = false;
    return true;
  }
  /** the world with its pins: once round the globe, once on the wall */
  world(ball: Texture, sheet: Texture) {
    ball.wrapS = RepeatWrapping;
    if (this.earth) ball.offset.copy(this.earth.offset);
    this.show("earthmap", ball);
    this.earth = ball;
    this.show("relief", sheet);
  }
  /** turn the globe by hand: a drag of `px` across it, then it coasts */
  spinGlobe(px: number) {
    if (!this.earth) return;
    this.facing = null;
    this.push = Math.max(-1.2, Math.min(1.2, (-px / 1500) * 60));
    this.earth.offset.x -= px / 1500;
    this.stale = true;
  }
  private push = 0;
  private earth: Texture | null = null;
  private facing: number | null = null;
  /** turn the globe to a longitude; null lets it drift again */
  face(lon: number | null) {
    this.facing = lon == null ? null : (lon - FRONT) / 360;
    this.stale = true;
  }

  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = m;
    this.gl.setRenderTarget(to);
    this.gl.render(this.flatScene, this.flatCam);
  }

  /** the painted city is only so wide: seen from the side, it slides along so its edge never shows */
  private framed() {
    const { x, z } = this.camera.position;
    if (z < 0.2) return;
    const across = (jamb: number) => ((x + ((jamb - x) * (z + 7)) / (z + 0.1) + 0.2) / 12.8) * 1.7 + 0.8;
    const left = across(-1.16);
    const right = across(0.46);
    this.pane.uniforms.uAt.value = 0.8 + (right - left > 1 ? 0.5 - (left + right) / 2 : right > 0.995 ? 0.995 - right : left < 0.005 ? 0.005 - left : 0);
  }

  private tagged: Place | null = null;
  private fading = false;
  private drawn = 0;
  private draw() {
    const { gl, bloom } = this;
    gl.info.reset();
    if (this.mixDue) {
      this.mix.run(gl);
      this.mixDue = false;
    }
    // reflections follow the light once it has settled and the camera stands still: they cost several frames
    if (this.envDue && (this.unlit || (!this.fading && this.travel >= 1))) {
      this.unlit = false;
      this.envDue = 0;
      this.reflect();
    }
    this.framed();
    gl.setRenderTarget(this.rt);
    gl.render(this.scene, this.camera);
    let src: WebGLRenderTarget = this.rt;
    bloom.forEach((b, i) => {
      this.down.uniforms.uTex.value = src.texture;
      this.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height);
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
    this.finish.uniforms.uTex.value = this.rt.texture;
    this.finish.uniforms.uBloom.value = src.texture;
    
    gl.toneMappingExposure = this.exposure * this.gain;
    this.pass(this.finish, null);
  }
  private readonly wide: WebGLRenderTarget[] = [];
  private aside = 0;

  /** Poupie isn't always in the same spot */
  private basket(): readonly number[] {
    const at = this.pose > 0.5 ? SPOTS.poupie : [0.48, 0.02, 2.4 + NAP, 1.06, 0.26, 2.96 + NAP];
    const x = this.by * (this.pose > 0.5 ? 1 : 0.34);
    return [at[0] + x, at[1], at[2], at[3] + x, at[4], at[5]];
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
   * photo: the pictures are fetched and sent over one by one, the shaders
   * are built, the paper plane's too.
   */
  async ready(progress: (part: number) => void, gone: () => boolean) {
    const t = await pictures(progress);
    const breathe = () => new Promise((f) => requestAnimationFrame(f));
    let since = performance.now();
    for (const x of t) {
      if (gone()) return;
      this.gl.initTexture(x);
      if (performance.now() - since < 7) continue;
      await breathe();
      since = performance.now();
    }
    // the shaders come out as they'll be used: into this picture, with something to reflect
    this.env = this.pm.fromScene(new Scene(), 0, 0.05, 30, { size: this.o.small ? 128 : 256 });
    this.scene.environment = this.env.texture;
    this.machine.plane.visible = true;
    this.gl.setRenderTarget(this.rt);
    await Promise.race([this.gl.compileAsync(this.scene, this.camera), new Promise((f) => window.setTimeout(f, 4000))]);
    this.machine.plane.visible = false;
    this.unlit = true;
  }

  dispose() {
    this.machine.dispose();
    this.fixtures.forEach((f) => f.dispose());
    this.scene.traverse((x) => (x as Mesh).geometry?.dispose());
    this.env?.dispose();
    this.pm.dispose();
    this.mix.dispose();
    this.rt?.dispose();
    [...this.bloom, ...this.wide].forEach((b) => b?.dispose());
    this.gl.dispose();
  }
}

