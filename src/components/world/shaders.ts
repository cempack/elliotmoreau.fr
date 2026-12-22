/** every shader the city uses that three.js doesn't already have */

const noise = /* glsl */ `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return vnoise(p)*.5 + vnoise(p*2.03+7.)*.27 + vnoise(p*4.1+3.)*.15 + vnoise(p*8.2)*.08; }
`;

const bayer = /* glsl */ `
float bayer4(vec2 p){ ivec2 i = ivec2(mod(p, 4.)); int k = i.x + i.y*4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[k]+.5)/16.; }
`;

export const skyVert = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p.xyww; }
`;

export const skyFrag = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSky[5]; uniform vec3 uGlow; uniform float uGlowAmt; uniform vec3 uSun; uniform vec3 uMoon; uniform float uMoonPhase;
uniform float uStars; uniform float uTime; uniform vec3 uCloud[3]; uniform float uCover;
${noise}${bayer}
vec3 ramp(float t){ t = clamp(t,0.,.999)*4.; int i = int(t); float f = fract(t);
  if(i==0) return mix(uSky[0],uSky[1],f); if(i==1) return mix(uSky[1],uSky[2],f); if(i==2) return mix(uSky[2],uSky[3],f); return mix(uSky[3],uSky[4],f); }
void main(){
  vec3 d = normalize(vDir);
  float b = bayer4(gl_FragCoord.xy);
  float up = max(d.y, 0.);
  float t = 1. - pow(min(up/.62, 1.), .72);
  vec3 c = ramp((floor(t*18. + b)) / 18.);
  float s = max(dot(d, uSun), 0.);
  float halo = pow(s, 14.)*.55 + pow(s, 90.)*.6;
  c = mix(c, uGlow, floor(halo*uGlowAmt*7. + b)/7.);
  if (uStars > .02) {
    vec2 g = vec2(atan(d.x, -d.z)*150., d.y*170.);
    float h = hash(floor(g));
    float tw = .65 + .35*sin(uTime*(1.+h*3.) + h*40.);
    if (h > .988 && length(fract(g)-.5) < .42) c = mix(c, vec3(.96,.95,.9), uStars*tw*smoothstep(.02,.2,d.y)*(h>.996?1.:.6));
  }
  if (s > .99952) c = vec3(1.,.985,.9);
  float mo = dot(d, uMoon);
  if (mo > .99935 && uStars > .3) {
    vec3 side = normalize(cross(vec3(0,1,0), uMoon));
    float u = dot(d - uMoon, side) / .036;
    float lit = uMoonPhase < .5 ? step(cos(uMoonPhase*6.283), u) : step(u, -cos(uMoonPhase*6.283));
    c = mix(c, vec3(.96,.95,.88), max(lit, .12));
  }
  // clouds on a flat ceiling, drifting; three tones with hard edges
  if (d.y > .035) {
    vec2 p = d.xz / (d.y + .12) * 1.15 + vec2(uTime*.006, 0.);
    float n = fbm(p*vec2(1.,1.5));
    float edge = mix(.72, .42, uCover) + (1.-smoothstep(.03,.16,d.y))*.12;
    float k = n - edge + (b-.5)*.035;
    if (k > 0.) {
      float l = fbm(p*vec2(1.,1.5) - normalize(uSun.xz+vec2(.001))*.12 - vec2(0.,.05));
      vec3 cc = k < .035 ? uCloud[0] : (n - l > .01 ? uCloud[1] : uCloud[2]);
      c = mix(c, cc, (k < .015 ? .6 : .94) * (1. - smoothstep(.997, .9992, s)));
    }
  }
  gl_FragColor = vec4(c, 1.);
}
`;

export const waterVert = /* glsl */ `
uniform mat4 uMirror; varying vec4 vUv4; varying vec3 vWorld;
#include <common>
#include <shadowmap_pars_vertex>
void main(){
  vec4 w = modelMatrix * vec4(position,1.); vWorld = w.xyz; vUv4 = uMirror * w;
  vec3 transformedNormal = normalMatrix * normal; vec4 worldPosition = w;
  #include <shadowmap_vertex>
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const waterFrag = /* glsl */ `
uniform sampler2D uTex; uniform vec3 uDeep; uniform vec3 uGlow; uniform vec3 uSun; uniform float uTime; uniform vec3 uEye; uniform float uGlint;
varying vec4 vUv4; varying vec3 vWorld;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
${noise}
void main(){
  float dist = length(vWorld - uEye);
  float t = floor(uTime*8.)/8.;
  // long horizontal ripples, finer up close
  float a = vnoise(vWorld.xz*vec2(.055,.34) + vec2(t*.22, t*.35));
  float b = vnoise(vWorld.xz*vec2(.16,.95) + vec2(-t*.3, t*.5));
  float rip = (a-.5)*.7 + (b-.5)*.5;
  vec2 uv = vUv4.xy / vUv4.w;
  uv.x += rip * .006; uv.y += rip * .016 * (1. + 24./dist);
  vec3 r = texture2D(uTex, uv).rgb;
  vec3 v = normalize(uEye - vWorld);
  float fres = .34 + .58*pow(1. - max(v.y, 0.), 3.);
  vec3 c = mix(uDeep, r, clamp(fres, 0., .92));
  c += (rip > .2 ? .05 : rip < -.26 ? -.035 : 0.) * (uGlow*.6+.4);
  vec3 h = normalize(uSun + v);
  float g = pow(max(h.y, 0.), 60.) * step(.6, vnoise(vWorld.xz*vec2(.35,1.6)+t*1.4));
  c = mix(c, uGlow, clamp(g*uGlint, 0., .85));
  gl_FragColor = vec4(c, 1.);
}
`;

export const postVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const postFrag = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uColor; uniform sampler2D uDepth; uniform vec2 uPx; uniform float uNear; uniform float uFar;
uniform vec3 uFog; uniform vec3 uInk; uniform float uFade; uniform float uFogFar;
uniform float uRain; uniform float uTime; uniform float uWind; uniform vec3 uVeil;
${noise}${bayer}
float lin(float d){ float z = d*2.-1.; return 2.*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }
float at(vec2 o){ return lin(texture2D(uDepth, vUv + o*uPx).r); }
void main(){
  vec3 c = texture2D(uColor, vUv).rgb;
  float raw = texture2D(uDepth, vUv).r;
  float d = lin(raw);
  float l = at(vec2(-1,0)), r = at(vec2(1,0)), u = at(vec2(0,1)), w = at(vec2(0,-1));
  if (raw < .99999) {
    float fog = clamp((d-230.)/uFogFar, 0., .88);
    c = mix(c, uFog, fog);
    // ink where something nearer ends, a light edge where two faces of it meet
    float far = max(max(l, r), max(u, w)) - d;
    float ridge = (d-l)+(d-r) ; float ridge2 = (d-u)+(d-w);
    if (far > .1 + d*.05) c = mix(c, uInk, .62*(1.-fog));
    else if (min(ridge, ridge2) < -.0035*d && max(abs(l-r), abs(u-w)) < d*.05) c *= 1.13;
  }
  // rain: short slanted strokes, three depths, on the pixel grid
  if (uRain > .01) {
    for (int i = 0; i < 3; i++) {
      float k = 1. + float(i)*.6;
      vec2 p = gl_FragCoord.xy*k + vec2(gl_FragCoord.y*k*(.18+uWind*.5), uTime*(150.+float(i)*40.));
      vec2 cell = floor(p/vec2(9., 26.));
      if (hash(cell + float(i)*17.) < uRain*.5 && fract(p.x/9.) < .12*k && fract(p.y/26.) < .42) c = mix(c, uFog*1.5+.08, .42/k);
    }
  }
  // clouds closing over the lens on the way up to Atlas
  if (uFade > .001) {
    vec2 q = (vUv-.5)*vec2(uPx.y/uPx.x, 1.);
    float puff = fbm(q*3.2 + vec2(uTime*.05, -uFade*2.4));
    float k = smoothstep(0., .14, uFade*1.25 - puff*.95 + (bayer4(gl_FragCoord.xy)-.5)*.05);
    vec3 v = uVeil * (fbm(q*3.2 + vec2(uTime*.05, -uFade*2.4) + .06) < puff ? 1. : .84);
    c = mix(c, v, k);
  }
  // colour in steps, with the dither the rest of emOS uses
  float b = bayer4(gl_FragCoord.xy) - .5;
  c = pow(max(c, 0.), vec3(1./2.2));
  c = mix(vec3(dot(c, vec3(.3,.59,.11))), c, 1.16); c = c*c*(3.-2.*c)*.35 + c*.65;
  c = floor(c*26. + .5 + b*.9) / 26.;
  gl_FragColor = vec4(c, 1.);
}
`;

/** brick courses, leaf mottling and the lit windows, spliced into MeshLambertMaterial */
export const skinVertPars = /* glsl */ `attribute vec2 skin; varying vec2 vSkin; varying vec3 vAt; varying vec3 vFace;`;
export const skinVert = /* glsl */ `vSkin = skin; vAt = (modelMatrix * vec4(position,1.)).xyz; vFace = normalize(mat3(modelMatrix)*normal);`;
export const skinFragPars = /* glsl */ `varying vec2 vSkin; varying vec3 vAt; varying vec3 vFace; uniform float uDark; uniform vec3 uLamp; uniform float uClock;
float h2(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }`;
export const skinFrag = /* glsl */ `
{
  float u = abs(vFace.x) > .5 ? vAt.z : vAt.x;
  if (vSkin.x > .5 && vSkin.x < 1.5 && abs(vFace.y) < .7) {
    // courses: only where a course is wider than a pixel or two
    float w = fwidth(vAt.y);
    float k = 1. - smoothstep(.12, .5, w);
    float row = floor(vAt.y/.55);
    float line = step(fract(vAt.y/.55), .2);
    float joint = step(fract(u/1.5 + .5*mod(row,2.)), .1);
    diffuseColor.rgb *= 1. - .2*max(line, joint)*k;
    diffuseColor.rgb *= .94 + .12*h2(vec2(row, floor(u/1.5 + .5*mod(row,2.))))*k + .04*h2(floor(vec2(u,vAt.y)/3.));
  } else if (vSkin.x > 1.5 && vSkin.x < 2.5) {
    diffuseColor.rgb *= .95 + .08*h2(floor(vec2(u, vAt.y+vAt.z)/1.3));
  } else if (vSkin.x > 2.5 && vSkin.x < 3.5) {
    diffuseColor.rgb *= .84 + .34*h2(floor(vAt.xz*1.6) + floor(vAt.y*1.6));
  }
}
`;
export const skinGlow = /* glsl */ `
if (vSkin.x > 3.5) totalEmissiveRadiance += diffuseColor.rgb * .5 * (1. - uDark*.8);
if (vSkin.y > .001 && uDark > vSkin.y) totalEmissiveRadiance += uLamp * (1.25 + .3*h2(floor(vAt.xz)));
`;
