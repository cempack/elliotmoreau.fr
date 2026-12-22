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
  TextureLoader,
  Vector3,
  WebGLRenderTarget,
  type IUniform,
  type WebGLRenderer,
} from "three";
import type { RoomFile, RoomMaterial } from "./load";

/**
 * What things in the room are made of. The light on them was worked out
 * ahead of time in layers (the sky, the flat behind you, the sun's bounce,
 * each lamp, the neon), as a shared picture for the big surfaces and on the
 * corners of the small ones. Here the layers are added up again, each as
 * strong as it is right now, so every lamp is a switch and the day can turn.
 */

export type Lights = { weight: Vector3[] };

/** the light layers, mixed into one picture whenever one of them changes */
export class LightMix {
  readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat: ShaderMaterial;

  constructor(
    layers: Texture[],
    peaks: number[],
    private readonly weights: Vector3[],
    size: number
  ) {
    this.target = new WebGLRenderTarget(size, size, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false });
    this.target.texture.channel = 1;
    const n = layers.length;
    this.mat = new ShaderMaterial({
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      uniforms: { uLayer: { value: layers }, uWeight: { value: weights }, uPeak: { value: peaks } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `uniform sampler2D uLayer[${n}]; uniform vec3 uWeight[${n}]; uniform float uPeak[${n}]; varying vec2 vUv;
        void main(){ vec3 c = vec3(0.), t; ${layers.map((_, i) => `t = texture2D(uLayer[${i}], vUv).rgb; c += t*t*uPeak[${i}]*uWeight[${i}];`).join("\n")} gl_FragColor = vec4(c, 1.); }`,
    });
    this.scene.add(new Mesh(new PlaneGeometry(2, 2), this.mat));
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
uniform vec3 uBoxMin, uBoxMax, uBoxAt; uniform float uMeanLight;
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

export type Shared = Record<"uWeight" | "uPeak" | "uBoxMin" | "uBoxMax" | "uBoxAt" | "uMeanLight" | "uTime", IUniform>;

const lightDecl = (n: number) => {
  const vecs = Math.ceil((n * 3) / 4);
  const at = (i: number) => `aLight${i >> 2}.${"xyzw"[i & 3]}`;
  return {
    decl: `${Array.from({ length: vecs }, (_, a) => `attribute vec4 aLight${a};`).join("\n")}
      uniform vec3 uWeight[${n}]; uniform float uPeak[${n}]; varying vec3 vBaked;`,
    sum: `vBaked = vec3(0.); { vec3 t; ${Array.from({ length: n }, (_, g) => `t = vec3(${at(g * 3)}, ${at(g * 3 + 1)}, ${at(g * 3 + 2)}); vBaked += t*t*uPeak[${g}]*uWeight[${g}];`).join("\n")} }`,
  };
};

export type SurfaceOptions = { mapped: boolean; painted?: boolean; fur?: number };

/** teaches a standard material the baked light and the bent reflections */
export function dress(m: MeshStandardMaterial, shared: Shared, groups: number, o: SurfaceOptions) {
  m.envMapIntensity = 1;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    const l = lightDecl(groups);
    let v = s.vertexShader;
    let f = s.fragmentShader;
    v = v.replace("#include <common>", `#include <common>\nvarying vec3 vRoomPos;\n${o.mapped ? "" : l.decl}\n${o.painted ? "attribute vec4 aColor; attribute vec4 aSurface; varying vec3 vPaint; varying vec2 vSurface;" : ""}`);
    v = v.replace("#include <worldpos_vertex>", `#include <worldpos_vertex>\nvRoomPos = (modelMatrix * vec4(transformed, 1.)).xyz;\n${o.mapped ? "" : l.sum}\n${o.painted ? "vPaint = aColor.rgb * aColor.rgb; vSurface = aSurface.xy;" : ""}`);
    f = f.replace("#include <envmap_physical_pars_fragment>", REFLECT);
    f = f.replace("#include <common>", `#include <common>\n${o.mapped ? "" : "varying vec3 vBaked;"}\n${o.painted ? "varying vec3 vPaint; varying vec2 vSurface;" : ""}`);
    f = f.replace("#include <lights_physical_fragment>", `gBaked = ${o.mapped ? "texture2D(lightMap, vLightMapUv).rgb" : "vBaked"};\n#include <lights_physical_fragment>`);
    // the light picture is read once, above, for both kinds of light
    f = f.replace("#include <lights_fragment_maps>", "irradiance += PI * gBaked;\n#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)\nradiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);\n#endif");
    if (o.painted) {
      f = f.replace("#include <color_fragment>", "diffuseColor.rgb *= vPaint;");
      f = f.replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurface.x;");
      f = f.replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurface.y;");
    }
    s.vertexShader = v;
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `room-${o.mapped}-${!!o.painted}`;
  return m;
}

const loader = new TextureLoader();

export function picture(url: string, o: { srgb?: boolean; wrap?: boolean; pixel?: boolean; aniso?: number; mips?: boolean } = {}) {
  const t = loader.load(url);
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

export const loadLayer = async (url: string) => {
  const t = await loader.loadAsync(url);
  t.colorSpace = LinearSRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = LinearFilter;
  return t;
};

const flat = new DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
flat.needsUpdate = true;

/** one material of the file, with its textures on the way */
export function surface(file: RoomFile, name: string, base: string, mapped: boolean, mix: LightMix, shared: Shared, aniso: number) {
  const plain = name === "plain";
  const d: RoomMaterial = file.materials[name] ?? { color: [1, 1, 1], rough: 0.5, metal: 0 };
  const m = new MeshStandardMaterial({ roughness: d.rough, metalness: d.metal });
  m.name = name;
  if (!plain) m.color.setRGB(...d.color);
  const o = { wrap: !!d.wrap, aniso };
  if (d.map) m.map = picture(`${base}${d.map}.webp`, { ...o, srgb: true, pixel: !!d.pixel });
  if (d.normal) {
    m.normalMap = picture(`${base}${d.normal}.webp`, o);
    if (name === "brick") m.normalScale.setScalar(1.25);
  }
  if (d.orm) {
    const t = picture(`${base}${d.orm}.webp`, o);
    m.roughnessMap = t;
    if (d.metal) m.metalnessMap = t;
  }
  if (mapped) {
    m.lightMap = mix.target.texture;
    m.lightMapIntensity = 0;
  }
  if (name.includes("leaves") || name === "linen") m.side = DoubleSide;
  return dress(m, shared, file.groups.length, { mapped, painted: plain });
}

/**
 * Short fur: the skin drawn again and again, each time a hair further out,
 * keeping only the strands that reach that far.
 */
export function fur(shared: Shared, groups: number, layers: number): ShaderMaterial {
  const l = lightDecl(groups);
  return new ShaderMaterial({
    uniforms: { ...shared, uLong: { value: 0.006 }, uDense: { value: 900 }, uSun: { value: new Vector3() }, uSunDir: { value: new Vector3(0, 1, 0) }, uWag: { value: 0 } },
    vertexShader: /* glsl */ `
      ${l.decl}
      attribute vec4 aColor; attribute float aHair;
      uniform float uLong; varying vec3 vPaint, vN, vAt, vView; varying float vH;
      void main(){
        float layer = float(gl_InstanceID);
        vH = layer / ${(layers - 1).toFixed(1)};
        ${l.sum}
        vPaint = aColor.rgb*aColor.rgb; vN = normal; vAt = position;
        // hairs lie back along the body and down
        vec3 lay = vec3(0., -.35, 0.) + normalize(vec3(.35, 0., -.8)) * .55;
        lay -= normal * dot(lay, normal);
        vec3 p = position + (normal * (1. - vH*.28) + lay * vH * .8) * uLong * vH;
        vec4 w = modelMatrix * vec4(p, 1.);
        vView = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDense; uniform vec3 uSun, uSunDir;
      varying vec3 vPaint, vN, vAt, vView, vBaked; varying float vH;
      float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
      void main(){
        vec3 a = abs(normalize(vN));
        vec2 q = (a.x > a.y && a.x > a.z ? vAt.zy : a.y > a.z ? vAt.xz : vAt.xy) * uDense;
        vec2 cell = floor(q);
        float r = hash(cell), k = hash(cell + 7.3);
        float d = length(fract(q) - .5 - (vec2(k, r) - .5)*.3);
        if (vH > 0. && (r*.75 + .25 < vH || d > .62*(1. - vH*.8))) discard;
        vec3 n = normalize(vN);
        vec3 c = vPaint * mix(.5, 1.12, vH) * mix(.86, 1.12, k);
        float rim = pow(1. - max(dot(normalize(vView), n), 0.), 3.);
        vec3 lit = vBaked * (1. + rim*.8) + uSun * max(dot(n, uSunDir)*.8 + .2, 0.) * .3183;
        gl_FragColor = vec4(c * lit, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** window panes, the turntable's lid: only what they reflect */
export function glass(): Material {
  const m = new MeshStandardMaterial({ color: 0x9fb4b4, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.1, side: DoubleSide, depthWrite: false });
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = OneFactor;
  m.blendDst = OneMinusSrcAlphaFactor;
  m.premultipliedAlpha = true;
  return m;
}
