/** What light does in a dark room: the picture on the canvas, the beam it comes in, the glow it leaves. */

import { LIT } from "@/lib/crystal";

const POINT = "varying vec2 vUv; varying vec3 vAt; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vAt = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }";
export const flatVertex = POINT;

/**
 * GLSL: the slide at `p`: a picture as it is, crystals as far as they have
 * grown, under a lamp that leaves them their colour. `uRun`: how far its film
 * has taken over; the beam and the floor see it in `uAir`, its thumbnail. `past`
 * is the slide before it, on its way out with what was playing on it: `uShift`
 * goes from 0 to 1, and is 1 with only one there.
 */
const SLIDE = `
uniform sampler2D uPic, uLie, uFilm, uAir, uPic0, uLie0, uFilm0, uAir0; uniform vec2 uGrow, uGrow0, uHold, uHold0; uniform vec4 uCell, uCell0; uniform float uRun, uRun0, uShift;
${LIT}
// (a film's frames come as they are on a screen, not as light)
vec3 light(vec3 c){ return mix(c/12.92, pow((c + .055)/1.055, vec3(2.4)), step(.04045, c)); }
// (a slide that's thrown in the shape of its film fills it)
vec2 hold(vec2 p, vec2 by){ return (p - .5)*by + .5; }
vec3 plate(vec2 p, float lod){ p = hold(p, uHold); vec3 c = textureLod(uPic, p, lod).rgb; return uGrow.x >= 0. ? lit(c, textureLod(uLie, p, lod).rgb, uGrow)*.7 : c; }
vec3 plate0(vec2 p, float lod){ p = hold(p, uHold0); vec3 c = textureLod(uPic0, p, lod).rgb; return uGrow0.x >= 0. ? lit(c, textureLod(uLie0, p, lod).rgb, uGrow0)*.7 : c; }
vec3 slide(vec2 p, float lod){ vec3 c = plate(p, lod); return uRun > 0. ? mix(c, light(textureLod(uAir, p, 0.).rgb), uRun) : c; }
vec3 past(vec2 p, float lod){ vec3 c = plate0(p, lod); return uRun0 > 0. ? mix(c, light(textureLod(uAir0, p, 0.).rgb), uRun0) : c; }
// the film's frame itself, for the canvas
vec3 frame(vec3 c, vec2 p){ return uRun > 0. ? mix(c, light(textureLod(uFilm, uCell.xy + clamp(p, .002, .998)*uCell.zw, 0.).rgb), uRun) : c; }
vec3 frame0(vec3 c, vec2 p){ return uRun0 > 0. ? mix(c, light(textureLod(uFilm0, uCell0.xy + clamp(p, .002, .998)*uCell0.zw, 0.).rgb), uRun0) : c; }
vec3 both(vec2 p, float lod){ vec3 c = slide(p, lod); return uShift < 1. ? mix(past(p, lod), c, uShift) : c; }`;

/** the canvas: linen, and the picture on it as sharp as the lens is set. Poupie can walk through the beam. */
export const clothFragment = `${SLIDE}
uniform sampler2D uDog; uniform vec2 uSize, uSize0, uCloth; uniform vec3 uRoom; uniform float uOn, uBlur, uTime, uWay; uniform vec3 uWalk;
varying vec2 vUv;
// how much of a point is on a slide of this size: its window has round corners, and its edge is as soft as the picture
float window(vec2 at, vec2 size, float soft){ vec2 q = abs(at) - size*.5 + .035; return 1. - smoothstep(-soft, soft, length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .035); }
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec2 at = (vUv - .5)*uCloth;
  vec2 thread = abs(fract(at*vec2(210., 190.)) - .5);
  // (from further away than that the threads can't be told apart, and would only shimmer)
  float weave = 1. + (min(thread.x, thread.y)*2. - .5)*.12*(1. - smoothstep(.12, .4, fwidth(at.x)*210.));
  float hem = smoothstep(0., .012, min(uCloth.x*.5 - abs(at.x), uCloth.y*.5 - abs(at.y)));
  // black velvet, and white linen just as large as the picture
  vec3 c = uRoom*weave*(.1 + .06*hem);
  // one slide pushes the other off the canvas
  float across = uCloth.x*uWay;
  vec2 on = at - vec2(across*(1. - uShift), 0.), off = at + vec2(across*uShift, 0.);
  float in_ = window(on, uSize, .003 + uBlur*.012), out_ = uShift < 1. ? window(off, uSize0, .003) : 0.;
  c += uRoom*weave*(.75 - .5*uOn)*min(in_ + out_, 1.);
  if (in_ + out_ > 0. && uOn > 0.) {
    vec2 p = on/uSize + .5;
    vec3 pic;
    if (uShift < 1.) {
      vec2 p0 = off/uSize0 + .5;
      pic = frame(plate(p, 0.), p)*in_ + frame0(plate0(p0, 0.), p0)*out_;
      in_ = 1.;
    } else if (uBlur > .01) {
      // out of focus every point is a small disc
      pic = vec3(0.);
      float r = uBlur*.011;
      for (int i = 0; i < 14; i++) { float a = float(i)*2.399963; float k = sqrt((float(i) + .5)/14.); vec2 q = p + vec2(cos(a), sin(a)*uSize.x/uSize.y)*r*k; pic += frame(plate(q, uBlur*2.6), q); }
      pic /= 14.;
    } else {
      vec2 h = hold(p, uHold);
      pic = texture2D(uPic, h).rgb;
      if (uGrow.x >= 0.) pic = lit(pic, texture2D(uLie, h).rgb, uGrow)*.7;
      pic = frame(pic, p);
    }
    if (uWalk.z != 0.) {
      vec2 s = vec2((at.x - uWalk.x)*uWalk.z/.96 + .5, (at.y + uSize.y*.5 - .02)/.72);
      if (s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1.) pic *= 1. - .93*step(.5, texture2D(uDog, vec2((s.x + uWalk.y)/4., s.y)).a);
    }
    // a lamp behind glass: a little brighter in the middle, never quite steady
    vec2 v = vUv - .5;
    pic = pow(pic, vec3(1.22))*1.75;
    // white pages shine without burning out what's written on them
    pic /= 1. + .62*pic;
    c += (pic + .004)*in_*uOn*(1.12 - .42*dot(v, v))*(.985 + .015*sin(uTime*31.)*sin(uTime*17.3))*weave;
  }
  gl_FragColor = vec4(c, 1.);
}`;

/**
 * The beam, a pyramid with its tip in the lens: for every point of the window
 * the part of the line of sight inside it is walked, picking up the colours of
 * the picture on their way to the canvas, and the dust.
 */
export const beamVertex = "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }";
export const beamFragment = (steps: number) => `${SLIDE}
uniform vec3 uEye; uniform float uOn, uTime, uDeep, uHaze; varying vec3 vP;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
void main(){
  vec3 rd = vP - uEye; float a = 0., b = 1e3;
  // the four sides, the tip and the canvas, one plane each
  vec4 o = vec4(uEye.z - uEye.x, uEye.z + uEye.x, uEye.z - uEye.y, uEye.z + uEye.y);
  vec4 g = vec4(rd.z - rd.x, rd.z + rd.x, rd.z - rd.y, rd.z + rd.y);
  for (int i = 0; i < 4; i++) { float t = -o[i]/g[i]; if (g[i] > 0.) a = max(a, t); else b = min(b, t); }
  float t0 = (.004 - uEye.z)/rd.z, t1 = (.995 - uEye.z)/rd.z;
  a = max(a, min(t0, t1)); b = min(b, max(t0, t1));
  if (b <= a) discard;
  // (looking along the beam, as on a phone, would be looking at nothing but dust)
  float far = min(length(rd*vec3(1.45, .8, uDeep))*(b - a), 1.1);
  // in front of the picture that outshines it: there it would only be a veil
  vec2 end = abs((uEye + rd*(1. - uEye.z)/rd.z).xy);
  far *= mix(.07, 1., smoothstep(.86, 1.03, max(end.x, end.y)));
  float j = hash(gl_FragCoord.xy + fract(uTime)*7.);
  vec3 sum = vec3(0.);
  for (int i = 0; i < ${steps}; i++) {
    vec3 p = uEye + rd*mix(a, b, (float(i) + j)/${steps}.);
    vec2 q = p.xy/p.z;
    vec2 edge = smoothstep(1., .93, abs(q));
    // slow smoke
    vec3 w = p*vec3(p.z, p.z, 3.)*2.2 + vec3(uTime*.05, -uTime*.035, uTime*.08);
    float smoke = .72 + .28*sin(w.x*3.1 + sin(w.z*2.3))*sin(w.y*3.7 + sin(w.x*1.9 + w.z));
    sum += (both(q*.5 + .5, 4.6) + .05)*edge.x*edge.y*smoke*(1. - .85*smoothstep(.45, .95, p.z))/(.09 + p.z*(.5 + p.z*1.4));
  }
  // a bright picture's beam is no thicker than another's
  vec3 c = sum/${steps}.*far*uOn*uHaze*.62;
  gl_FragColor = vec4(c/(1. + 2.6*max(c.r, max(c.g, c.b))), 1.);
}`;

/** what the canvas gives back to the floor in front of it */
export const poolFragment = `${SLIDE}
uniform float uOn; varying vec2 vUv;
void main(){
  vec3 c = both(vec2(vUv.x*.7 + .15, .12 + .5*(1. - vUv.y)), 6.2);
  vec2 v = vec2((vUv.x - .5)*2., 1. - vUv.y);
  gl_FragColor = vec4(c*uOn*.2*pow(max(0., 1. - v.x*v.x), 1.5)*exp(-v.y*2.6)*smoothstep(0., .05, vUv.y), 1.);
}`;

/** specks of dust, only there while they cross the beam */
export const dustVertex = `
attribute vec3 aSeed; uniform float uTime, uPx; varying float vK;
void main(){
  float z = .07 + .9*fract(aSeed.z + uTime*.004*(aSeed.x - .5));
  vec2 q = fract(aSeed.xy + vec2(uTime*.006, uTime*.009)*(aSeed.zx - .4))*2.2 - 1.1;
  vK = smoothstep(1., .86, abs(q.x))*smoothstep(1., .86, abs(q.y))*(.35 + .65*pow(.5 + .5*sin(uTime*(.5 + aSeed.y) + aSeed.x*40.), 3.))/(.35 + z);
  vec4 v = modelViewMatrix*vec4(q*z, z, 1.);
  gl_Position = projectionMatrix*v; gl_PointSize = uPx*(.55 + aSeed.y)/ -v.z;
}`;
export const dustFragment = "uniform float uOn, uHaze; varying float vK; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vec3(1.,.93,.84)*vK*uOn*uHaze*max(0., 1. - d)*.9, 1.); }";

/** the slides on the light table: `aCell` says which picture, `aGlow` how much of the light gets through */
export const slideVertex = `
attribute vec4 aCell; attribute float aGlow; varying vec2 vUv; varying float vGlow, vTop;
void main(){ vTop = step(.5, normal.y); vGlow = aGlow; vUv = aCell.xy + vec2(uv.x, 1. - uv.y)*aCell.zw; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`;
export const slideFragment = `
uniform sampler2D uSheet; uniform float uOn; varying vec2 vUv; varying float vGlow, vTop;
void main(){ vec3 c = texture2D(uSheet, vUv).rgb; gl_FragColor = vec4(mix(vec3(.3,.25,.19), c, vTop)*vGlow*uOn, 1.); }`;
