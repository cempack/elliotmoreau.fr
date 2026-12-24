import { WING } from "./dart";
import { SHEET_L, SHEET_W } from "./sheet";
import {
  AddEquation,
  CustomBlending,
  DataTexture,
  DoubleSide,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Material,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  NoBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
  type WebGLRenderer,
} from "three";
import { HALVED } from "./halved";
import { fill, unpack, type RoomFile, type RoomMaterial } from "./load";

/**
 * What things in the room are made of. The light on them was worked out
 * ahead of time in layers (the sky, the flat behind you, the sun's bounce,
 * each lamp, the name on the wall), as a shared picture for the big surfaces and on the
 * corners of the small ones. Here the layers are added up again, each as
 * strong as it is right now, so every lamp is a switch and the day can turn.
 */

export type Lights = { weight: Vector3[] };

/** the light layers, mixed into one picture whenever one of them changes */
export class LightMix {
  readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: ShaderMaterial;
  private readonly sheet: Mesh;

  constructor(
    private layers: Texture[],
    private readonly peaks: number[],
    private readonly weights: Vector3[],
    size: number
  ) {
    this.target = new WebGLRenderTarget(size, size, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false });
    this.target.texture.channel = 1;
    this.mat = this.mixer(layers);
    this.sheet = new Mesh(new PlaneGeometry(2, 2), this.mat);
    this.scene.add(this.sheet);
  }
  /** adds the layers up; with a second set, on the way from the first to that one */
  private mixer(from: Texture[], to: Texture[] = []) {
    const n = from.length;
    const add = (set: string, share: string) => from.map((_, i) => `t = texture2D(${set}[${i}], vUv).rgb; c += t*t*uPeak[${i}]*uWeight[${i}]*${share};`).join("\n");
    return new ShaderMaterial({
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      uniforms: { uLayer: { value: from }, uSharp: { value: to }, uFade: { value: 0 }, uWeight: { value: this.weights }, uPeak: { value: this.peaks } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `uniform sampler2D uLayer[${n}]; ${to.length ? `uniform sampler2D uSharp[${n}];` : ""} uniform float uFade; uniform vec3 uWeight[${n}]; uniform float uPeak[${n}]; varying vec2 vUv;
        void main(){ vec3 c = vec3(0.), t; ${add("uLayer", "(1. - uFade)")} ${to.length ? add("uSharp", "uFade") : ""} gl_FragColor = vec4(c, 1.); }`,
    });
  }
  /** the pictures it starts with */
  get first(): readonly Texture[] {
    return this.layers;
  }
  private wear(m: ShaderMaterial) {
    this.mat.dispose();
    this.sheet.material = this.mat = m;
  }
  private next: Texture[] | null = null;
  sharpen(layers: Texture[], now: boolean) {
    this.next = layers;
    this.wear(this.mixer(this.layers, layers));
    if (now) this.fade(9);
  }
  /** a step of the way there; true while it changes */
  fade(dt: number) {
    if (!this.next) return false;
    const u = this.mat.uniforms.uFade;
    u.value = Math.min(1, u.value + dt / 1.6);
    if (u.value === 1) {
      this.layers.forEach((t) => t.dispose());
      this.layers = this.next;
      this.next = null;
      this.wear(this.mixer(this.layers));
    }
    return true;
  }
  run(r: WebGLRenderer) {
    void this.weights;
    const was = r.getRenderTarget();
    r.setRenderTarget(this.target);
    r.render(this.scene, this.cam);
    r.setRenderTarget(was);
  }
  dispose() {
    this.target.dispose();
    this.mat.dispose();
  }
}

/** reflections: the room as seen from its middle, bent to its walls, and only as bright as the spot it lands on */
const REFLECT = /* glsl */ `
uniform vec3 uBoxMin, uBoxMax, uBoxAt, uHotMin, uHotMax, uRealMin, uRealMax; uniform float uMeanLight, uHot, uReal;
varying vec3 vRoomPos;
vec3 gBaked;
vec3 getIBLIrradiance(const in vec3 normal) { return PI * gBaked; }
vec3 getIBLRadiance(const in vec3 viewDir, const in vec3 normal, const in float roughness) {
  #ifdef ENVMAP_TYPE_PMREM
    vec3 r = reflect(-viewDir, normal);
    r = normalize(mix(r, normal, pow4(roughness)));
    r = transformDirectionByInverseViewMatrix(r, viewMatrix);
    vec3 far = max((uBoxMax - vRoomPos) / r, (uBoxMin - vRoomPos) / r);
    float t = min(min(far.x, far.y), far.z);
    vec3 d = mix(r, normalize(vRoomPos + r * max(t, .01) - uBoxAt), .9);
    float open = dot(gBaked, vec3(.3, .55, .15)) / max(uMeanLight, 1e-4);
    return textureLod(envMap, d, roughnessToMip(roughness)).rgb * envMapIntensity * clamp(open * 1.5 + .06, 0., 1.2);
  #else
    return vec3(0.);
  #endif
}
`;

export type Shared = Record<"uWeight" | "uPeak" | "uBoxMin" | "uBoxMax" | "uBoxAt" | "uMeanLight" | "uTime" | "uHot" | "uHotMin" | "uHotMax" | "uReal" | "uRealMin" | "uRealMax", IUniform>;

const lightDecl = (n: number) => {
  const vecs = Math.ceil((n * 3) / 4);
  const at = (i: number) => `aLight${i >> 2}.${"xyzw"[i & 3]}`;
  return {
    decl: `${Array.from({ length: vecs }, (_, a) => `attribute vec4 aLight${a};`).join("\n")}
      uniform vec3 uWeight[${n}]; uniform float uPeak[${n}]; varying vec3 vBaked;`,
    sum: `vBaked = vec3(0.); { vec3 t; ${Array.from({ length: n }, (_, g) => `t = vec3(${at(g * 3)}, ${at(g * 3 + 1)}, ${at(g * 3 + 2)}); vBaked += t*t*uPeak[${g}]*uWeight[${g}];`).join("\n")} }`,
  };
};

/** which of the things a surface can have this one has: `x` colours, `y` a relief, `z` its own shine, as pictures */
export type Wears = IUniform<Vector4>;
export type SurfaceOptions = { mapped: boolean; /** something to read: the sun may not bleach it */ print?: boolean; /** a sheet of writing paper: its width and length in metres */ paper?: IUniform; /** the lines a sheet was folded along, 0 to 1 as they appear */ creased?: IUniform };

/**
 * Nearly everything in the room is drawn by this one shader, with switches for
 * what each thing has. A shader takes a phone longer to build than all of the
 * room's models take to arrive, and Safari holds the page meanwhile: one big
 * one is ready long before twenty that are almost the same.
 */
function common(m: MeshStandardMaterial, shared: Shared, groups: number, o: { mapped: boolean; painted: boolean; worn: boolean; print: boolean }, wears: Wears) {
  dress(m, shared, groups, { mapped: false });
  const inner = m.onBeforeCompile;
  const kind = new Vector4(+o.mapped, +o.painted, +o.worn, +o.print);
  m.onBeforeCompile = (s, gl) => {
    inner.call(m, s, gl);
    Object.assign(s.uniforms, { uKind: { value: kind }, uWears: wears });
    const paint = "varying vec3 vPaint; varying vec2 vSurface;\n#define MAPPED (uKind.x > .5)\n#define PAINTED (uKind.y > .5)";
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nuniform vec4 uKind; attribute vec4 aColor, aSurface; ${paint}`)
      .replace("vBaked = vec3(0.); {", "vPaint = aColor.rgb*aColor.rgb; vSurface = aSurface.xy; vBaked = vec3(0.); if (!MAPPED) {");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec4 uKind, uWears; ${paint}`)
      .replace("gBaked = vBaked;", "gBaked = MAPPED ? texture2D(lightMap, vLightMapUv).rgb : vBaked;")
      .replace("#include <map_fragment>", "if (uWears.x > .5) diffuseColor *= texture2D(map, vMapUv);")
      .replace("#include <color_fragment>", "if (PAINTED) diffuseColor.rgb *= vPaint;")
      .replace("#include <roughnessmap_fragment>", "vec2 shine = vec2(roughness, metalness); if (uWears.z > .5) shine *= texture2D(roughnessMap, vRoughnessMapUv).gb; if (PAINTED) shine = vSurface; if (uKind.z > .5) shine.x = mix(.5 + .5*shine.x, shine.x, shine.y); float roughnessFactor = shine.x;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = shine.y;")
      .replace("#include <normal_fragment_maps>", "if (uWears.y > .5) {\n#include <normal_fragment_maps>\n}")
      .replace(
        "#include <lights_fragment_begin>",
        `#include <lights_fragment_begin>
        if (uKind.w > .5) { reflectedLight.directDiffuse *= .3; reflectedLight.directSpecular *= .2; }
        if (PAINTED) { float pale = smoothstep(.3, .6, min(vPaint.r, min(vPaint.g, vPaint.b))); reflectedLight.directDiffuse *= 1. - .72*pale; reflectedLight.directSpecular *= 1. - .8*pale; }`
      );
  };
  m.customProgramCacheKey = () => COMMON;
}
const COMMON = "room";
/** teaches a standard material the baked light and the bent reflections */
export function dress(m: MeshStandardMaterial, shared: Shared, groups: number, o: SurfaceOptions) {
  m.envMapIntensity = 1;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, o.paper && { uSheet: o.paper }, o.creased && { uCreased: o.creased });
    const l = lightDecl(groups);
    let v = s.vertexShader;
    let f = s.fragmentShader;
    v = v.replace("#include <common>", `#include <common>\nvarying vec3 vRoomPos;\n${o.mapped ? "" : l.decl}\n`);
    v = v.replace("#include <worldpos_vertex>", `#include <worldpos_vertex>\nvRoomPos = (modelMatrix * vec4(transformed, 1.)).xyz;\n${o.mapped ? "" : l.sum}`);
    f = f.replace("#include <envmap_physical_pars_fragment>", REFLECT);
    f = f.replace("#include <common>", `#include <common>\n${o.mapped ? "" : "varying vec3 vBaked;"}`);
    f = f.replace("#include <lights_physical_fragment>", `gBaked = ${o.mapped ? "texture2D(lightMap, vLightMapUv).rgb" : "vBaked"};
      if (uHot > .001) { vec3 q = max(max(uHotMin - vRoomPos, vRoomPos - uHotMax), 0.); gBaked = gBaked*(1. + uHot*.75*exp(-dot(q,q)*90.)) + uHot*.05*vec3(1.,.8,.6)*exp(-dot(q,q)*90.); }
      #include <lights_physical_fragment>`);
    // what the Terminal names is marked in the picture, so it alone isn't written in code (written.ts)
    f = f.replace("#include <opaque_fragment>", `#include <opaque_fragment>
      #ifdef OPAQUE
      if (uReal > .5) { vec3 q = max(uRealMin - vRoomPos, vRoomPos - uRealMax); if (max(q.x, max(q.y, q.z)) < 0.) gl_FragColor.a = 0.; }
      #endif`);
    if (o.print) f = f.replace("#include <lights_fragment_begin>", "#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= .3; reflectedLight.directSpecular *= .2;");
    if (o.paper) {
      v = v.replace("#include <common>", "#include <common>\nvarying vec2 vSheet;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSheet = uv;");
      f = f.replace("#include <common>", "#include <common>\nvarying vec2 vSheet; uniform vec2 uSheet;");
      // how the light runs over a sheet that isn't flat: it leans back at the top, waves a little, and goes in behind the bar
      f = f.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        { vec2 p = vec2((vSheet.x - .5)*uSheet.x, (1. - vSheet.y)*uSheet.y); float foot = vSheet.y*uSheet.y; float side = uSheet.x*.5 - abs(p.x);
          float back = 1. - smoothstep(0., .034 + .012*(.5 - vSheet.x), p.y);
          float shade = 1. - .34*back*back + .05*smoothstep(.02, .045, p.y)*(1. - smoothstep(.045, .09, p.y));
          shade *= 1. + .022*sin(p.x*17. + p.y*9. + .8) + .016*sin(p.y*31. - p.x*11.);
          shade *= 1. - .16*(1. - smoothstep(0., .016, side))*(p.x < 0. ? 1. : .35);
          shade *= 1. - .42*(1. - smoothstep(.001, .02, foot));
          diffuseColor.rgb *= mix(vec3(shade), vec3(1.), .04) * mix(vec3(1.), vec3(1.02, .985, .95), clamp((1. - shade)*2.4, 0., 1.)); }`
      );
    }
    if (o.creased) {
      v = v.replace("#include <common>", "#include <common>\nvarying vec2 vSheet;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSheet = uv;");
      f = f.replace("#include <common>", `#include <common>
        varying vec2 vSheet; uniform float uCreased;
        float fold(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; float at = dot(p - a, vec2(-d.y, d.x))/length(d); return smoothstep(.0035, 0., abs(at))*.2 - smoothstep(.004, 0., abs(at - .0035))*.12; }`);
      f = f.replace("#include <color_fragment>", `#include <color_fragment>
        if (uCreased > 0.) { vec2 p = vec2(abs(vSheet.x - .5), (1. - vSheet.y)*${(SHEET_L / SHEET_W).toFixed(4)});
          float c = fold(p, vec2(0.), vec2(.5, .5)) + fold(p, vec2(0.), vec2(.5, 1.2071)) + fold(p, vec2(${WING}, 0.), vec2(${WING}, 1.)) + fold(p, vec2(0.), vec2(0., 1.));
          diffuseColor.rgb *= 1. - c*uCreased; }`);
    }
    // the light picture is read once, above, for both kinds of light
    f = f.replace("#include <lights_fragment_maps>", "irradiance += PI * gBaked;\n#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)\nradiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);\n#endif");
    s.vertexShader = v;
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `room-${o.mapped}-${!!o.print}-${!!o.paper}-${!!o.creased}`;
  return m;
}

/** the space between two ribs of the letters, in metres (scripts/room/letters.py) */
const RIB = 0.0135;
/**
 * The paper of the letters on the wall: ribs, fibres and a cloudy thickness,
 * which the daylight falls on and the bulbs shine through. How near a bulb is
 * comes with every corner; far away, where a rib is finer than a pixel, the
 * ribs melt into the sheet.
 */
export function washi(shared: Shared, groups: number) {
  const l = lightDecl(groups);
  return new ShaderMaterial({
    uniforms: { ...shared, uOn: { value: 0 } },
    vertexShader: `attribute vec4 aColor; ${l.decl} varying vec3 vN, vV, vAt; varying float vGlow;
      void main(){ vec4 w = modelMatrix*vec4(position, 1.); vN = normal; vV = cameraPosition - w.xyz; vAt = w.xyz; vGlow = aColor.r*aColor.r*1.1; ${l.sum} gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vN, vV, vAt, vBaked; varying float vGlow; uniform float uOn;
      float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f*(3. - 2.*f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
      float hair(vec2 p, float a){ vec2 q = vec2(p.x*cos(a) - p.y*sin(a), (p.x*sin(a) + p.y*cos(a))*.13); return max(1. - abs(noise(q*150.) - .5)*30., 0.); }
      void main(){
        vec3 n = normalize(vN); float rib = vAt.y/${RIB}, wide = fwidth(rib), near = 1. - smoothstep(.22, .6, wide), fine = 1. - smoothstep(.06, .25, wide);
        float t = fract(rib) - .5;
        float wire = mix(.06, smoothstep(.4 - wide*.5, .5, abs(t)), near);
        vec3 b = normalize(n + vec3(0., t*1.1*near, 0.));
        float cloud = noise(vAt.xy*46.)*.65 + noise(vAt.xy*130.)*.35;
        float fibre = fine > 0. ? max(hair(vAt.xy, .5), max(hair(vAt.xy + 3., -.9), hair(vAt.xy + 7., 1.7)))*fine : 0.;
        float sheet = clamp(.8 + .44*(cloud - .1) - .16*fibre - .5*wire, 0., 1.2);
        vec3 body = mix(vec3(.42, .31, .19), vec3(.95, .87, .71), min(sheet, 1.));
        const vec3 L = vec3(-.62, .5, .6);
        vec3 c = body*vBaked*max(1. + .6*(dot(b, L) - dot(n, L)), 0.);
        // turned away, the light comes through more paper: warmer and dimmer; and the letters come on one after the other
        float on = smoothstep(0., 1., uOn*1.8 - .8*clamp((vAt.x - 1.4)/1.25, 0., 1.));
        float face = 1. - .6*pow(1. - max(dot(n, normalize(vV)), 0.), 1.5);
        float g = vGlow*face;
        c += mix(vec3(1., .36, .05), vec3(1., .7, .33), clamp(g*.95 - .1, 0., 1.))*g*sheet*on*LIT;
        gl_FragColor = vec4(c, 1.); }`.replace("LIT", "1.6"),
  });
}

const coming: Promise<Texture | null>[] = [];
/** the small copies the room opens in, by name (scripts/room/lighten.py) */
let tiny = new Map<string, Blob>();
/** textures that still wear their small copy, and where the real one is */
const small: { t: Texture; url: string }[] = [];
export async function loadTiny(url: string) {
  try {
    const b = await (await fetch(url)).arrayBuffer();
    const n = new DataView(b).getUint32(0, true);
    const at = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Record<string, [number, number]>;
    tiny = new Map(Object.entries(at).map(([k, [from, size]]) => [k, new Blob([new Uint8Array(b, 4 + n + from, size)], { type: "image/webp" })]));
  } catch {
    // the real ones, then
    tiny = new Map();
  }
}
/** where the small copy of a picture is, for as long as the page needs it */
export const tinyOf = (name: string) => tiny.get(name) ?? null;

/** the real pictures, one after the other, once the room is open; the small ones make way without a word */
export async function refine(gl: WebGLRenderer, gone: () => boolean, put: () => void, quiet: () => Promise<void>, gently = false) {
  const all = small.splice(0);
  const next = async () => {
    for (let x; (x = all.shift()); ) {
      const p = await unpack(x.url).catch(() => null);
      if (gone()) return;
      if (!p) continue;
      await new Promise((f) => (gently ? window.setTimeout(f, 120) : requestAnimationFrame(f)));
      // (never while the camera is on its way: each is a jolt)
      await quiet();
      if (gone()) return;
      // (another size needs another place on the graphics card)
      x.t.dispose();
      fill(x.t, p);
      gl.initTexture(x.t);
      put();
    }
  };
  await Promise.all(gently ? [next()] : [next(), next(), next()]);
}

/** every picture asked for so far, once it's here and unpacked; one that won't come is left out */
export async function pictures(progress: (part: number) => void) {
  const all = coming.splice(0);
  let n = 0;
  // on a slow line they take as long as they take: only a line that has gone quiet is given up on
  let heard = performance.now();
  let watch = 0;
  const late = new Promise<null>((f) => {
    watch = window.setInterval(() => performance.now() - heard > 15000 && f(null), 1000);
  });
  const got = await Promise.all(
    all.map(async (p) => {
      const t = await Promise.race([p, late]);
      heard = performance.now();
      progress(++n / all.length);
      return t;
    })
  );
  window.clearInterval(watch);
  return got.filter((t) => t !== null);
}

export function picture(url: string, o: { srgb?: boolean; wrap?: boolean; pixel?: boolean; aniso?: number; mips?: boolean; tiny?: string } = {}) {
  const t = new Texture();
  const first = o.tiny ? tiny.get(o.tiny) : undefined;
  if (first) small.push({ t, url });
  coming.push(
    unpack(first ?? url).then(
      (p) => fill(t, p),
      () => null
    )
  );
  t.colorSpace = o.srgb ? SRGBColorSpace : LinearSRGBColorSpace;
  if (o.wrap) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = o.aniso ?? 1;
  if (o.pixel) t.magFilter = NearestFilter;
  if (o.mips === false) {
    t.generateMipmaps = false;
    t.minFilter = LinearFilter;
  }
  return t;
}

/** a picture that is needed later on, fetched along with the rest */
export function ahead(url: string) {
  coming.push(
    fetch(url)
      .then((r) => r.blob())
      .then(
        () => null,
        () => null
      )
  );
}
/** one layer of light; a download that fails or hangs is asked for once more */
export const loadLayer = async (url: string) => {
  const first = unpack(url);
  const hung = new Promise<never>((_, no) => window.setTimeout(no, 30000));
  const second = Promise.race([first, hung]).catch(() => unpack(`${url}?again`));
  const t = fill(new Texture(), await Promise.any([first, second]));
  t.colorSpace = LinearSRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = LinearFilter;
  return t;
};

/** stand-ins, for a shader that has a place for a picture and a thing that has none */
const dot = (...rgba: number[]) => {
  const t = new DataTexture(new Uint8Array(rgba), 1, 1);
  t.needsUpdate = true;
  return t;
};
const flat = dot(128, 128, 255, 255);
const white = dot(255, 255, 255, 255);

/** one material of the file, with its textures on the way */
export function surface(file: RoomFile, name: string, base: string, mapped: boolean, mix: LightMix, shared: Shared, aniso: number, small = false) {
  const plain = name === "plain";
  const d: RoomMaterial = file.materials[name] ?? { color: [1, 1, 1], rough: 0.5, metal: 0 };
  const m = new MeshStandardMaterial({ roughness: d.rough, metalness: d.metal });
  m.name = name;
  if (!plain) m.color.setRGB(...d.color);
  const o = { wrap: !!d.wrap, aniso };
  // a phone gets the big ones at half the size (scripts/room/halve.py)
  const at = (n: string) => `${base}${n}${small && HALVED.has(n) ? "-s" : ""}.webp`;
  // the printed discs lie on the keys: they win over the rim under them
  if (name === "keys") Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  // (the bookcase is built into the wall and painted with it: its own wood no longer shows)
  // (the globe wears the drawn map, apps/atlas/world/print.ts, and the page types the letter, Prints.tsx)
  const drawn = !!d.map && !name.startsWith("green") && d.map !== "t-earth" && d.map !== "t-letter";
  m.map = drawn ? picture(at(d.map!), { ...o, tiny: d.map, srgb: true, pixel: !!d.pixel }) : white;
  if (d.normal && name === "brick") m.normalScale.setScalar(1.25);
  if (mapped) m.lightMapIntensity = 0;
  if (name.includes("leaves") || name === "linen") m.side = DoubleSide;
  // the sheet in the typewriter has a shader of its own (machine.ts)
  if (name === "letter") return dress(m, shared, file.groups.length, { mapped });
  m.normalMap = d.normal ? picture(at(d.normal), { ...o, tiny: d.normal }) : flat;
  m.roughnessMap = d.orm ? picture(at(d.orm), { ...o, tiny: d.orm }) : white;
  m.lightMap = mix.target.texture;
  const wears: Wears = { value: new Vector4(+drawn, +!!d.normal, +!!d.orm, 0) };
  m.userData.wears = wears;
  common(m, shared, file.groups.length, { mapped, painted: plain, worn: name.endsWith("lounge_chair"), print: /^(lp|cover)\d/.test(name) }, wears);
  return m;
}
/** whether it has a picture of its own */
export const printed = (m: MeshStandardMaterial) => !!m.map && m.map !== white;
/** puts another picture on it; the first one is let go of */
export function pictured(m: MeshStandardMaterial, t: Texture) {
  const wears = m.userData.wears as Wears | undefined;
  if (m.map !== white) m.map?.dispose();
  m.map = t;
  if (wears) wears.value.x = 1;
}

/** window panes, the turntable's lid: only what they reflect */
export function glass(): Material {
  const m = new MeshStandardMaterial({ color: 0x9fb4b4, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.1, side: DoubleSide, depthWrite: false, forceSinglePass: true });
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = OneFactor;
  m.blendDst = OneMinusSrcAlphaFactor;
  m.premultipliedAlpha = true;
  return m;
}
