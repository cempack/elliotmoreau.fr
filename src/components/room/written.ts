import { DataTexture, HalfFloatType, LinearSRGBColorSpace, NearestFilter, NoBlending, RedFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, type Color, type Texture } from "three";
import { c01 } from "./ease";

/**
 * The room written in its own code, for the Terminal. Every few points of
 * the picture become one character of the program that draws it (source.txt,
 * a stretch of room.ts), in the colour of what stood there. What is named
 * comes back as itself, and a word the room doesn't know is written all over it.
 */

/** characters in one stretch of text: a texture of 256 by 64 */
const LONG = 16384;
/** the printable ones, 16 to a row, light above bold */
const FIRST = 32;
const ACROSS = 16;
const DOWN = 6;
const INK = "vec3(.026, .054, .15)";

const NOISE = "float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }";
const SHEET = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";

export class Written {
  /** what each character stands for: its colour, and how much of it is the thing that was named */
  private grid: WebGLRenderTarget | null = null;
  readonly gather: ShaderMaterial;
  readonly finish: ShaderMaterial;
  private readonly source: DataTexture;
  private readonly spare: DataTexture;
  private up = false;
  private word = "";
  private code = "";
  /** what stands out now, and what will next */
  private asked = false;
  private wait: (() => void) | null = null;

  constructor(glow: number, private readonly small: boolean, private readonly redraw: () => void) {
    this.source = stream("");
    this.spare = stream("");
    const size = { uRes: { value: new Vector2(1, 1) }, uCell: { value: new Vector2(7, 13) } };
    this.gather = new ShaderMaterial({
      uniforms: { uTex: { value: null }, ...size },
      vertexShader: SHEET,
      fragmentShader: `uniform sampler2D uTex; uniform vec2 uRes, uCell;
        void main(){ vec2 at = floor(gl_FragCoord.xy)*uCell; vec4 c = vec4(0.);
          for (int j = 0; j < 3; j++) for (int i = 0; i < 2; i++) { vec2 p = at + uCell*vec2((float(i) + .5)/2., (float(j) + .5)/3.);
            c += min(texture2D(uTex, vec2(p.x, uRes.y - p.y)/uRes), vec4(6.)); }
          gl_FragColor = c/6.; }`,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.finish = new ShaderMaterial({
      uniforms: {
        uTex: { value: null }, uBloom: { value: null }, uGrid: { value: null }, uGlyphs: { value: null }, uText: { value: this.source }, uNext: { value: this.spare },
        ...size, uFrom: { value: new Vector2() }, uFoot: { value: new Vector2() }, uPaint: { value: new Vector3(0.3, 0.33, 0.37) },
        uSeed: { value: 0 }, uAspect: { value: 1.6 }, uGlow: { value: glow }, uWave: { value: 0 }, uTurn: { value: 0 }, uThing: { value: 0 }, uPulse: { value: 1 }, uCols: { value: 1 },
      },
      vertexShader: SHEET,
      fragmentShader: `uniform sampler2D uTex, uBloom, uGrid, uGlyphs, uText, uNext; uniform vec2 uRes, uCell, uFrom, uFoot; uniform vec3 uPaint;
        uniform float uSeed, uAspect, uGlow, uWave, uTurn, uThing, uPulse, uCols; varying vec2 vUv;
        ${NOISE}
        int read(sampler2D t, float i){ i = mod(i, ${LONG}.); return int(texelFetch(t, ivec2(int(mod(i, 256.)), int(i/256.)), 0).r*255. + .5); }
        void main(){
          vec2 at = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y); vec2 cell = floor(at/uCell); vec2 in_ = floor(at - cell*uCell);
          vec4 here = texture2D(uTex, vUv); vec4 there = texelFetch(uGrid, ivec2(cell), 0);
          float h = hash(cell + 7.); vec2 mid = (cell + .5)*uCell; float far = length(uRes);
          // the change runs over the room from where it was asked for, a little ragged
          float front = uWave*1.3 - distance(mid, uFrom)/far - h*.14;
          float turned = uTurn*1.3 - distance(mid, uFoot)/far - h*.1;
          float real = (1. - here.a)*step(h, uThing);
          float coded = step(0., front)*(1. - real);
          // what's real has a light of its own: a black camera on a dark shelf has to be made out
          float dim = 1. - smoothstep(0., .4, dot(here.rgb, vec3(.3, .59, .11)));
          vec3 c = mix(here.rgb*(1. + 1.5*dim*real*uWave) + .012*real*uWave, there.rgb, coded) + texture2D(uBloom, vUv).rgb*uGlow*(1. - .5*coded);
          vec2 q = (vUv - .5)*vec2(min(uAspect, 1.4), 1.);
          c *= 1. - dot(q, q)*.42*(1. - coded);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          vec3 g = gl_FragColor.rgb; float l = dot(g, vec3(.2126,.7152,.0722));
          g = mix(vec3(l), g, 1.16 + .3*coded); g = mix(g, g*g*(3.-2.*g), .34); gl_FragColor.rgb = max(g, 0.);
          #include <colorspace_fragment>
          if (coded > 0.) {
            vec3 p = gl_FragColor.rgb; float lum = dot(p, vec3(.3, .59, .11));
            // bare wall and floor step back: what isn't the colour of the paint is a thing
            vec3 own = there.rgb/(there.r + there.g + there.b + .0001);
            float k = .3 + .7*min(1., max(0., dot(abs(own - uPaint), vec3(1.)) - .05)*3.6 + max(0., lum - .5)*2.6);
            k *= mix(.55, 1., smoothstep(.02, .1, lum));
            // and so does everything behind the words
            k *= mix(.1, 1., smoothstep(.09, .3, distance(at*vec2(.52, 1.5), uFoot*vec2(.52, 1.5))/far));
            float i = cell.y*uCols + cell.x;
            int ch = turned > 0. ? read(uNext, i) : read(uText, i);
            float edge = max(step(0., front)*(1. - smoothstep(0., .07, front))*step(uWave, .999), step(0., turned)*(1. - smoothstep(0., .05, turned))*step(.001, uTurn)*step(uTurn, .999));
            if (edge > .25) ch = ${FIRST + 1} + int(hash(cell + floor(uSeed*9.))*92.);
            ch = clamp(ch - ${FIRST}, 0, 95);
            vec2 of = vec2(float(ch - (ch/${ACROSS})*${ACROSS}), float(ch/${ACROSS}) + (k > .42 ? ${DOWN}. : 0.));
            float ink = texelFetch(uGlyphs, ivec2(of*uCell + in_), 0).r;
            float ring = exp(-pow((distance(mid, uFoot)/far - uPulse*1.15)*16., 2.))*(1. - uPulse)*step(uPulse, .999);
            // letters cover a third of their cell at most: lit as much more, or the room would be a dim one
            float top = max(max(p.r, p.g), max(p.b, .02)); vec3 lit = p/top*min(1., pow(top, .6)*1.12);
            vec3 back = mix(${INK}, p, .44*k + .1*ring);
            vec3 front_ = mix(${INK}, min(lit + .06*k, 1.), min(1., k*.95 + .07 + ring*.6));
            front_ = mix(front_, vec3(1., .773, .192), edge);
            gl_FragColor.rgb = mix(back, front_, ink);
          }
          gl_FragColor.rgb += (hash(gl_FragCoord.xy + uSeed) - .5)*.012;
        }`,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.finish.toneMapped = true;
    void fetch("/studio/source.txt").then(async (r) => {
      if (!r.ok) return;
      this.code = await r.text();
      fill(this.source, this.word || this.code);
      redraw();
    }, () => {});
  }

  get on() {
    return this.finish.uniforms.uWave.value > 0;
  }
  /** it changes this moment, so every picture counts */
  get busy() {
    const u = this.finish.uniforms;
    return u.uWave.value !== +this.up || u.uPulse.value < 1 || u.uTurn.value > 0 || u.uThing.value !== +this.asked || !!this.wait;
  }

  private lettered = "";
  size(W: number, H: number, ratio: number, w: number) {
    const type = this.small || w < 700 ? 9 : 10;
    const cell = new Vector2(Math.max(4, Math.round(type * 0.6 * ratio)), Math.max(7, Math.round(type * 1.12 * ratio)));
    const u = this.finish.uniforms;
    (u.uRes.value as Vector2).set(W, H);
    (u.uCell.value as Vector2).copy(cell);
    u.uAspect.value = W / H;
    const [cols, rows] = [Math.ceil(W / cell.x), Math.ceil(H / cell.y)];
    u.uCols.value = cols;
    if (!this.grid) this.grid = new WebGLRenderTarget(cols, rows, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, colorSpace: LinearSRGBColorSpace });
    else this.grid.setSize(cols, rows);
    const key = cell.toArray().join();
    if (key === this.lettered) return;
    this.lettered = key;
    (u.uGlyphs.value as Texture | null)?.dispose();
    u.uGlyphs.value = letters(cell.x, cell.y);
    // (its own typeface may only be on its way)
    void document.fonts?.load(`700 ${cell.y}px ${mono()}`, "a").then((f) => {
      if (!f.length || key !== this.lettered) return;
      (u.uGlyphs.value as Texture).dispose();
      u.uGlyphs.value = letters(cell.x, cell.y);
      this.redraw();
    }, () => {});
  }

  /** from here on in code (or not any more); `from`: where that starts, in points of the picture */
  write(on: boolean, from: Vector2, foot: Vector2) {
    this.up = on;
    (this.finish.uniforms.uFrom.value as Vector2).copy(from);
    (this.finish.uniforms.uFoot.value as Vector2).copy(foot);
  }
  foot(at: Vector2) {
    (this.finish.uniforms.uFoot.value as Vector2).copy(at);
  }
  /** the paint's own colour, which steps back */
  paint(c: Color) {
    const s = c.r + c.g + c.b + 1e-4;
    (this.finish.uniforms.uPaint.value as Vector3).set(c.r / s, c.g / s, c.b / s);
  }
  /** something else is to stand out: `then` once what did is written again */
  thing(on: boolean, then: () => void) {
    if (this.finish.uniforms.uThing.value > 0) {
      this.asked = false;
      this.wait = () => {
        then();
        this.asked = on;
      };
    } else {
      then();
      this.asked = on;
    }
  }
  /** a word all over the room; "" for its own code again */
  say(word: string) {
    if (word === this.word) return;
    this.word = word;
    // (still busy with the one before: that one is there now)
    if (this.finish.uniforms.uTurn.value > 0) this.turned();
    fill(this.finish.uniforms.uNext.value as DataTexture, word || this.code);
    this.finish.uniforms.uTurn.value = 0.001;
  }
  private turned() {
    const u = this.finish.uniforms;
    [u.uText.value, u.uNext.value] = [u.uNext.value, u.uText.value];
    u.uTurn.value = 0;
  }
  /** a key was struck */
  pulse() {
    this.finish.uniforms.uPulse.value = 0;
  }

  /** a step on; true while something changes */
  move(dt: number, calm: boolean) {
    if (!this.busy) return false;
    const u = this.finish.uniforms;
    const go = (v: number, to: number, s: number) => (calm ? to : v < to ? Math.min(to, v + dt / s) : Math.max(to, v - dt / s));
    u.uWave.value = go(u.uWave.value, +this.up, this.up ? 1.15 : 0.6);
    u.uPulse.value = go(u.uPulse.value, 1, 0.8);
    u.uThing.value = go(u.uThing.value, +this.asked, this.asked ? 0.38 : 0.16);
    if (this.wait && u.uThing.value === 0) {
      this.wait();
      this.wait = null;
    }
    if (u.uTurn.value > 0 && (u.uTurn.value = c01(go(u.uTurn.value, 1, 1))) === 1) this.turned();
    return true;
  }

  draw(room: Texture, bloom: Texture, seed: number, pass: (m: ShaderMaterial, to: WebGLRenderTarget | null) => void) {
    this.gather.uniforms.uTex.value = room;
    pass(this.gather, this.grid);
    const u = this.finish.uniforms;
    u.uTex.value = room;
    u.uBloom.value = bloom;
    u.uGrid.value = this.grid!.texture;
    u.uSeed.value = seed;
    pass(this.finish, null);
  }

  dispose() {
    this.grid?.dispose();
    this.gather.dispose();
    this.finish.dispose();
    this.source.dispose();
    this.spare.dispose();
    (this.finish.uniforms.uGlyphs.value as Texture | null)?.dispose();
  }
}

function stream(text: string) {
  const t = new DataTexture(new Uint8Array(LONG), 256, LONG / 256, RedFormat, UnsignedByteType);
  fill(t, text);
  return t;
}
function fill(t: DataTexture, text: string) {
  const px = t.image.data as Uint8Array;
  // (accents have no letter of their own here)
  const plain = text.normalize("NFD").replace(/[^\x20-\x7e]/g, "");
  const s = plain.length > 200 ? plain : plain ? `${plain} ` : " ";
  for (let i = 0; i < LONG; i++) px[i] = s.charCodeAt(i % s.length);
  t.needsUpdate = true;
}

const mono = () => getComputedStyle(document.body).getPropertyValue("--font-mono") || "monospace";
/** every printable character, drawn to the very size of a cell */
function letters(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w * ACROSS;
  c.height = h * DOWN * 2;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const px = Math.min(w / 0.6, h * 0.92);
  for (const [k, weight] of [500, 800].entries()) {
    g.font = `${weight} ${px}px ${mono()}`;
    for (let i = 0; i < 95; i++) g.fillText(String.fromCharCode(FIRST + i), ((i % ACROSS) + 0.5) * w, (Math.floor(i / ACROSS) + k * DOWN + 0.78) * h);
  }
  const from = g.getImageData(0, 0, c.width, c.height).data;
  const to = new Uint8Array(c.width * c.height);
  for (let i = 0; i < to.length; i++) to[i] = from[i * 4 + 3];
  const t = new DataTexture(to, c.width, c.height, RedFormat, UnsignedByteType);
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
