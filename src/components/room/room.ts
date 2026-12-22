import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  Box3,
  Color,
  DirectionalLight,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearSRGBColorSpace,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  OrthographicCamera,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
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
import type { RoomFile } from "./load";
import { fur, glass, LightMix, picture, surface, type Shared } from "./surface";

void ACESFilmicToneMapping;
void MeshBasicMaterial;

/**
 * Elliot's room, running. Everything that moves in it lives here: the
 * camera, the light, the record, the globe and Poupie.
 */

export type Place = "home" | "work" | "blog" | "now" | "atlas" | "contact";
export type Lamp = "lantern" | "shelf" | "desk" | "neon";
type Shot = { eye: [number, number, number]; look: [number, number, number]; fov: number; lean?: number };

/** where you stand for each app */
const SHOTS: Record<Place, Shot> = {
  home: { eye: [0.1, 1.66, 7.5], look: [0.02, 1.33, 0], fov: 37, lean: 1 },
  work: { eye: [1.99, 1.17, 1.5], look: [2.08, 1.08, 0.3], fov: 36, lean: 0.25 },
  blog: { eye: [-2.1, 1.66, 2.5], look: [-2.26, 1.58, 0.2], fov: 42, lean: 0.4 },
  now: { eye: [-1.72, 1.45, 2.25], look: [-2.76, 0.8, 1.62], fov: 42, lean: 0.35 },
  atlas: { eye: [1.62, 1.32, 3.2], look: [2.5, 0.84, 1.98], fov: 38, lean: 0.35 },
  contact: { eye: [1.05, 1.52, 1.55], look: [1.13, 1.0, 0.4], fov: 38, lean: 0.3 },
};

/** what can be opened, switched or petted: a box round each, in metres */
export const SPOTS = {
  blog: [-2.94, 1.08, 0, -1.6, 2.74, 0.36],
  work: [1.85, 0.78, 0.2, 2.36, 1.27, 0.78],
  contact: [0.86, 0.78, 0.15, 1.42, 1.34, 0.72],
  now: [-2.96, 0.64, 0.7, -2.46, 1.12, 2.0],
  atlas: [2.06, 0.3, 1.62, 2.88, 1.14, 2.4],
  poupie: [0.2, 0.02, 2.35, 0.86, 0.46, 3.18],
  lantern: [0.41, 2.28, 2.09, 0.83, 2.72, 2.51],
  neon: [1.0, 2.08, 0.02, 2.9, 2.36, 0.12],
} as const;
export type Spot = keyof typeof SPOTS;

const LAMPS: Lamp[] = ["lantern", "shelf", "desk", "neon"];
const LAMP_LEVEL: Record<Lamp, number> = { lantern: 0.3, shelf: 1, desk: 1.05, neon: 1.15 };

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
const toward = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt));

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
  private readonly furs: ShaderMaterial[] = [];
  private readonly shells: Mesh[] = [];
  private readonly glow: Record<"neon" | "lantern" | "lampglow", ShaderMaterial>;
  private readonly view: ShaderMaterial;
  private readonly pm: PMREMGenerator;
  private env: WebGLRenderTarget | null = null;
  private envDue = 0;
  private envAt = -1e9;
  private exposure = 1;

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
  private lasts = 1.7;
  private readonly pointer = new Vector2();
  private readonly lean = new Vector2();
  pan = 0;
  private panNow = 0;
  private W = 1;
  private H = 1;
  private readonly eye = new Vector3();
  private readonly look = new Vector3();

  // Poupie
  private readonly gaze = new Vector2();
  private blink = 2;
  private wag = 0;
  private asleep = 0;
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
    gl.shadowMap.type = PCFSoftShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.info.autoReset = false;

    const n = file.groups.length;
    this.weights = file.groups.map(() => new Vector3());
    this.shared = {
      uWeight: { value: this.weights },
      uPeak: { value: file.groups.map((g) => file.vpeak[g]) },
      uBoxMin: { value: new Vector3(-3, 0, 0) },
      uBoxMax: { value: new Vector3(3, 3.05, 8.4) },
      uBoxAt: { value: new Vector3(0.2, 1.45, 3.4) },
      uMeanLight: { value: 0.2 },
      uTime: { value: 0 },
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

    const glowing = (hot: [number, number, number], paper: boolean) =>
      new ShaderMaterial({
        uniforms: { uOn: { value: 1 }, uTint: { value: new Vector3(...hot) }, uDay: { value: new Vector3() }, uTime: this.shared.uTime },
        vertexShader: "varying vec3 vN, vV; varying float vY; void main(){ vec4 w = modelMatrix*vec4(position,1.); vN = normal; vV = cameraPosition - w.xyz; vY = position.y; gl_Position = projectionMatrix*viewMatrix*w; }",
        fragmentShader: paper
          ? `varying vec3 vN, vV; varying float vY; uniform vec3 uTint, uDay; uniform float uOn;
             void main(){ vec3 n = normalize(vN); float f = max(dot(n, normalize(vV)), 0.); float rib = .9 + .1*sin(vY*430.);
               vec3 c = uDay * (.55 + .45*n.y*.5 + .2*f) + uTint * uOn * (.35 + .95*pow(f, 1.4)) * rib; gl_FragColor = vec4(c, 1.); }`
          : `varying vec3 vN, vV; uniform vec3 uTint, uDay; uniform float uOn;
             void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.); vec3 off = vec3(.75,.6,.56)*uDay + pow(1.-f, 3.)*uDay;
               vec3 c = mix(off, uTint*5. + vec3(3.2,1.9,1.5)*pow(f, 2.2), uOn); gl_FragColor = vec4(c, 1.); }`,
      });
    this.glow = { neon: glowing([1, 0.15, 0.055], false), lantern: glowing([2.1, 1.3, 0.66], true), lampglow: glowing([3.4, 1.7, 0.66], true) };

    this.view = new ShaderMaterial({
      uniforms: { uTex: { value: picture("/studio/day.png", { srgb: true, pixel: true }) }, uGain: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform sampler2D uTex; uniform float uGain; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(uTex, vUv).rgb*uGain, 1.); }",
    });

    this.furnish(n);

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
      { uTex: { value: null }, uBloom: { value: null }, uSeed: { value: 0 }, uAspect: { value: 1.6 }, uDim: { value: 0 } },
      `uniform sampler2D uTex, uBloom; uniform float uSeed, uAspect, uDim; varying vec2 vUv;
       float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
       void main(){
         vec3 c = texture2D(uTex, vUv).rgb + texture2D(uBloom, vUv).rgb*.16;
         vec2 q = (vUv - .5)*vec2(min(uAspect, 1.4), 1.);
         c *= 1. - dot(q, q)*.42; c *= 1. - uDim;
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
  private furnish(groups: number) {
    const { file, o } = this;
    const materials = new Map<string, Material>();
    const aniso = Math.min(this.gl.capabilities.getMaxAnisotropy(), o.small ? 4 : 8);
    const pane = glass();
    const skin = o.small ? 12 : 20;
    const parent = (node: string): Group | Scene => this.joint(node)?.group ?? this.scene;
    for (const p of file.parts) {
      let m: Material;
      const key = `${p.mat}|${p.mapped}`;
      if (p.mat === "glass") m = pane;
      else if (p.mat === "view") m = this.view;
      else if (p.mat === "neon" || p.mat === "lantern" || p.mat === "lampglow") m = this.glow[p.mat];
      else if (p.mat === "fur") {
        const f = fur(this.shared, groups, skin);
        const long = { ear: 0.0022, doghead: 0.0042, tail: 0.0085, lid: 0.0012 }[p.node.replace(/[LR]$/, "")] ?? 0.0075;
        f.uniforms.uLong.value = long;
        f.uniforms.uDense.value = p.node === "dog" ? 620 : 820;
        this.furs.push(f);
        const g = new InstancedBufferGeometry();
        g.index = p.geometry.index;
        for (const [k, a] of Object.entries(p.geometry.attributes)) g.setAttribute(k, a);
        g.setAttribute("aHair", new InstancedBufferAttribute(new Float32Array(skin), 1));
        g.instanceCount = skin;
        const mesh = new Mesh(g, f);
        mesh.frustumCulled = false;
        this.shells.push(mesh);
        parent(p.node).add(mesh);
        // the shadow is the skin's alone
        const cast = new Mesh(p.geometry, new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
        cast.castShadow = true;
        parent(p.node).add(cast);
        continue;
      } else {
        m = materials.get(key) ?? surface(file, p.mat, o.base, p.mapped, this.mix, this.shared, aniso);
        materials.set(key, m);
      }
      const mesh = new Mesh(p.geometry, m);
      mesh.name = `${p.node}/${p.mat}`;
      const lit = !["glass", "view", "neon", "lantern", "lampglow"].includes(p.mat);
      mesh.castShadow = lit;
      mesh.receiveShadow = lit;
      if (p.mat === "glass") mesh.renderOrder = 5;
      parent(p.node).add(mesh);
      const list = this.parts.get(p.node) ?? [];
      list.push(mesh);
      this.parts.set(p.node, list);
    }
  }

  private joint(node: string): Joint | undefined {
    const have = this.joints.get(node);
    if (have) return have;
    const at = this.file.pivots.get(node);
    if (!at || node === "view" || node === "room") return;
    const j = new Joint(at);
    this.joints.set(node, j);
    const up = /^(ear|eye|lid)/.test(node) ? "doghead" : node === "disc" || node === "arm" || node === "label" ? "turntable" : null;
    (up ? this.joint(up)!.group : this.scene).add(j.group);
    j.apply();
    return j;
  }

  /** swap the picture on something: the screen, the letter, a cover */
  show(material: string, t: Texture) {
    this.scene.traverse((x) => {
      const m = (x as Mesh).material as { name?: string; map?: Texture; needsUpdate?: boolean } | undefined;
      if (m?.name === material && "map" in m) {
        m.map = t;
        m.needsUpdate = true;
      }
    });
    this.stale = true;
  }
  outside(t: Texture) {
    this.view.uniforms.uTex.value = t;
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

  /** a shot, opened up or panned so the room fits this window */
  private frameShot(s: Shot): Shot {
    const a = this.W / this.H;
    const home = s === SHOTS.home;
    // keep at least this much of the scene across
    const across = home ? 1.5 : 1.15;
    if (a >= across) return s;
    const half = Math.tan((s.fov * Math.PI) / 360) * across;
    const fov = Math.min(home ? 47 : 62, (Math.atan(half / a) * 360) / Math.PI);
    if (!home) return { ...s, fov };
    // a phone held upright sees a third of the room: a swipe looks along it
    const x = this.panNow * 1.95;
    return { eye: [s.eye[0] + x * 0.62, s.eye[1], s.eye[2]], look: [s.look[0] + x, s.look[1], s.look[2]], fov, lean: s.lean };
  }

  go(p: Place, now = false) {
    if (p === this.at && this.travel >= 1) return;
    const k = smooth(Math.min(1, this.travel));
    const a = this.frameShot(this.from);
    const b = this.frameShot(this.to);
    const l = (u: number[], v: number[]) => u.map((q, i) => q + (v[i] - q) * k) as [number, number, number];
    this.from = this.travel >= 1 ? this.to : { eye: l(a.eye, b.eye), look: l(a.look, b.look), fov: a.fov + (b.fov - a.fov) * k };
    this.at = p;
    this.to = SHOTS[p];
    this.travel = now || this.o.calm ? 1 : 0;
    this.stale = true;
  }
  get moving() {
    return this.travel < 1;
  }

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
    for (const f of this.furs) {
      f.uniforms.uSun.value.set(h.direct.r, h.direct.g, h.direct.b);
      f.uniforms.uSunDir.value.copy(h.toward);
    }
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
  private auto(l: Lamp) {
    return l === "neon" ? 0.6 + 0.4 * this.hour.evening : this.hour.evening;
  }
  private goal(l: Lamp) {
    const h = this.hand[l];
    return h == null ? this.auto(l) : h ? 1 : 0;
  }

  private relight() {
    const { file, hour: h, weights } = this;
    file.groups.forEach((g, i) => {
      const w = weights[i];
      if (g === "sky" || g === "flat" || g === "sun") w.copy(h.weight[g]);
      else w.setScalar(this.lampOn[g as Lamp] * LAMP_LEVEL[g as Lamp]);
    });
    const day = h.weight.flat.clone().multiplyScalar(0.5).addScaledVector(h.weight.sky, 0.32);
    for (const m of Object.values(this.glow)) m.uniforms.uDay.value.copy(day);
    this.glow.neon.uniforms.uOn.value = this.lampOn.neon;
    this.glow.lantern.uniforms.uOn.value = this.lampOn.lantern;
    this.glow.lampglow.uniforms.uOn.value = this.lampOn.shelf;
    this.view.uniforms.uGain.value = h.view;
    this.exposure = h.exposure;
    const mean = 0.16 * h.weight.sky.y + 0.3 * h.weight.flat.y + 0.03 * h.weight.sun.y + 0.12 * this.lampOn.lantern + 0.04 * (this.lampOn.shelf + this.lampOn.desk) + 0.02 * this.lampOn.neon;
    this.shared.uMeanLight.value = mean;
    this.mixDue = true;
    this.envDue = 1;
    this.stale = true;
  }
  private mixDue = true;

  private reflect() {
    const hide = [...this.shells];
    hide.forEach((m) => (m.visible = false));
    const old = this.env;
    this.env = this.pm.fromScene(this.scene, 0, 0.05, 30, { size: this.o.small ? 128 : 256, position: this.shared.uBoxAt.value });
    this.scene.environment = this.env.texture;
    hide.forEach((m) => (m.visible = true));
    old?.dispose();
  }

  private poupie(now: number, dt: number) {
    const j = (n: string) => this.joints.get(n);
    const head = j("doghead");
    const body = j("dog");
    if (!head || !body) return;
    const night = this.hour.elevation < -8 && this.wag < 0.05;
    this.asleep = toward(this.asleep, night ? 1 : 0, night ? 0.5 : 2.5, dt);
    const z = this.asleep;
    // look where the visitor points, or at the visitor
    const at = new Vector3().setFromMatrixPosition(head.pivot);
    const see = new Vector3(this.pointer.x, this.pointer.y, 0.6).unproject(this.camera);
    see.sub(this.camera.position).normalize().multiplyScalar(at.distanceTo(this.camera.position) * 0.55).add(this.camera.position);
    const d = see.sub(at).applyMatrix4(new Matrix4().extractRotation(head.pivot).invert()).normalize();
    const yaw = Math.max(-1, Math.min(1, Math.atan2(d.x, d.z))) * (1 - z);
    const pitch = Math.max(-0.45, Math.min(0.5, -Math.asin(d.y))) * (1 - z);
    this.gaze.x = toward(this.gaze.x, yaw, 5, dt);
    this.gaze.y = toward(this.gaze.y, pitch, 5, dt);
    const breath = Math.sin(now * (z > 0.5 ? 0.0016 : 0.0026));
    head.turn.setFromEuler(new Euler(this.gaze.y + z * 0.32, this.gaze.x + z * 0.5, this.gaze.x * -0.16 + z * 0.12 + this.wag * Math.sin(now * 0.004) * 0.16, "YXZ"));
    head.shift.set(0, -0.152 * z + breath * 0.0012, 0.085 * z);
    head.apply();
    body.scale.set(1 + breath * 0.006, 1 + breath * 0.009, 1);
    body.apply();
    this.blink -= dt;
    if (this.blink < -0.16) this.blink = 1.5 + Math.random() * 4.5;
    const shut = Math.max(z, this.blink < 0 ? Math.sin((-this.blink / 0.16) * Math.PI) : 0);
    this.twitch = Math.max(0, this.twitch - dt * 3);
    if (Math.random() < dt * 0.12) this.twitch = 1;
    for (const [side, s] of [["L", -1], ["R", 1]] as const) {
      const lid = j(`lid${side}`);
      lid?.turn.setFromEuler(new Euler(shut * 2.55, 0, 0));
      lid?.apply();
      const ear = j(`ear${side}`);
      ear?.turn.setFromEuler(new Euler(0.12 * z - (s > 0 ? this.twitch : 0) * Math.sin(now * 0.03) * 0.16 - this.wag * 0.1, 0, 0));
      ear?.apply();
    }
    this.wag = Math.max(0, this.wag - dt * 0.35);
    const tail = j("tail");
    tail?.turn.setFromEuler(new Euler(z * 0.7, Math.sin(now * (this.wag > 0.02 ? 0.022 : 0.0035)) * (0.08 + this.wag * 0.75) * (1 - z), 0));
    tail?.apply();
  }
  /** someone said hello to the dog */
  pet() {
    this.wag = 1;
    this.stale = true;
  }

  frame(now: number, dt: number) {
    const calm = this.o.calm;
    if (!this.hour) return false;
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
    if (changed) this.relight();
    this.shared.uTime.value = now / 1000;

    if (this.travel < 1) this.travel = Math.min(1, this.travel + dt / this.lasts);
    this.panNow = calm ? this.pan : toward(this.panNow, this.pan, 7, dt);
    this.lean.x = calm ? 0 : toward(this.lean.x, this.pointer.x, 3, dt);
    this.lean.y = calm ? 0 : toward(this.lean.y, this.pointer.y, 3, dt);
    const k = smooth(this.travel);
    const a = this.frameShot(this.from);
    const b = this.frameShot(this.to);
    const cam = this.camera;
    const lean = (a.lean ?? 0.4) + ((b.lean ?? 0.4) - (a.lean ?? 0.4)) * k;
    this.eye.fromArray(a.eye).lerp(new Vector3(...b.eye), k);
    this.look.fromArray(a.look).lerp(new Vector3(...b.look), k);
    // the way there bows a little, like a step rather than a zoom
    this.eye.y += Math.sin(k * Math.PI) * 0.12;
    cam.position.copy(this.eye).add(new Vector3(this.lean.x * 0.34 * lean, this.lean.y * 0.13 * lean, 0));
    cam.fov = a.fov + (b.fov - a.fov) * k;
    cam.lookAt(this.look);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    if (!calm) {
      this.poupie(now, dt);
      const speed = this.spinning ? 3.49 : 0;
      this.spin += speed * dt;
      const disc = this.joints.get("disc");
      if (disc && speed) {
        disc.turn.setFromEuler(new Euler(0, -this.spin, 0));
        disc.apply();
      }
      const earth = this.joints.get("earth");
      if (earth) {
        earth.turn.setFromEuler(new Euler(0, now * 0.00004 + this.earthTurn, 0));
        earth.apply();
      }
    } else if (this.stale) this.poupie(0, 10);
    this.draw(now);
    this.stale = false;
    return true;
  }
  earthTurn = 0;

  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = m;
    this.gl.setRenderTarget(to);
    this.gl.render(this.flatScene, this.flatCam);
  }

  private draw(now: number) {
    const { gl, bloom } = this;
    gl.info.reset();
    if (this.mixDue) {
      this.mix.run(gl);
      this.mixDue = false;
    }
    // reflections follow the light, but not at every step of a fade
    if (this.envDue && (now - this.envAt > 260 || now < this.envAt)) {
      this.envAt = now;
      this.envDue = 0;
      this.reflect();
    }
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
    this.finish.uniforms.uSeed.value = this.o.calm ? 0 : (now % 1000) / 10;
    gl.toneMappingExposure = this.exposure;
    this.pass(this.finish, null);
  }
  private readonly wide: WebGLRenderTarget[] = [];

  /** where something stands on screen, in CSS px; null when it's out of sight */
  rect(s: Spot): { x: number; y: number; w: number; h: number } | null {
    const b = SPOTS[s];
    const v = new Vector3();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      v.set(b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]).project(this.camera);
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

  dispose() {
    this.scene.traverse((x) => (x as Mesh).geometry?.dispose());
    this.env?.dispose();
    this.pm.dispose();
    this.mix.dispose();
    this.rt?.dispose();
    [...this.bloom, ...this.wide].forEach((b) => b?.dispose());
    this.gl.dispose();
  }
}

export const colour = (c: string) => new Color(c);
export const bounds = (s: Spot) => new Box3(new Vector3(...(SPOTS[s].slice(0, 3) as [number, number, number])), new Vector3(...(SPOTS[s].slice(3) as [number, number, number])));
