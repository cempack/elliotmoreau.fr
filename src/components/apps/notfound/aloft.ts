import {
  ACESFilmicToneMapping,
  BufferAttribute,
  Color,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from "three";
import { loadRoom, type RoomPart } from "@/components/room/load";

/**
 * Lost: Poupie on the rug, above the clouds at sunset, and the house far
 * ahead with one window lit. The clouds and the house are pictures
 * (scripts/room/aloft) standing at their real distances, so they slide past
 * each other by themselves; only the rug and Poupie are modelled. The rug
 * follows the pointer or a finger, and flies home when it is told to.
 */

const BASE = process.env.ROOM_FILES ?? "/room/";
/** where the lit window is on the house's picture (house.py says so) */
const LIT = [0.21, 0.4073];
const HOUSE = { w: 8.4, h: 11.2 };
/** how high the eye is over the clouds, in metres */
const SEA = 2.5;
/** the wind, in metres a second */
const WIND = 0.34;
/** the flight home, in seconds */
export const FLIGHT = 1.9;

/** a bank of clouds: how far, which picture, how high, how much it is hidden by the air between, how dark it is, where it starts */
const ROWS: readonly (readonly [number, "a" | "b", number, number, number, number])[] = [
  [64, "a", 15, 0.62, 0, 0.1],
  [42, "b", 9, 0.42, 0, 0.55],
  [28, "a", 8.4, 0.24, 0, 0.62],
  [18.5, "b", 4.6, 0.12, 0, 0.2],
  [13, "a", 4.3, 0.05, 0.04, 0.33],
  [9, "b", 2.7, 0, 0.12, 0.78],
  [6.9, "a", 2.3, 0, 0.3, 0.9],
  [4.6, "b", 1.55, 0, 0.62, 0.42],
];
const SHAPE = { a: 1536 / 440, b: 1280 / 280 };

const c01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const toward = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt));

type Framing = { fov: number; rug: Vector3; size: number; house: Vector3; tall: boolean };

/** where things are in a window of this shape: words on the left and the house on the right, or all of it one above the other */
function frame(W: number, H: number): Framing {
  const a = W / H;
  if (a < 1) {
    const k = c01((a - 0.42) / 0.4);
    return { fov: 48, rug: new Vector3(-0.08, mix(-1.5, -1.25, k), mix(-7.6, -6.2, k)), size: 0.94, house: new Vector3(mix(1.75, 2.9, k), mix(-1.75, -0.5, k), mix(-23, -20, k)), tall: true };
  }
  const k = c01((a - 1) / 0.9);
  // (a phone held sideways: the rug keeps clear of the words)
  const flat = H < 500;
  return { fov: 38, rug: new Vector3(mix(-0.35, -0.75, k) + (flat ? 0.75 : 0), flat ? -0.75 : -0.98, -6.4), size: flat ? 0.84 : 1, house: new Vector3(mix(3.4, 6.3, k), 0.5, -21), tall: false };
}

export class Aloft {
  private readonly gl: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(38, 1, 0.1, 200);
  private readonly rows: { m: ShaderMaterial; mesh: Mesh; wide: number; z: number; rest: number }[] = [];
  private readonly house = new Mesh(new PlaneGeometry(HOUSE.w, HOUSE.h), new MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false }));
  private readonly glow: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly sky: ShaderMaterial;
  private readonly rug = new Group();
  private readonly wool: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly flat: Float32Array;
  private readonly dog = new Group();
  private readonly joints = new Map<string, Group>();
  private at!: Framing;
  /** where the pointer asks the rug to be, and where it is */
  private readonly asked = { x: 0, y: 0 };
  private readonly gone = { x: 0, y: 0, vx: 0 };
  private readonly gaze = { x: 0, y: 0 };
  private wag = 0.4;
  private hop = 1;
  private blink = 2;
  private time = 0;
  /** 0 to 1 once on the way home */
  private flight = -1;
  private readonly start = new Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.12;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;

    this.sky = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uSize: { value: [1, 1] }, uHorizon: { value: 0.5 }, uSun: { value: [0, 0] } },
      vertexShader: "varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 1., 1.); }",
      fragmentShader: /* glsl */ `
        varying vec2 vAt; uniform vec2 uSize; uniform float uHorizon; uniform vec2 uSun;
        void main() {
          float up = (vAt.y - uHorizon) / (1. - uHorizon);
          vec3 c = mix(vec3(1., .77, .55), vec3(.97, .56, .50), smoothstep(-.05, .24, up));
          c = mix(c, vec3(.71, .37, .56), smoothstep(.14, .56, up));
          c = mix(c, vec3(.32, .23, .53), smoothstep(.42, 1.08, up));
          vec2 d = (vAt - uSun) * vec2(uSize.x / uSize.y, 1.);
          float r = length(d);
          c += vec3(1., .55, .22) * (.55 * exp(-r * 4.2) + .35 * exp(-r * 15.));
          c = mix(c, vec3(1., .95, .80), smoothstep(.052, .046, r));
          // (a grain too fine to see, so that the dusk has no steps in it)
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    const sky = new Mesh(new PlaneGeometry(2, 2), this.sky);
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.scene.add(sky);

    for (const [far, , high, haze, dark, from] of ROWS) {
      const m = new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTex: { value: null }, uFrom: { value: from }, uTimes: { value: 1 }, uHaze: { value: haze }, uDark: { value: dark }, uWarm: { value: 0 }, uDeep: { value: far < 20 && far > 5 ? 0.7 : 0 } },
        // the nearer banks go on downwards, as their own reflection, so that a tall window finds no end to them
        vertexShader: "varying vec2 vAt; uniform float uDeep; void main() { vAt = vec2(uv.x, mix(-uDeep, 1., uv.y)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, vAt.y - .5, 0., 1.); }",
        fragmentShader: /* glsl */ `
          varying vec2 vAt; uniform sampler2D uTex; uniform float uFrom; uniform float uTimes; uniform float uHaze; uniform float uDark; uniform float uWarm; uniform float uDeep;
          void main() {
            vec4 t = texture2D(uTex, vec2(uFrom + (vAt.x - .5) * uTimes, .03 + abs(vAt.y - .03)));
            vec3 c = t.rgb;
            // the air between turns far ones into the colour of the sky; near ones are in the shade
            c = mix(c, vec3(1., .70, .56), uHaze);
            c = mix(c, c * c * vec3(.46, .36, .66), uDark);
            c += vec3(.5, .24, .04) * uWarm * (1. - uHaze);
            gl_FragColor = vec4(c, t.a * smoothstep(-uDeep, .07 - uDeep, vAt.y));
          }`,
      });
      const mesh = new Mesh(new PlaneGeometry(1, 1), m);
      mesh.scale.y = high;
      mesh.position.set(0, -SEA - high * 0.1 + high / 2 - far * 0.012, -far);
      mesh.renderOrder = -far;
      this.rows.push({ m, mesh, wide: 0, z: far, rest: mesh.position.y });
      this.scene.add(mesh);
    }
    this.house.renderOrder = -21;
    this.scene.add(this.house);
    // the light in the window, on the evening air
    this.glow = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: 2,
        uniforms: { uOn: { value: 1 } },
        vertexShader: "varying vec2 vAt; void main() { vAt = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: "varying vec2 vAt; uniform float uOn; void main() { float r = length(vAt) * 2.; float a = pow(max(0., 1. - r), 2.6); gl_FragColor = vec4(vec3(1., .55, .18) * a * uOn, 1.); }",
      })
    );
    this.glow.scale.setScalar(6);
    this.glow.renderOrder = -20.5;
    this.scene.add(this.glow);

    const sun = new DirectionalLight(new Color(1, 0.66, 0.42), 5.2);
    sun.position.set(-3.6, 3.6, 5.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 14 });
    sun.shadow.normalBias = 0.012;
    sun.shadow.radius = 5;
    this.rug.add(sun, sun.target);
    this.scene.add(new HemisphereLight(new Color(0.62, 0.5, 1), new Color(1, 0.62, 0.52), 1.5));

    this.wool = new Mesh(new PlaneGeometry(2.55, 1.76, 44, 18).rotateX(-Math.PI / 2), new MeshStandardMaterial({ roughness: 0.95, side: DoubleSide }));
    this.wool.receiveShadow = true;
    this.wool.castShadow = true;
    this.flat = Float32Array.from(this.wool.geometry.getAttribute("position").array);
    this.rug.add(this.wool, this.dog);
    this.scene.add(this.rug);
  }

  async load() {
    const loader = new TextureLoader();
    const picture = async (name: string) => {
      const t = await loader.loadAsync(`${BASE}${name}.webp`);
      return t;
    };
    const [a, b, house, wool, poupie] = await Promise.all([picture("aloft-a"), picture("aloft-b"), picture("aloft-house"), picture("t-rug"), loadRoom(`${BASE}dog.bin`)]);
    const clouds: Record<string, Texture> = { a, b };
    // (as they are painted, without the light sums)
    for (const t of [a, b]) {
      t.wrapS = RepeatWrapping;
      t.minFilter = LinearFilter;
      t.generateMipmaps = false;
    }
    this.rows.forEach((r, i) => (r.m.uniforms.uTex.value = clouds[ROWS[i][1]]));
    house.colorSpace = SRGBColorSpace;
    house.anisotropy = 4;
    this.house.material.map = house;
    wool.colorSpace = SRGBColorSpace;
    wool.magFilter = NearestFilter;
    wool.anisotropy = 8;
    this.wool.material.map = wool;
    this.build(poupie.parts);
    await this.gl.compileAsync(this.scene, this.camera);
  }

  /** Poupie from the room's own model: undone from where she stands there, joint by joint */
  private build(parts: RoomPart[]) {
    const coat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
    // (her joints in the room, scripts/room/dog.py: all turned the same way)
    const [cos, sin] = [0.8139, 0.581];
    const body = [0.1, 0.012, 2.5];
    const pivots: Record<string, [number[], string?]> = {
      dog: [body],
      collar: [body],
      tail: [[0.1895, 0.2197, 2.3746]],
      doghead: [[0.0766, 0.3135, 2.5327]],
      earL: [[-0.0149, 0.5145, 2.488], "doghead"],
      earR: [[0.1487, 0.5145, 2.6047], "doghead"],
      eyeL: [[-0.0367, 0.4157, 2.5761], "doghead"],
      eyeR: [[0.0724, 0.4157, 2.654], "doghead"],
    };
    const back = (x: number, z: number) => [x * cos + z * sin, z * cos - x * sin];
    for (const [name, [p, up]] of Object.entries(pivots)) {
      const g = new Group();
      const from = up ? pivots[up][0] : body;
      const [x, z] = back(p[0] - from[0], p[2] - from[2]);
      g.position.set(x, p[1] - from[1], z);
      this.joints.set(name, g);
      (up ? this.joints.get(up)! : this.dog).add(g);
    }
    for (const { node, geometry } of parts) {
      const joint = this.joints.get(node);
      if (!joint) continue;
      const p = pivots[node][0];
      const at = geometry.getAttribute("position");
      const n = geometry.getAttribute("normal");
      const paint = geometry.getAttribute("aColor");
      const colour = new Float32Array(at.count * 3);
      const normal = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) {
        const [x, z] = back(at.getX(i) - p[0], at.getZ(i) - p[2]);
        at.setXYZ(i, x, at.getY(i) - p[1], z);
        const [nx, nz] = back(n.getX(i), n.getZ(i));
        normal.set([nx, n.getY(i), nz], i * 3);
        colour.set([paint.getX(i) ** 2, paint.getY(i) ** 2, paint.getZ(i) ** 2], i * 3);
      }
      geometry.setAttribute("normal", new BufferAttribute(normal, 3));
      geometry.setAttribute("color", new BufferAttribute(colour, 3));
      geometry.computeBoundingSphere();
      const mesh = new Mesh(geometry, coat);
      mesh.castShadow = mesh.receiveShadow = true;
      joint.add(mesh);
    }
    this.dog.scale.setScalar(1.42);
  }

  size(W: number, H: number, ratio: number) {
    this.at = frame(W, H);
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(W, H, false);
    this.camera.aspect = W / H;
    this.camera.fov = this.at.fov;
    this.camera.updateProjectionMatrix();
    this.sky.uniforms.uSize.value = [W, H];
    const half = Math.tan((this.at.fov * Math.PI) / 360);
    for (const [i, r] of this.rows.entries()) {
      // wide enough for the window, whichever way the camera leans
      r.wide = 2 * (r.z + 3) * half * Math.max(1, W / H) * 1.5;
      r.mesh.scale.x = r.wide;
      // the bank right in front of the rug stays under it
      r.mesh.position.y = r.rest - (r.z === 6.9 ? (this.at.tall ? 0.62 : 0.12) : 0);
      r.m.uniforms.uTimes.value = r.wide / (ROWS[i][2] * SHAPE[ROWS[i][1]]);
    }
    this.house.position.copy(this.at.house);
    this.glow.position.copy(this.window).setZ(this.at.house.z + 0.2);
  }

  private get window() {
    const h = this.at.house;
    return new Vector3(h.x + (LIT[0] - 0.5) * HOUSE.w, h.y + (0.5 - LIT[1]) * HOUSE.h, h.z);
  }

  /** the rug comes towards the pointer: -1 to 1 across the window, and up it */
  ask(x: number, y: number) {
    this.asked.x = x;
    this.asked.y = y;
  }
  /** is Poupie there? */
  touches(x: number, y: number) {
    const p = this.dog.localToWorld(new Vector3(0, 0.3, 0)).project(this.camera);
    return Math.abs(p.x - x) * this.camera.aspect < 0.24 && Math.abs(p.y - y) < 0.24;
  }
  /** she likes it */
  pet() {
    this.wag = 1.4;
    if (this.hop >= 1) this.hop = 0;
  }
  home() {
    if (this.flight >= 0) return;
    this.flight = 0;
    this.wag = 1.4;
    this.start.copy(this.rug.position);
  }

  /** one picture, `dt` seconds after the last */
  frame(dt: number) {
    const t = (this.time += dt);
    const { at, gone, asked } = this;
    if (this.flight >= 0) this.flight = Math.min(1, this.flight + dt / FLIGHT);
    const fly = c01(this.flight);

    // the rug: carried by the air, and by whoever points
    const reach = at.tall ? 0.42 : 1.05;
    const before = gone.x;
    gone.x = toward(gone.x, asked.x * reach, 1.9, dt);
    gone.y = toward(gone.y, asked.y * (asked.y < 0 ? 0.14 : 0.45), 1.9, dt);
    if (dt) gone.vx = toward(gone.vx, (gone.x - before) / dt, 5, dt);
    const go = fly * fly * (2.2 - 1.2 * fly);
    const to = this.window;
    if (this.flight >= 0) {
      // up over the clouds in a curve, and in at the window
      const k = smooth(go);
      this.rug.position.set(mix(this.start.x, to.x, k), mix(this.start.y, to.y - 0.25, k) + Math.sin(k * Math.PI) * 1.1, mix(this.start.z, to.z + 0.6, k));
    } else this.rug.position.set(at.rug.x + gone.x + Math.sin(t * 0.43) * 0.07, at.rug.y + gone.y + Math.sin(t * 0.9) * 0.07, at.rug.z);
    this.rug.scale.setScalar(at.size * mix(1, 0.5, smooth(go)));
    this.rug.rotation.set(0.3 - gone.y * 0.12 + Math.sin(t * 0.7) * 0.03 - go * 0.12, 0.42 - gone.vx * 0.12 + go * 0.42, 0.09 + Math.sin(t * 0.9 - 0.7) * 0.035 - gone.vx * 0.1 + Math.sin(go * Math.PI) * 0.3, "YXZ");
    this.weave(t, fly);
    this.poupie(t, dt, fly);

    // the clouds go by; faster on the way home
    for (const [i, r] of this.rows.entries()) {
      const wide = ROWS[i][2] * SHAPE[ROWS[i][1]];
      r.m.uniforms.uFrom.value = (r.m.uniforms.uFrom.value + (dt * WIND * (1 + Math.sin(fly * Math.PI) * 4)) / wide) % 1;
      r.m.uniforms.uWarm.value = fly * 0.35;
    }

    // the eye leans a little the other way, then goes after them
    const chase = smooth(c01((fly - 0.12) / 0.88)) ** 1.5;
    this.camera.position.set(mix(gone.x * 0.16, to.x, chase), mix(gone.y * 0.12, to.y, chase), mix(0, to.z + 1.1, chase));
    this.camera.lookAt(this.camera.position.x + (gone.x * 0.05) * (1 - chase), this.camera.position.y, this.camera.position.z - 6);
    this.camera.updateMatrixWorld();
    for (const r of this.rows) r.mesh.position.x = this.camera.position.x * 0.98;
    const flicker = 0.92 + Math.sin(t * 2.3) * 0.04 + Math.sin(t * 5.1) * 0.03;
    this.glow.material.uniforms.uOn.value = 0.75 * flicker + chase * 1.6;
    // where the horizon is on the window, for the sky, and the sun beside it
    const h = new Vector3(this.camera.position.x, this.camera.position.y - 0.6, -190).project(this.camera);
    this.sky.uniforms.uHorizon.value = h.y / 2 + 0.5;
    this.sky.uniforms.uSun.value = [at.tall ? 0.14 : 0.09, h.y / 2 + (at.tall ? 0.565 : 0.6)];
    this.gl.render(this.scene, this.camera);
  }

  /** waves run through the wool from its front edge to its back */
  private weave(t: number, fly: number) {
    const p = this.wool.geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, this.wave(this.flat[i * 3], this.flat[i * 3 + 2], t, fly));
    p.needsUpdate = true;
    this.wool.geometry.computeVertexNormals();
  }
  private wave(x: number, z: number, t: number, fly = 0) {
    // the front edge curls up, the back one trails; it is calmest under her paws
    const front = Math.max(0, x - 0.72);
    const back = Math.max(0, -x - 0.35);
    const calm = 0.35 + Math.min(1, Math.abs(x) / 1.1) * 0.65;
    return Math.sin(x * 3.3 - t * (3 + fly * 3) + z * 0.7) * 0.062 * calm + front * front * 0.62 + Math.sin(-x * 4.4 - t * 4.2 + z) * back * 0.11 + Math.sin(z * 2.6 + t * 1.7) * 0.016 - back * back * 0.10;
  }

  private poupie(t: number, dt: number, fly: number) {
    const [x, z] = [-0.1, 0.02];
    const y = (this.wave(x + 0.18, z, t, fly) + this.wave(x - 0.18, z, t, fly) + this.wave(x, z + 0.1, t, fly)) / 3;
    const slope = Math.atan2(this.wave(x + 0.2, z, t, fly) - this.wave(x - 0.2, z, t, fly), 0.4);
    if (this.hop < 1) this.hop = Math.min(1, this.hop + dt / 0.46);
    const up = Math.sin(this.hop * Math.PI);
    const squash = 1 - 0.1 * Math.sin(this.hop * Math.PI * 2) * (this.hop < 1 ? 1 : 0);
    this.dog.position.set(x, y + 0.012 + up * 0.24, z);
    // facing where they go, and half towards the visitor
    this.dog.rotation.set(-slope * 0.8, mix(0.34, 1.35, smooth(fly)), 0, "YXZ");
    this.dog.scale.set(1.42 / Math.sqrt(squash), 1.42 * squash, 1.42 / Math.sqrt(squash));
    const j = (n: string) => this.joints.get(n);
    const head = j("doghead");
    if (!head) return;
    // she looks at the pointer, and from time to time at the lit window
    const home = smooth(c01(Math.sin(t * 0.52) * 5 - 3.4));
    const turn = mix(Math.min(0.05, -0.5 + this.asked.x * 0.7), 0.42 + fly * 0.4, Math.max(home, fly));
    this.gaze.x = toward(this.gaze.x, turn, 4, dt || 1);
    this.gaze.y = toward(this.gaze.y, -this.asked.y * 0.22 - home * 0.12, 4, dt || 1);
    const ask = smooth(c01(Math.sin(t * 0.37 + 1) * 6 - 4.6)) * 0.13;
    head.rotation.copy(new Euler(this.gaze.y, this.gaze.x, ask, "YXZ"));
    // the wind of the flight is in her ears and her tail
    const wind = 0.5 + 0.5 * Math.sin(t * 1.1) * Math.sin(t * 0.43);
    j("earL")?.rotation.set(-0.12 - wind * 0.16 + Math.sin(t * 17) * 0.05 * wind, 0, 0.05 + wind * 0.08);
    j("earR")?.rotation.set(-0.12 - wind * 0.16 + Math.sin(t * 17 + 1.4) * 0.05 * wind, 0, -0.05 - wind * 0.08);
    this.wag = Math.max(0.35, this.wag - dt * 0.4);
    j("tail")?.rotation.set(0, 0, Math.sin(t * (7 + this.wag * 9)) * (0.12 + this.wag * 0.34));
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.6 + Math.random() * 4;
    const shut = this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0;
    for (const n of ["eyeL", "eyeR"]) j(n)?.scale.setY(Math.max(0.1, 1 - shut));
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose();
      const of = m.material as (MeshStandardMaterial & { uniforms?: { uTex?: { value: Texture | null } } }) | undefined;
      of?.map?.dispose();
      of?.uniforms?.uTex?.value?.dispose();
      of?.dispose();
    });
    this.gl.dispose();
  }
}
