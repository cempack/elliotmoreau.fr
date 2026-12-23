import { tinyOf } from "@/components/room/surface";
import { opened } from "@/components/room/stage";
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix3, MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, Texture, Vector3, type IUniform } from "three";
import type { Host } from "@/components/room/fixture";
import { dress } from "@/components/room/surface";
import { COUNTRIES, TINTS } from "./countries";
import { SCALE, SHEET } from "./sheet";

/**
 * The printed world, on the globe and on the wall. The pictures say how far
 * the nearest coast and border are (scripts/atlas/map.py); the lines are
 * drawn here from those distances, so they stay sharp right up close, and
 * both maps share two pictures. A place someone has been to gets its
 * country coloured in.
 */

const BASE = process.env.ROOM_FILES ?? "/room/";

/** the inks: hand-tinted countries, and stronger ones for those I've been to */
const PALE = ["#e8d8ac", "#e6cf98", "#d8d3a0", "#ebd3b0", "#dccfa8", "#e3dbb4", "#d9c795", "#e4d2a6"];
const BEEN = "#d8553a";
const HOME = "#b8402c";
const ICE = "#f3eee0";

export type Inks = { been: string[]; home: string };

/** one colour for every country, by its number */
function inks(o: Inks) {
  const px = new Uint8Array(256 * 4).fill(255);
  COUNTRIES.forEach((iso, i) => {
    const c = iso === o.home ? HOME : iso !== "--" && o.been.includes(iso) ? BEEN : iso === "AQ" || iso === "GL" ? ICE : PALE[Number(TINTS[i])];
    for (let k = 0; k < 3; k++) px[i * 4 + k] = parseInt(c.slice(1 + k * 2, 3 + k * 2), 16);
  });
  return px;
}

const WORLD = /* glsl */ `
uniform sampler2D uWorld, uGround, uTint;
const vec2 SIZE = vec2(2048., 1024.);
const float TX = 2048./360.;
vec3 owner(vec2 at){ return texelFetch(uTint, ivec2(int(texelFetch(uWorld, ivec2(mod(at.x, SIZE.x), clamp(at.y, 0., SIZE.y - 1.)), 0).b*255. + .5), 0), 0).rgb; }
/** ll: longitude and latitude in degrees; px: degrees to a pixel */
vec3 world(vec2 ll, float px){
  vec2 uv = vec2(ll.x/360. + .5, .5 - ll.y/180.);
  float p = max(px*TX, .001);
  float lod = max(0., log2(p));
  vec3 w = textureLod(uWorld, uv, lod).rgb;
  vec3 g = textureLod(uGround, uv, lod).rgb;
  float s = (w.r*255. - 128.)/10.;
  float land = smoothstep(-.5*p, .5*p, s);
  // the sea: pale along the shore, with the lines an engraver would follow it with
  float deep = 1. - g.g*2.;
  vec3 sea = mix(vec3(.545, .745, .745), vec3(.30, .545, .625), smoothstep(-.5, 7., -s));
  sea = mix(sea, vec3(.225, .44, .55), smoothstep(.35, .95, deep));
  float close = 1. - smoothstep(.45, 1.1, p);
  float near = 0.;
  for (float k = 1.; k < 4.5; k += 1.) { float at = k*1.35 + k*k*.22; float half_ = max(.5*p, .05); near += (1. - smoothstep(half_, half_ + p, abs(-s - at)))*(.62 - k*.12); }
  sea = mix(sea, vec3(.17, .36, .45), near*close*step(s, 0.)*.75);
  sea *= .93 + .14*g.r;
  // the land, each country in its tint, stronger towards its edges as if laid on with a brush
  vec2 at = uv*SIZE;
  vec3 c = (owner(at + vec2(-.36, -.2)) + owner(at + vec2(.36, .2)) + owner(at + vec2(.2, -.36)) + owner(at + vec2(-.2, .36)))*.25;
  c = mix(c, vec3(.875, .815, .64), smoothstep(1.4, 3.2, lod));
  float b = (255. - w.g*255.)/25.;
  float rim = 1. - smoothstep(.4, 3.4, min(b, max(s, 0.)));
  c = mix(c, c*c*1.02, rim*.55);
  c *= .7 + .6*g.r;
  c = mix(c, vec3(.96, .945, .9), smoothstep(.86, .97, g.g)*.6);
  float line = max(.3*p, .07);
  c = mix(c, vec3(.44, .27, .2), (1. - smoothstep(line, line + p, b))*.62*(1. - smoothstep(1.6, 3.5, p)));
  vec3 o = mix(sea, c, land);
  // meridians and parallels every fifteen degrees, the equator a little stronger, the tropics as dashes
  vec2 grid = abs(fract(ll/15. - .5) - .5)*15.;
  grid.x *= cos(radians(ll.y));
  grid /= px;
  float lines = max((1. - smoothstep(.3, 1.2, grid.x))*step(abs(ll.y), 75.2), 1. - smoothstep(.3, 1.2, grid.y));
  float eq = 1. - smoothstep(.8, 1.7, abs(ll.y)/px);
  float dash = step(.5, fract(ll.x/3.))*(1. - smoothstep(.4, 1.3, abs(abs(ll.y) - 23.44)/px));
  o = mix(o, vec3(.28, .22, .24), max(lines*.2, max(eq*.42, dash*.5))*(1. - smoothstep(.5, 1.2, px))*mix(1., .7, land));
  // the coast last, over everything
  float ink = max(.34*p, .07);
  o = mix(o, vec3(.27, .18, .17), (1. - smoothstep(ink, ink + .9*p, abs(s)))*.86*(1. - smoothstep(2., 5., p)));
  return o;
}
`;

const PAPER = /* glsl */ `
uniform sampler2D uInk;
vec3 sheet(vec2 uv){
  vec2 p = uv*vec2(${SHEET.w.toFixed(3)}, ${SHEET.h.toFixed(3)});
  vec2 lo = vec2(${SHEET.left.toFixed(4)}, ${SHEET.low.toFixed(4)}), hi = vec2(${SHEET.right.toFixed(4)}, ${SHEET.top.toFixed(4)});
  float px = max(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y))));
  vec3 paper = vec3(.95, .905, .8) - .05*smoothstep(.02, 0., min(min(p.x, p.y), min(${SHEET.w.toFixed(3)} - p.x, ${SHEET.h.toFixed(3)} - p.y)));
  vec3 dark = vec3(.2, .13, .16);
  float k = ${SCALE.toFixed(6)};
  float y = (p.y - lo.y)/k + ${SHEET.south.toFixed(4)};
  float lat = degrees(atan(sinh(y)));
  float lon = (p.x - (lo.x + hi.x)*.5)/k*57.29578 + ${SHEET.middle.toFixed(1)};
  lon = mod(lon + 180., 360.) - 180.;
  float dpx = px/k*57.29578*cos(radians(lat));
  vec3 o = world(vec2(lon, lat), dpx);
  vec2 q = max(lo - p, p - hi);
  float out_ = max(q.x, q.y);
  o = mix(o, paper, smoothstep(-.5*px, .5*px, out_));
  // the graduated edge of a chart
  float band = step(0., out_)*step(out_, .0085);
  float along = q.x > q.y ? p.y - lo.y : p.x - lo.x;
  float cell = abs(fract(along/(hi.x - lo.x)*12.) - .5);
  float dark_ = smoothstep(.25 - px*9., .25 + px*9., cell);
  o = mix(o, mix(paper, dark, dark_), band);
  float rule = min(abs(out_), min(abs(out_ - .0085), abs(out_ - .0135)));
  o = mix(o, dark, (1. - smoothstep(.0006, .0006 + px, rule))*.9);
  o = mix(o, dark, texture2D(uInk, uv).r*.88);
  return o;
}
`;

const picture = async (h: Host, name: string, first?: string | null) => {
  const im = new Image();
  im.decoding = "async";
  im.src = first ?? `${BASE}${name}`;
  await im.decode();
  if (first) URL.revokeObjectURL(first);
  const t = new Texture(im);
  t.colorSpace = NoColorSpace;
  t.flipY = false;
  t.wrapS = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  h.gl.initTexture(t);
  return t;
};

export class Print {
  readonly globe: MeshStandardMaterial;
  readonly wall: MeshStandardMaterial;
  /** turns a direction in the room into one on the globe */
  readonly turn = { value: new Matrix3() };
  readonly middle = { value: new Vector3() };
  /** how far the lamp over the wall map is on */
  readonly lamp = { value: 0 };
  private readonly ink = { value: new DataTexture(new Uint8Array(4), 1, 1) as Texture };
  private readonly tints = new DataTexture(new Uint8Array(256 * 4), 256, 1, RGBAFormat);
  private constructor(
    h: Host,
    private readonly world: Texture,
    private readonly ground: Texture
  ) {
    this.ink.value.needsUpdate = true;
    this.globe = this.make(h, "globe", false, 0.38, { uTurn: this.turn, uMiddle: this.middle });
    this.wall = this.make(h, "wall", true, 0.82, { uInk: this.ink, uLamp: this.lamp });
    this.wall.lightMap = h.light;
    this.wall.lightMapIntensity = 0;
  }
  static async load(h: Host) {
    // the relief is a whisper from across the room: small first, whole once the room is open
    const whole = "t-ground.webp";
    const first = tinyOf("t-ground");
    const [world, ground] = await Promise.all([picture(h, "t-world.webp"), picture(h, whole, first)]);
    if (first)
      void opened()
        .then(() => picture(h, whole))
        .then((t) => {
          ground.dispose();
          ground.image = t.image;
          t.dispose();
          ground.needsUpdate = true;
        })
        .catch(() => {});
    return new Print(h, world, ground);
  }
  private make(h: Host, name: string, flat: boolean, roughness: number, more: Record<string, IUniform>) {
    const m = new MeshStandardMaterial({ roughness, metalness: 0 });
    m.name = `atlas-${name}`;
    dress(m, h.shared, h.file.groups.length, { mapped: flat, print: flat });
    const room = m.onBeforeCompile;
    m.onBeforeCompile = (s, gl) => {
      room.call(m, s, gl);
      Object.assign(s.uniforms, { uWorld: { value: this.world }, uGround: { value: this.ground }, uTint: { value: this.tints } }, more);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\n${flat ? "varying vec2 vSpot;" : "varying vec3 vSpot; uniform vec3 uMiddle;"}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\nvSpot = ${flat ? "uv" : "position - uMiddle"};`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\n${flat ? "varying vec2 vSpot; uniform float uLamp;" : "varying vec3 vSpot; uniform mat3 uTurn;"}\n${WORLD}${flat ? PAPER : ""}`)
        .replace(
          "#include <map_fragment>",
          flat
            ? "diffuseColor.rgb = pow(sheet(vSpot), vec3(2.2));"
            : `{ vec3 d = normalize(uTurn*vSpot); vec3 e = max(abs(dFdx(d)), abs(dFdy(d)));
                 diffuseColor.rgb = pow(world(degrees(vec2(atan(d.x, d.z), asin(clamp(d.y, -1., 1.)))), degrees(length(e))), vec3(2.2)); }`
        );
      if (flat)
        s.fragmentShader = s.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
           totalEmissiveRadiance += diffuseColor.rgb*vec3(1., .84, .64)*uLamp*(.15 + .33*smoothstep(-.1, 1.15, vSpot.y))*(1. - .35*smoothstep(.2, .62, abs(vSpot.x - .5)));`
        );
    };
    m.customProgramCacheKey = () => `atlas-${name}`;
    return m;
  }
  colour(o: Inks) {
    (this.tints.image.data as Uint8Array).set(inks(o));
    this.tints.needsUpdate = true;
  }
  /** what is written on the wall map */
  write(t: Texture) {
    this.ink.value.dispose();
    this.ink.value = t;
  }
  dispose() {
    [this.world, this.ground, this.tints, this.ink.value, this.globe, this.wall].forEach((x) => x.dispose());
  }
}
