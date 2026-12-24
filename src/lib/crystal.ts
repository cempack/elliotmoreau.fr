/**
 * What the projector shows for a project without a picture: a slide of
 * crystals between two polarisers. They grow from their seeds until they
 * meet, and turning one polariser moves the dark fans through them. The
 * colours are those white light takes when a crystal holds one half of it
 * back by a few hundred nanometres. The project's name decides where the
 * seeds lie and how thick the slide is, so each has its own, always the same.
 */

/** a number from a name (the one it starts from spreads the first seven over different colours) */
export const seedOf = (name: string) => Array.from(name).reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 1012);

/**
 * How far one half of the light falls behind, in nm, from the thinnest part of
 * a slide to the thickest, and the lamp it needs: gold, ember, violet, blue,
 * sea, lime, amber, rose.
 */
const GLASS = [
  [355, 520, 1.25],
  [440, 575, 1.75],
  [515, 645, 1.7],
  [590, 700, 1.2],
  [645, 790, 1],
  [745, 860, 0.82],
  [885, 1000, 0.95],
  [955, 1075, 0.95],
] as const;
export const glassOf = (name: string) => GLASS[(seedOf(name) >>> 9) % GLASS.length];

/** `still`: the finished slide. `ink` and `lie`: its colours, and how its needles lie, for `LIT` to light. */
type Kind = "still" | "ink" | "lie";
export const KINDS: Kind[] = ["still", "ink", "lie"];

/** how far the last crystal has to grow before the slide is full */
export const FULL = 1.6;

/** GLSL: the slide `ink`, its needles `lie`, grown as far as `grow.x`, the polariser turned by `grow.y` */
export const LIT = `
vec3 lit(vec3 ink, vec3 lie, vec2 grow){
  vec2 q = lie.xy*2. - 1.;
  float x = clamp(.5 - .5*(q.x*cos(4.*grow.y) + q.y*sin(4.*grow.y)), 0., 1.);
  return ink*(.012 + x*(.4 + .6*x))*smoothstep(-.004, .008, grow.x - lie.z*${FULL.toFixed(1)});
}`;

const VERSION = "#version 300 es\n";
export const VERTEX = "void main(){ gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1)*4. - 1., 0., 1.); }";
/** `uRaw`: the light itself, for a picture that does its own encoding */
export const FRAGMENT = `precision highp float; precision highp int;
uniform vec2 uSize; uniform vec3 uGlass; uniform uint uSeed; uniform int uKind; uniform bool uRaw; out vec4 o;
const float TAU = 6.2831853;
vec2 rand(ivec2 p){ uvec2 v = uvec2(p)*1664525u + 1013904223u + uSeed; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v >> 16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v >> 16u; return vec2(v & 0xffffffu)/16777215.; }
float one(int n){ return rand(ivec2(n, 977)).x; }
float noise(vec2 p){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(rand(i).x, rand(i + ivec2(1, 0)).x, f.x), mix(rand(i + ivec2(0, 1)).x, rand(i + 1).x, f.x), f.y); }
// noise round a circle, a being the part of it gone round, in n steps
float ring(float a, int n, float y){ float x = fract(a)*float(n); int i = int(floor(x)), j = int(floor(y)), k = (i + 1) % n; vec2 f = vec2(fract(x), fract(y)); f = f*f*(3. - 2.*f); i = i % n;
  return mix(mix(rand(ivec2(i, j)).x, rand(ivec2(k, j)).x, f.x), mix(rand(ivec2(i, j + 1)).x, rand(ivec2(k, j + 1)).x, f.x), f.y); }
float cloud(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a*noise(p); p = mat2(1.6, 1.2, -1.2, 1.6)*p; a *= .5; } return s; }
vec3 held(float g){ vec3 c = vec3(0.);
  for (int i = 0; i < 9; i++){ float l = 410. + float(i)*32., s = sin(TAU*.5*g/l);
    vec3 e = vec3(l - 605., l - 548., l - 455.)/vec3(42., 40., 28.), w = exp(-e*e); float v = (l - 442.)/20.; w.r += .28*exp(-v*v); c += s*s*w; }
  return c/vec3(2.55, 2.2, 1.6); }
${LIT}
void slide(vec2 p, out vec3 ink, out vec3 lie){
  vec2 q = p + .05*(vec2(cloud(p*2.3 + 4.), cloud(p*2.3 + 9.)) - .5);
  float first = 1e9, second = 1e9; vec2 at = vec2(0.); int id = 0;
  for (int i = 0; i < 9; i++){
    vec2 r = rand(ivec2(i, 11)), c = vec2(r.x*2. - 1., r.y*1.3 - .65), d = q - c;
    float a = length(d) > 0. ? atan(d.y, d.x) : 0.;
    float k = length(d)*(1. + .1*sin(a*3. + float(i)) + .05*sin(a*7. + float(i)*2.)) + one(i + 40)*.5;
    if (k < first){ second = first; first = k; at = c; id = i; } else second = min(second, k);
  }
  vec2 d = q - at; float r = length(d), me = float(id);
  float bend = .35*(cloud(q*3. + me) - .5), a = (atan(d.y, d.x) + bend*r*3.)/TAU;
  float broad = ring(a, 90, r*2. + me*7.), needles = broad*.5 + ring(a, 260, r*5. + me*3.)*.32 + ring(a, 700, r*9. + me)*.18;
  float turn = a*TAU + bend*1.6 + (needles - .5)*.75;
  float thick = .5 + (one(id + 60) - .5)*.5 + (cloud(q*1.4 + me*2.) - .5)*.9 + (needles - .5)*.38 + .07*sin(r*40. + broad*3.);
  ink = held(mix(uGlass.x, uGlass.y, clamp(thick, 0., 1.)))*mix(.35, 1., smoothstep(0., .012, second - first))*(.62 + .76*needles);
  ink = pow(ink, vec3(1.6))*1.3*uGlass.z; ink = max(mix(vec3(dot(ink, vec3(.3, .6, .1))), ink, 1.18), 0.);
  lie = vec3(vec2(cos(4.*turn), sin(4.*turn))*.5 + .5, clamp(first/${FULL.toFixed(1)}, 0., 1.));
}
void main(){
  vec3 sum = vec3(0.);
  for (int i = 0; i < 4; i++){
    vec3 ink, lie; slide((gl_FragCoord.xy + vec2(i & 1, i >> 1)*.5 - .25 - .5*uSize)/uSize.x*2., ink, lie);
    sum += uKind == 2 ? lie : uKind == 1 ? ink : lit(ink, lie, vec2(9., .5));
  }
  sum /= 4.;
  o = vec4(uKind == 2 ? sum : uRaw ? min(sum, 1.) : pow(min(sum, 1.), vec3(1./2.2)), 1.);
}`;

/** what a slide does to white light on the whole, before the lamp and the polariser take their part */
export function tintOf(name: string): [number, number, number] {
  const [thin, thick, lamp] = glassOf(name);
  const sum: [number, number, number] = [0, 0, 0];
  const n = 16;
  for (let k = 0; k < n; k++) {
    const g = thin + ((thick - thin) * (k + 0.5)) / n;
    const c = [0, 0, 0];
    for (let i = 0; i < 9; i++) {
      const l = 410 + i * 32;
      const s = Math.sin((Math.PI * g) / l) ** 2;
      const w = [Math.exp(-(((l - 605) / 42) ** 2)) + 0.28 * Math.exp(-(((l - 442) / 20) ** 2)), Math.exp(-(((l - 548) / 40) ** 2)), Math.exp(-(((l - 455) / 28) ** 2))];
      for (let j = 0; j < 3; j++) c[j] += s * w[j];
    }
    [2.55, 2.2, 1.6].forEach((all, j) => (sum[j] += (Math.min(1, (c[j] / all) ** 1.6 * 1.3 * lamp) * 0.8) / n));
  }
  return sum;
}

type Bench = { gl: WebGL2RenderingContext; program: WebGLProgram; ready: boolean; at: (name: string) => WebGLUniformLocation | null };
let bench: Bench | null | undefined;
/** Gets the one small context they are all drawn in going, without waiting for its shader: called ahead, the first slide needs no wait. */
export function brew() {
  if (bench === null || (bench && !bench.gl.isContextLost())) return;
  bench = null;
  const gl = document.createElement("canvas").getContext("webgl2", { alpha: false, antialias: false, depth: false });
  const program = gl?.createProgram();
  if (!gl || !program) return;
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = gl.createShader(kind);
    if (!s) return;
    gl.shaderSource(s, VERSION + text);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  bench = { gl, program, ready: false, at: (name) => gl.getUniformLocation(program, name) };
}
function open(): Bench | null {
  brew();
  if (bench && !bench.ready) {
    const { gl, program } = bench;
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.useProgram(program);
      bench.ready = true;
    } else bench = null;
  }
  return bench ?? null;
}

/** This project's slide on `c`, at the size it has. False when this browser can't draw it. */
export function crystal(c: HTMLCanvasElement, name: string, kind: Kind = "still"): boolean {
  const b = open();
  const g = c.getContext("2d");
  if (!b || !g) return false;
  const { gl, at } = b;
  gl.canvas.width = c.width;
  gl.canvas.height = c.height;
  gl.viewport(0, 0, c.width, c.height);
  gl.uniform2f(at("uSize"), c.width, c.height);
  gl.uniform3fv(at("uGlass"), glassOf(name));
  gl.uniform1ui(at("uSeed"), seedOf(name));
  gl.uniform1i(at("uKind"), KINDS.indexOf(kind));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  g.drawImage(gl.canvas as HTMLCanvasElement, 0, 0);
  return true;
}
