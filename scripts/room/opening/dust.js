/**
 * The opening: a beam of light through the window of a dark room, and the dust in it. As the site
 * arrives the dust settles, object by object, and becomes the room. Every grain has its own place in
 * space (map.py) and ends up as a piece of the hour's photo. Runs in a worker. DATA (the two cameras)
 * is put in by build.mjs.
 */
/* global DATA */
const GLSL = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 uLens;      // the home camera's projection
uniform mat4 uView;      // and where it stands
uniform vec3 uOff;       // how far the eye is from it, in its own directions
uniform vec4 uFit;       // photo to canvas: scale, offset (in clip space)
uniform vec3 uSun, uWarm;
uniform float uT, uQ, uPx, uIn;
uniform vec2 uSize;      // the photo, in canvas pixels
uniform sampler2D uMap, uPhoto;
uniform bool uKnown;
const vec4 WIN = vec4(-.98, .315, .2, 2.41);
float ss(float a, float b, float v){ v = clamp((v - a)/(b - a), 0., 1.); return v*v*(3. - 2.*v); }
/** is this place in the beam: back along the light to the window */
float beam(vec3 p){
  vec2 q = p.xy - uSun.xy*(p.z/uSun.z);
  float s = .035 + p.z*.02;
  vec2 a = smoothstep(WIN.xz - s, WIN.xz + s, q)*(1. - smoothstep(WIN.yw - s, WIN.yw + s, q));
  float bar = 1. - .6*exp(-pow((q.x + .33)/(.035 + p.z*.012), 2.)) - .4*exp(-pow((q.y - .98)/(.03 + p.z*.012), 2.));
  return a.x*a.y*max(bar, 0.)*step(0., p.z);
}
vec4 place(vec3 v){ vec4 c = vec4(uLens.x*v.x + uLens.z*v.z, uLens.y*v.y + uLens.w*v.z, 0., -v.z); c.xy = c.xy*uFit.xy + uFit.zw*c.w; c.z = c.w*(1. - 1.2/c.w); return c; }
vec3 world(vec3 v){ return transpose(mat3(uView))*(v - uView[3].xyz); }
`;
const POINTS = `${GLSL}
uniform ivec2 uGrid;
uniform bool uAir;       // the grains in the air, or those that have settled
uniform float uShare;    // of the grains that only float: how many are drawn
uniform vec4 uRoom;      // where they float: x from, x to, z to, how many of them in the beam
out vec3 vCol; out vec2 vUv; out vec3 vLook;
uvec3 pcg(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 drift(vec3 p, float t){ return vec3(sin(1.7*p.y + t*.5) + .6*sin(3.9*p.z - t*.37), .7*sin(2.*p.z + t*.31 + 2.) + .5*sin(3.6*p.x + t*.44), sin(1.7*p.x + t*.41 + 4.) + .6*sin(3.2*p.y - t*.29)); }
void main(){
  gl_Position = vec4(9., 9., 9., 1.); gl_PointSize = 1.; vCol = vec3(0.); vUv = vec2(0.); vLook = vec3(0.);
  ivec2 at = ivec2(gl_VertexID % uGrid.x, gl_VertexID / uGrid.x);
  vec3 h = vec3(pcg(uvec3(gl_VertexID, 7, 31)))/4294967295., k = vec3(pcg(uvec3(gl_VertexID, 91, 3)))/4294967295.;
  vec2 uv = (vec2(at) + .5)/vec2(uGrid);
  vec4 m = uKnown ? texelFetch(uMap, at, 0) : vec4(0.);
  bool has = m.r > 0.;
  // called when its object is, a few grains late
  float e = has ? ss(0., .06, uQ*1.1 - m.g*.96 - min(-log(h.x + 1e-4)*.007, .035)) : 0.;
  if (uAir ? (e > .97 || (e <= 0. && k.z > uShare)) : e < .5) return;
  float d = 1./(.1 + (m.r*255. - 1.)/254.*(1./1.2 - .1));
  vec2 n = vec2(uv.x*2. - 1., 1. - uv.y*2.);
  vec3 home = has ? world(vec3((n.x + uLens.z)*d/uLens.x, (n.y + uLens.w)*d/uLens.y, -d)) : vec3(0.);
  vec3 p = home;
  if (e < 1.) {
    vec3 free;
    if (k.x < uRoom.w) { vec2 w = mix(WIN.xz, WIN.yw, h.yz); float far = pow(k.y, .8)*w.y/uSun.y; free = vec3(w, 0.) - uSun*far; }
    else free = vec3(mix(uRoom.x, uRoom.y, h.y), 2.9*h.z, uRoom.z*k.y);
    free += drift(free, uT)*.13;
    free.y -= mod(uT*.012*(1. + k.z), .3);
    p = mix(free, home, e) + drift(home*1.6 + h, uT*1.5)*sin(e*3.1416)*.1;
  }
  vec3 v = (uView*vec4(p, 1.)).xyz - uOff;
  if (v.z > -.4) return;
  gl_Position = place(v);
  vUv = uv;
  vec3 photo = has ? textureLod(uPhoto, uv, 0.).rgb : vec3(0.);
  if (uAir) {
    float big = pow(k.y, 14.);
    float lit = beam(p), tw = .6 + .4*sin(uT*(1.5 + 4.*h.y) + h.z*40.);
    float s = (1. + big*7./max(-v.z, .8))*uPx;
    float on = (lit*(e > 0. ? .7 : 1.) + .035 + .3*sin(e*3.1416))*(1. - ss(.6, .97, e))*tw*pow(2.6/-v.z, .8);
    vCol = mix(uWarm, photo*1.5 + .08, ss(.12, .6, e))*on*(.34 + big*.35)*uIn;
    gl_PointSize = max(s, 1.);
    vLook = vec3(0., 1., 0.);
  } else {
    // a settled grain is a piece of the photo; it grows until it touches the next
    vec2 cell = uSize/vec2(uGrid);
    float s = max(cell.x, cell.y)*mix(.35, 1.45, ss(.5, 1., e))*(1. + min(length(uOff)*1.1, .8)*ss(.8, 1., e));
    gl_PointSize = s;
    vLook = vec3(s/uSize.x, e, s/uSize.y);
  }
}`;
const GRAIN = `${GLSL}
uniform bool uAir;
in vec3 vCol; in vec2 vUv; in vec3 vLook; out vec4 o;
void main(){
  vec2 c = gl_PointCoord - .5;
  if (uAir) { float r = length(c); o = vec4(vCol*(1. - smoothstep(.2, .5, r)), 0.); return; }
  if (vLook.y < .99 && dot(c, c) > .25) discard;
  o = vec4(texture(uPhoto, vUv + c*vLook.xz).rgb*mix(.72, 1., ss(.5, 1., vLook.y)), 1.);
}`;
const WALL = `#version 300 es
void main(){ gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), .9999, 1.); }`;
/** the dark room itself, the window, and the light in the air */
const AIR = `${GLSL}
uniform vec2 uRes; uniform bool uFog; uniform vec3 uDark, uSky, uLow; uniform float uHas;
out vec4 o;
float noise(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec2 n = (gl_FragCoord.xy/uRes*2. - 1. - uFit.zw)/uFit.xy;
  vec3 dir = transpose(mat3(uView))*normalize(vec3((n.x + uLens.z)/uLens.x, (n.y + uLens.w)/uLens.y, -1.));
  vec3 eye = world(uOff);
  // the box of the room: back, floor, ceiling, sides
  vec3 to = (mix(vec3(-3., 0., 0.), vec3(3., 3.1, 9.), step(0., dir)) - eye)/dir;
  float far = min(min(to.x, to.y), to.z);
  vec3 hit = eye + dir*far;
  float left = 1. - ss(.55, .95, uQ);
  if (uFog) {
    float sum = 0., st = far/20., j = noise(gl_FragCoord.xy);
    for (int i = 0; i < 20; i++) { vec3 p = eye + dir*(float(i) + j)*st; sum += beam(p)*exp(-p.z*.16)*(.75 + .25*sin(p.x*3. + p.y*2.3 - uT*.35 + sin(p.z*2.1 + uT*.2))); }
    o = vec4(uWarm*sum*st*.115*uIn*left, 0.);
    return;
  }
  bool back = to.z <= to.x && to.z <= to.y;
  vec2 mid = vec2((WIN.x + WIN.y)*.5, (WIN.z + WIN.w)*.5), size = vec2(WIN.y - WIN.x, WIN.w - WIN.z)*.5;
  vec2 q = abs(hit.xy - mid) - size;
  float away = length(vec3(max(q, 0.), hit.z*.75));
  // a dark that has a shape: the walls near the window catch a little, the floor a little more
  float facing = back ? .5 : to.y < to.x ? (dir.y < 0. ? 1.25 : .55) : .8;
  vec3 c = uDark*(.45 + .5*exp(-away*.55)) + uSky*facing*exp(-away*1.15)*.13*uIn;
  if (dir.y < 0. && !back && to.y < to.x) c += uWarm*beam(vec3(hit.x, .001, hit.z))*.36*exp(-hit.z*.1)*uIn;
  if (back) {
    float in_ = 1. - smoothstep(-.012, .012, max(q.x, q.y));
    if (in_ > 0.) {
      vec4 h = uView*vec4(hit, 1.);
      vec2 uv = vec2(uLens.x*h.x + uLens.z*h.z, uLens.y*h.y + uLens.w*h.z)/-h.z*.5 + .5; uv.y = 1. - uv.y;
      vec3 sky = mix(uLow, uSky, ss(.9, 2.3, hit.y));
      float rail = max(smoothstep(.02, .0, abs(hit.y - .98)), 0.);
      sky *= 1. - .85*rail;
      vec3 ph = texture(uPhoto, uv).rgb*(uKnown && texture(uMap, uv).r > .002 ? .10 : 1.);
      sky = mix(sky, ph, uHas);
      float burn = 1.45 - .45*ss(.1, .8, uQ);
      sky = 1. - pow(max(1. - sky, 0.), vec3(burn));
      c = mix(c, sky*uIn, in_);
    } else c += uSky*exp(-length(max(q, 0.))*5.)*.16*uIn*left;
  }
  c += (noise(gl_FragCoord.xy) - .5)/160.;
  o = vec4(c, 1.);
}`;
/** the light in the air is soft: drawn at a quarter of the size, where its 20 steps a point cost a sixteenth */
const SOFT = 4;
const SPREAD = `#version 300 es
precision highp float; uniform sampler2D uSoft; uniform vec2 uRes; out vec4 o; void main(){ o = vec4(texture(uSoft, gl_FragCoord.xy/uRes).rgb, 0.); }`;
const LAST = `#version 300 es
precision highp float; uniform float uK; out vec4 o; void main(){ o = vec4(0., 0., 0., uK); }`;

const LIGHT = {
  day: { warm: [1, 0.8, 0.54], dark: [0.052, 0.066, 0.108], sky: [0.5, 0.74, 0.93], low: [0.98, 0.9, 0.78], sun: [0.37, 0.345, -0.878] },
  dusk: { warm: [1, 0.55, 0.3], dark: [0.075, 0.05, 0.09], sky: [0.55, 0.42, 0.62], low: [1, 0.62, 0.4], sun: [0.44, 0.25, -0.86] },
  night: { warm: [0.5, 0.64, 1], dark: [0.03, 0.036, 0.085], sky: [0.05, 0.08, 0.22], low: [0.12, 0.17, 0.36], sun: [0.28, 0.4, -0.87] },
};
const c01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => ((v = c01(v)), v * v * (3 - 2 * v));

export class Dust {
  constructor(canvas, o) {
    const gl = (this.gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: true, premultipliedAlpha: true, powerPreference: "high-performance" }));
    if (!gl) throw new Error("no webgl2");
    this.canvas = canvas;
    this.quick = !!o.quick;
    this.look = LIGHT[o.sky === "dawn" ? "dusk" : o.sky] ?? LIGHT.day;
    this.load = 0; // what has really arrived, 0 to 1
    this.ready = false; // the room stands behind this
    this.q = 0; // how much of the room has settled: follows `load`
    this.pace = 0;
    this.t = 0;
    this.has = 0;
    this.end = -1;
    this.sharp = 1; // lowered where the machine can't keep up
    this.slow = 0;
    this.half = false; // half the pictures do
    this.shape = o.w / o.h < 1.15 ? DATA.tall : DATA.wide;
    this.points = this.program(POINTS, GRAIN);
    this.air = this.program(WALL, AIR);
    this.spread = this.program(WALL, SPREAD);
    this.last = this.program(WALL, LAST);
    this.fine = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    gl.getExtension("OES_texture_half_float_linear");
    gl.bindVertexArray(gl.createVertexArray());
    this.size(o.w, o.h, o.ratio);
  }
  program(v, f) {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join());
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--; ) {
      const { name } = gl.getActiveUniform(p, i);
      at[name] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  }
  texture(unit, bitmap, near) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
  }
  /** where the grains go, and what they become */
  give(map, photo) {
    this.texture(0, map, true);
    this.texture(1, photo, false);
    this.grid = [map.width, map.height];
    map.close?.();
    photo.close?.();
  }
  size(w, h, ratio) {
    [this.w, this.h, this.ratio] = [w, h, ratio];
    // sharper than this shows no difference on dust, and the room is being put together at the same time
    const r = Math.min(ratio, Math.sqrt(1.7e6 / (w * h))) * this.sharp;
    this.canvas.width = Math.round(w * r);
    this.canvas.height = Math.round(h * r);
    this.px = r;
    this.soften();
    const D = this.shape;
    const k = D === DATA.tall && w / h < 0.514 ? w / D.w : Math.max(w / D.w, h / D.h);
    this.fit = [(D.w * k) / w, (D.h * k) / h, 0, 0];
    this.photo = [D.w * k * r, D.h * k * r];
  }

  /** where the light in the air is drawn */
  soften() {
    const { gl } = this;
    const [w, h] = (this.soft = [Math.ceil(this.canvas.width / SOFT), Math.ceil(this.canvas.height / SOFT)]);
    this.haze ??= gl.createTexture();
    this.into ??= gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.haze);
    if (this.fine) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE);
    for (const s of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, s, gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.into);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.haze, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** nothing left to download */
  get near() {
    return this.ready || this.load >= 0.999;
  }
  /**
   * The dust settles as things arrive: softly, never ahead of them for long, never back, and
   * never faster than can be watched. With everything there at once that makes two seconds or so.
   */
  follow(dt) {
    const known = !!this.grid;
    const to = this.near ? 1 : known ? this.load * 0.97 : 0;
    const gap = Math.max(0, to - this.q);
    const want = known ? Math.min(this.quick ? 0.62 : 0.44, gap * (this.near ? 4 : 1.6) + (this.near ? 0.1 : 0)) : 0;
    this.pace += (want - this.pace) * (1 - Math.exp(-dt * (want > this.pace ? 6 : 3)));
    // while nothing comes a few grains still find their place, ever fewer
    const creep = known && !this.near ? 0.006 * Math.max(0, 1 - Math.max(0, this.q - to) / 0.03) : 0;
    this.q = Math.min(1, this.q + Math.max(this.pace, creep) * dt);
    if (known) this.has = Math.min(1, this.has + dt / 0.5);
  }
  /** a machine that can't keep up gets fewer pixels and grains, then half the pictures (run.js) */
  keepUp(dt) {
    this.slow += (dt - this.slow) * 0.12;
    if (this.t < 0.5 || this.slow < 0.024 || this.half) return;
    if (this.sharp > 0.6) {
      this.sharp *= 0.75;
      this.size(this.w, this.h, this.ratio);
    } else this.half = true;
    this.slow = 0.012;
  }

  use({ p, at }) {
    const { gl, shape: D, look, q, t } = this;
    gl.useProgram(p);
    const tall = D === DATA.tall;
    // the eye steps back a little as the room takes shape, and is never quite still
    const o = 1 - smooth(q / 0.96);
    const set = (n, f, ...v) => at[n] && gl[f](at[n], ...v);
    set("uLens", "uniform4fv", D.lens);
    set("uView", "uniformMatrix4fv", false, D.view);
    set("uOff", "uniform3f", o * ((tall ? 0.02 : 0.24) + (tall ? 0.03 : 0.08) * Math.sin(t * 0.23)), o * (0.08 + 0.04 * Math.sin(t * 0.31)), -o * (tall ? 0.4 : 0.75));
    set("uFit", "uniform4fv", this.fit);
    // (a phone looks at the wall beside the window: there the light comes from the other side)
    const s = tall ? [-0.62, 0.36, -0.7] : look.sun;
    const n = Math.hypot(...s);
    set("uSun", "uniform3f", ...s.map((v) => v / n));
    set("uWarm", "uniform3fv", look.warm);
    set("uDark", "uniform3fv", look.dark);
    set("uSky", "uniform3fv", look.sky);
    set("uLow", "uniform3fv", look.low);
    set("uT", "uniform1f", t);
    set("uQ", "uniform1f", q);
    set("uPx", "uniform1f", this.px);
    set("uIn", "uniform1f", smooth(t / 0.8));
    set("uHas", "uniform1f", this.has);
    set("uSize", "uniform2fv", this.photo);
    set("uRes", "uniform2f", this.canvas.width, this.canvas.height);
    set("uMap", "uniform1i", 0);
    set("uPhoto", "uniform1i", 1);
    set("uSoft", "uniform1i", 2);
    set("uKnown", "uniform1i", this.grid ? 1 : 0);
    set("uGrid", "uniform2iv", this.grid ?? [700, 500]);
    set("uShare", "uniform1f", (tall ? 0.2 : 0.3) * this.sharp);
    set("uRoom", "uniform4fv", tall ? [-0.6, 3, 5.2, 0.7] : [-3, 3, 6.4, 0.6]);
    return set;
  }
  /** one picture; false once there is nothing left to draw */
  frame(dt) {
    this.t += dt;
    this.follow(dt);
    this.keepUp(dt);
    const { gl } = this;
    const count = this.grid ? this.grid[0] * this.grid[1] : 350000;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.use(this.air)("uFog", "uniform1i", 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (this.grid) {
      this.use(this.points)("uAir", "uniform1i", 0);
      gl.drawArrays(gl.POINTS, 0, count);
    }
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (this.q < 0.999) {
      this.use(this.points)("uAir", "uniform1i", 1);
      gl.drawArrays(gl.POINTS, 0, count);
    }
    gl.disable(gl.DEPTH_TEST);
    if (this.q < 0.95) {
      const set = this.use(this.air);
      set("uFog", "uniform1i", 1);
      set("uRes", "uniform2f", ...this.soft);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.into);
      gl.viewport(0, 0, ...this.soft);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.enable(gl.BLEND);
      this.use(this.spread);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // all settled and the room stands behind: this lets go of it (with no photo there is nothing to wait for)
    if (this.ready && this.end < 0 && (this.q > 0.985 || !this.grid)) this.end = this.t;
    if (this.end < 0) return true;
    const k = smooth((this.t - this.end) / 0.55);
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    this.use(this.last)("uK", "uniform1f", k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return k < 1;
  }
}
