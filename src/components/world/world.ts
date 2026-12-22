import * as THREE from "three";
import type { SkyLight } from "../os/wallpaper/light";
import { horizon, mountains, toulouse } from "./toulouse";
import * as S from "./shaders";

/**
 * The city, live. It renders at art resolution (one texel per art pixel,
 * upscaled by CSS), under the sun and moon where they are over Toulouse:
 *   reflection (the scene from under the water) → scene + depth → ink,
 *   haze and dither, to the canvas.
 * Everything between two frames is in `Shot`s: where the camera stands and
 * looks for each place. Places add their own sets with `add`.
 */

export type View = { eye: [number, number, number]; look: [number, number, number]; fov: number };
/** a place's framing, and its own one for a screen taller than wide */
export type Shot = View & { tall?: View };
export type Actor = {
  group: THREE.Group;
  /** seconds since the start, seconds since the last frame */
  tick?: (t: number, dt: number) => void;
  light?: (l: SkyLight, dark: number) => void;
  /** what can be pointed at */
  targets?: THREE.Object3D[];
};

const lin = (c: readonly number[], k = 1 / 255) => new THREE.Vector3(...c.map((v) => Math.pow(Math.max(0, v * k), 2.2)));
const rad = Math.PI / 180;
/** azimuth from north, clockwise → the city's axes (looking south, west is +x) */
const dirOf = (elevation: number, azimuth: number) => {
  const a = (azimuth - 180) * rad, e = elevation * rad;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};
/** the same, drawn: the whole day's arc folded into the strip of sky a south-facing window shows */
const HOME_TURN = 4.7;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class World {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.5, 2400);
  readonly material: THREE.MeshLambertMaterial;
  private gl: THREE.WebGLRenderer;
  private main: THREE.WebGLRenderTarget;
  private mirror: THREE.WebGLRenderTarget;
  private mirrorCam = new THREE.PerspectiveCamera();
  private sun = new THREE.DirectionalLight(0xffffff, 1);
  private air = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private lampGlow = { value: 0 };
  private clock = { value: 0 };
  private sky: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private water: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private post: THREE.ShaderMaterial;
  private quad = new THREE.Scene();
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private actors = new Set<Actor>();
  private last: SkyLight | null = null;
  private from: View | null = null;
  private to: View;
  private now: View;
  private shot: Shot;
  private began = 0;
  private lasts = 1;
  private arrived: (() => void) | null = null;
  /** the pointer, −1…1, eased; and a drag's turn */
  private lean = { x: 0, y: 0, tx: 0, ty: 0 };
  private ray = new THREE.Raycaster();
  private sunDir = new THREE.Vector3(0, 1, 0);
  private W = 1;
  private H = 1;
  still = false;
  /** 0…1 on the way into the clouds */
  veil = 0;
  /** degrees of sky the arc may use: half the width of the view */
  private reach = 30;

  constructor(canvas: HTMLCanvasElement, first: Shot) {
    this.shot = first;
    this.to = this.now = first;
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false }));
    gl.setPixelRatio(1);
    gl.autoClear = true;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    gl.info.autoReset = true;

    const rt = (depth: boolean) =>
      new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, ...(depth && { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }) });
    this.main = rt(true);
    this.mirror = rt(false);

    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
    this.skin(this.material);
    this.sky = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 3),
      new THREE.ShaderMaterial({
        vertexShader: S.skyVert,
        fragmentShader: S.skyFrag,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uSky: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
          uGlow: { value: new THREE.Vector3() },
          uGlowAmt: { value: 1 },
          uSun: { value: new THREE.Vector3(0, 1, 0) },
          uMoon: { value: new THREE.Vector3(0, -1, 0) },
          uMoonPhase: { value: 0.5 },
          uStars: { value: 0 },
          uTime: this.clock,
          uCloud: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
          uCover: { value: 0.3 },
        },
      })
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 1500).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        vertexShader: S.waterVert,
        fragmentShader: S.waterFrag,
        uniforms: {
          uTex: { value: this.mirror.texture },
          uMirror: { value: new THREE.Matrix4() },
          uDeep: { value: new THREE.Vector3() },
          uGlow: { value: new THREE.Vector3() },
          uSun: { value: this.sunDir },
          uTime: this.clock,
          uEye: { value: new THREE.Vector3() },
          uGlint: { value: 1 },
        },
      })
    );
    this.water.position.z = 230;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0012;
    this.sun.shadow.normalBias = 0.35;
    gl.shadowMap.autoUpdate = false;
    this.scene.add(this.sky, this.water, this.sun, this.sun.target, this.air);

    for (const [geo, shadow] of [[toulouse(), true], [horizon(), false], [mountains(), false]] as const) {
      const m = new THREE.Mesh(geo, this.material);
      m.castShadow = m.receiveShadow = shadow;
      m.matrixAutoUpdate = false;
      this.scene.add(m);
    }

    this.post = new THREE.ShaderMaterial({
      vertexShader: S.postVert,
      fragmentShader: S.postFrag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uColor: { value: this.main.texture },
        uDepth: { value: this.main.depthTexture },
        uPx: { value: new THREE.Vector2() },
        uNear: { value: 0.5 },
        uFar: { value: 2400 },
        uFog: { value: new THREE.Vector3() },
        uFogFar: { value: 1100 },
        uInk: { value: new THREE.Vector3() },
        uFade: { value: 0 },
        uVeil: { value: new THREE.Vector3() },
        uRain: { value: 0 },
        uWind: { value: 0 },
        uTime: this.clock,
      },
    });
    const full = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    full.frustumCulled = false;
    this.quad.add(full);
  }

  /** gives a Lambert material the city's brick, leaves and lit windows */
  skin<M extends THREE.MeshLambertMaterial>(m: M) {
    m.onBeforeCompile = (s) => {
      s.uniforms.uDark = this.lampGlow;
      s.uniforms.uLamp = { value: new THREE.Vector3(1, 0.62, 0.24) };
      s.uniforms.uClock = this.clock;
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${S.skinVertPars}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${S.skinVert}`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\n${S.skinFragPars}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n${S.skinFrag}`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${S.skinGlow}`);
    };
    return m;
  }

  add(a: Actor) {
    this.actors.add(a);
    this.scene.add(a.group);
    if (this.last) a.light?.(this.last, this.lampGlow.value);
    this.gl.shadowMap.needsUpdate = true;
    return () => {
      this.actors.delete(a);
      this.scene.remove(a.group);
      a.group.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m !== this.material) m.dispose();
        }
      });
      this.gl.shadowMap.needsUpdate = true;
    };
  }

  size(W: number, H: number) {
    if (W === this.W && H === this.H) return;
    this.W = W;
    this.H = H;
    this.gl.setSize(W, H, false);
    this.main.setSize(W, H);
    this.mirror.setSize(Math.ceil(W * 0.75), Math.ceil(H * 0.75));
    this.camera.aspect = W / H;
    if (!this.from) this.now = this.to = this.framed(this.shot);
    (this.post.uniforms.uPx.value as THREE.Vector2).set(1 / W, 1 / H);
    const tall = this.framed(this.shot).fov * (W / H < 0.8 && !this.shot.tall ? 1.42 : 1);
    this.reach = Math.atan(Math.tan((Math.min(78, tall) / 2) * rad) * (W / H)) / rad;
    if (this.last) this.light(this.last);
  }

  light(l: SkyLight) {
    this.last = l;
    const dark = Math.min(1, l.stars + l.twilight * 0.6);
    this.lampGlow.value = dark;
    const s = this.sky.material.uniforms;
    const seen = this.drawn(l.sun.elevation, l.sun.azimuth);
    l.sky.forEach((c, i) => (s.uSky.value[i] as THREE.Vector3).copy(lin(c)));
    s.uGlow.value.copy(lin(l.glow));
    s.uGlowAmt.value = 0.45 + l.glowAmt;
    this.sunDir.copy(dirOf(l.sun.elevation, l.sun.azimuth));
    s.uSun.value.copy(seen);
    const moon = dirOf(l.moon.elevation, l.moon.azimuth);
    s.uMoon.value.copy(this.drawn(l.moon.elevation, l.moon.azimuth));
    s.uMoonPhase.value = l.moon.phase;
    s.uStars.value = l.stars;
    (Array.isArray(l.cloud[0]) ? (l.cloud as unknown as number[][]) : [l.cloud as unknown as number[]]).slice(0, 3).forEach((c, i) => s.uCloud.value[i].copy(lin(c)));

    // key light: the sun, or the moon once it has gone; low suns still rake
    const night = l.sun.elevation < -4;
    const key = night ? (moon.y > 0.1 ? moon : new THREE.Vector3(-0.35, 0.8, 0.45)) : this.sunDir.clone();
    key.y = Math.max(key.y, 0.16);
    key.normalize();
    // looking south, the fronts are in shade at noon: the key leans a little toward the viewer
    if (!night) key.add(new THREE.Vector3(0, 0, 0.42)).normalize();
    const [sx, sz, r] = this.spot;
    this.sun.position.copy(key).multiplyScalar(420).add(new THREE.Vector3(sx, 0, sz));
    this.sun.target.position.set(sx, 0, sz);
    this.sun.target.updateMatrixWorld();
    const cam = this.sun.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 60;
    cam.far = 820;
    cam.updateProjectionMatrix();
    // a low sun is gold on brick, never red: half its colour goes back to white
    const peak = Math.max(...l.sunTint, 0.01);
    const tint = l.sunTint.map((v) => v * 0.38 + peak * 0.62);
    if (night) {
      this.sun.color.setRGB(0.42, 0.52, 0.95);
      this.sun.intensity = 0.55;
    } else {
      this.sun.color.setRGB(Math.max(0.2, tint[0]), Math.max(0.14, tint[1]), Math.max(0.1, tint[2]));
      this.sun.intensity = 2.7 * Math.max(0.35, l.sunUp);
    }
    const top = lin(l.sky[1]).lerp(lin(l.sky[3]), 0.4);
    const grey = top.x * 0.3 + top.y * 0.59 + top.z * 0.11;
    top.lerp(new THREE.Vector3(grey * 0.92, grey * 0.95, grey * 1.2), l.twilight * 0.8);
    const bounce = lin(l.sky[4]).lerp(lin(l.water), 0.5);
    bounce.lerp(new THREE.Vector3(grey, grey * 0.92, grey * 1.1), l.twilight * 0.6);
    this.air.color.setRGB(top.x, top.y, top.z);
    this.air.groundColor.setRGB(bounce.x, bounce.y, bounce.z);
    const lum = top.x * 0.3 + top.y * 0.59 + top.z * 0.11;
    this.air.intensity = Math.min(9, (night ? 0.34 : 1.25 + l.sunUp * 0.7) / Math.max(0.03, lum));

    const w = this.water.material.uniforms;
    w.uSun.value = night ? s.uMoon.value : seen;
    w.uDeep.value.copy(lin(l.water)).multiplyScalar(0.8);
    w.uGlow.value.copy(night ? new THREE.Vector3(0.6, 0.66, 0.8) : lin(l.glow));
    w.uGlint.value = night ? 0.35 : 0.4 + l.twilight * 0.9;
    this.post.uniforms.uFog.value.copy(lin(l.sky[3]).lerp(lin(l.sky[4]), 0.4));
    this.post.uniforms.uVeil.value.copy(lin(l.sky[4]).lerp(new THREE.Vector3(1, 1, 1), night ? 0.05 : 0.55));
    this.post.uniforms.uInk.value.copy(lin(l.sky[0]).multiplyScalar(0.3)).lerp(new THREE.Vector3(0.02, 0.008, 0.03), 0.5);
    for (const a of this.actors) a.light?.(l, dark);
    this.gl.shadowMap.needsUpdate = true;
  }

  private framed(s: Shot): View {
    return this.H > this.W * 1.2 && s.tall ? s.tall : s;
  }

  /** where a body is drawn, as a direction */
  drawn(elevation: number, azimuth: number) {
    const e = elevation >= 0 ? 20 * Math.sqrt(Math.min(1, elevation / 72)) : elevation * 0.6;
    return dirOf(e, 180 + HOME_TURN + ((azimuth - 180) / 125) * this.reach * 0.9);
  }

  /** and where that falls on the canvas, in its own pixels */
  onSky(elevation: number, azimuth: number) {
    const v = this.drawn(elevation, azimuth).multiplyScalar(1000).add(this.camera.position).project(this.camera);
    return { x: (v.x / 2 + 0.5) * this.W, y: (0.5 - v.y / 2) * this.H };
  }
  /** the drawn sun's radius, in canvas pixels */
  get sunSize() {
    return (Math.tan(1.775 * rad) / Math.tan((this.camera.fov / 2) * rad)) * (this.H / 2);
  }

  weather(cover: number, rain: number, fog: number, wind: number) {
    this.sky.material.uniforms.uCover.value = cover;
    this.post.uniforms.uRain.value = rain;
    this.post.uniforms.uWind.value = wind;
    this.post.uniforms.uFogFar.value = 1100 - fog * 860;
  }

  /** which part of town the shadows are drawn for: x, z and reach in metres */
  shade(x: number, z: number, reach: number) {
    this.spot = [x, z, reach];
    if (this.last) this.light(this.last);
  }
  private spot: [number, number, number] = [0, -30, 200];

  /** move to a shot; resolves on arrival (at once with `cut`, or when nothing moves) */
  go(shot: Shot, seconds = 1.6, cut = false) {
    this.arrived?.();
    this.shot = shot;
    const view = this.framed(shot);
    if (cut || this.still) {
      this.from = null;
      this.now = this.to = view;
      return Promise.resolve();
    }
    this.from = this.now;
    this.to = view;
    this.began = performance.now();
    this.lasts = seconds;
    return new Promise<void>((r) => (this.arrived = r));
  }

  get moving() {
    return this.from != null || Math.abs(this.lean.tx - this.lean.x) + Math.abs(this.lean.ty - this.lean.y) > 0.004;
  }

  leanTo(x: number, y: number) {
    this.lean.tx = x;
    this.lean.ty = y;
  }

  /** what's under a point (−1…1 on both axes, y up) */
  pick(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const list = [...this.actors].flatMap((a) => (a.group.visible ? (a.targets ?? []) : []));
    return this.ray.intersectObjects(list, true)[0] ?? null;
  }

  /** a point of the city on the canvas, 0…1 from its top left (null when behind the camera) */
  place(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    return v.z > 1 ? null : { x: v.x / 2 + 0.5, y: 0.5 - v.y / 2 };
  }

  shadows() {
    this.gl.shadowMap.needsUpdate = true;
  }

  private pose(ms: number, dt: number) {
    if (this.from) {
      const t = Math.min(1, (ms - this.began) / 1000 / this.lasts);
      const k = ease(t);
      const { from, to } = this;
      const mix = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];
      const eye = mix(from.eye, to.eye);
      // rise over the roofs on the way, more on the longer journeys
      eye[1] += Math.sin(Math.PI * k) * Math.min(26, Math.hypot(to.eye[0] - from.eye[0], to.eye[2] - from.eye[2]) * 0.12);
      this.now = { eye, look: mix(from.look, to.look), fov: from.fov + (to.fov - from.fov) * k };
      if (t >= 1) {
        this.now = to;
        this.from = null;
        this.arrived?.();
        this.arrived = null;
      }
    }
    const l = this.lean;
    const f = this.still ? 1 : 1 - Math.exp(-dt * 4);
    l.x += (l.tx - l.x) * f;
    l.y += (l.ty - l.y) * f;
    const { eye, look, fov } = this.now;
    const c = this.camera;
    c.fov = c.aspect < 0.8 ? (this.shot.tall ? fov : Math.min(78, fov * 1.42)) : c.aspect < 1.3 ? fov * 1.12 : fov;
    const reach = Math.hypot(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]);
    c.position.set(eye[0] + l.x * reach * 0.035, eye[1] + l.y * reach * 0.018, eye[2]);
    c.lookAt(look[0], look[1], look[2]);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  frame(ms: number, dt: number) {
    if (!this.last) return false;
    this.clock.value = this.still ? 12 : ms / 1000;
    for (const a of this.actors) if (a.group.visible) a.tick?.(this.clock.value, this.still ? 0 : dt);
    this.pose(ms, dt);
    const { gl, scene, camera, mirrorCam: v } = this;

    // the city as the river sees it
    if (camera.position.y < 500) {
      const eye = camera.position;
      const dir = camera.getWorldDirection(new THREE.Vector3());
      v.position.set(eye.x, -eye.y, eye.z);
      v.up.set(0, 1, 0);
      v.lookAt(eye.x + dir.x, -eye.y - dir.y, eye.z + dir.z);
      v.projectionMatrix.copy(camera.projectionMatrix);
      v.updateMatrixWorld();
      v.matrixWorldInverse.copy(v.matrixWorld).invert();
      const m = this.water.material.uniforms.uMirror.value as THREE.Matrix4;
      m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
      this.water.visible = false;
      gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.05)];
      gl.setRenderTarget(this.mirror);
      gl.render(scene, v);
      gl.clippingPlanes = [];
      this.water.visible = true;
    }
    (this.water.material.uniforms.uEye.value as THREE.Vector3).copy(camera.position);
    gl.setRenderTarget(this.main);
    gl.render(scene, camera);
    this.post.uniforms.uFade.value = this.veil;
    gl.setRenderTarget(null);
    gl.render(this.quad, this.flat);
    return true;
  }

  dispose() {
    this.main.dispose();
    this.mirror.dispose();
    this.scene.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    this.material.dispose();
    this.sky.material.dispose();
    this.water.material.dispose();
    this.post.dispose();
    this.gl.dispose();
  }
}
