import { Color, type IUniform, type Texture, Vector2, Vector3, Vector4, ShaderMaterial } from "three";
import type { Hour } from "./hours";
import { HALVED } from "./halved";
import { picture } from "./surface";

/**
 * The view from the window: the Garonne at the Pont Neuf, and the dome of
 * La Grave. Everything built was modelled and photographed without its light
 * (scripts/room/garonne.py); that is put on here for the real hour, from the
 * same sun as the room. The sky and the water are made on the spot, so they
 * can move: the river mirrors the bridge in waves that get finer far away.
 */
type Rgb = [number, number, number];
type Key = { e: number; /** straight up, and down where it meets the roofs */ top: Rgb; low: Rgb; /** what the sun puts on things, and what the open sky does */ sun: Rgb; sky: Rgb; /** the river's own colour */ deep: Rgb };
const KEYS: Key[] = [
  { e: -14, top: [0.004, 0.009, 0.05], low: [0.028, 0.045, 0.14], sun: [0.05, 0.075, 0.16], sky: [0.02, 0.034, 0.1], deep: [0.004, 0.009, 0.024] },
  { e: -6, top: [0.03, 0.04, 0.2], low: [0.42, 0.2, 0.26], sun: [0.05, 0.05, 0.09], sky: [0.1, 0.09, 0.2], deep: [0.016, 0.02, 0.05] },
  { e: -1, top: [0.08, 0.08, 0.32], low: [0.85, 0.31, 0.17], sun: [0.5, 0.16, 0.06], sky: [0.19, 0.13, 0.22], deep: [0.03, 0.028, 0.05] },
  { e: 4, top: [0.1, 0.15, 0.42], low: [0.82, 0.42, 0.22], sun: [1.15, 0.45, 0.16], sky: [0.19, 0.16, 0.25], deep: [0.035, 0.035, 0.05] },
  { e: 12, top: [0.045, 0.17, 0.52], low: [0.6, 0.55, 0.5], sun: [1.3, 0.86, 0.48], sky: [0.17, 0.22, 0.31], deep: [0.03, 0.05, 0.05] },
  { e: 30, top: [0.03, 0.15, 0.55], low: [0.4, 0.55, 0.68], sun: [1.3, 1.04, 0.7], sky: [0.16, 0.24, 0.36], deep: [0.022, 0.052, 0.052] },
];
const c01 = (v: number) => Math.min(1, Math.max(0, v));

export type River = { material: ShaderMaterial; /** the light of an hour on it */ light(h: Hour): void; /** another country's picture for as long as it takes; null: Toulouse */ visit(t: Texture | null): void };

const FILES = process.env.ROOM_FILES ?? "/room/";

export function river(uAir: IUniform<Vector2>, small: boolean): River {
  const file = (n: string) => picture(`${FILES}${n}${small && HALVED.has(n) ? "-s" : ""}.webp`, { tiny: n });
  const u = {
    uTex: { value: null as Texture | null },
    uPaint: { value: file("g-paint") },
    uLight: { value: file("g-light") },
    uPlace: { value: file("g-place") },
    uAir,
    uGain: { value: 1 },
    uAt: { value: 0.8 },
    uFit: { value: new Vector4(0, 0, 0, 0) },
    uTop: { value: new Color() },
    uLow: { value: new Color() },
    uSun: { value: new Color() },
    uSky: { value: new Color() },
    uDeep: { value: new Color() },
    uSides: { value: new Vector2(0, 1) },
    uLamps: { value: 0 },
    uNight: { value: 0 },
    /** where the sun or the moon stands on the picture, as tangents; how bright its disc is */
    uDisc: { value: new Vector3(0, 9, 0) },
  };
  const material = new ShaderMaterial({
    uniforms: u,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex, uPaint, uLight, uPlace; uniform vec2 uAir; uniform float uGain, uAt, uLamps, uNight; uniform vec4 uFit;
      uniform vec3 uTop, uLow, uSun, uSky, uDeep, uDisc; uniform vec2 uSides; varying vec2 vUv;
      #define uTime uAir.x
      const vec2 AHEAD = vec2(.6, .44), WIDE = vec2(1.634, 1.02125);
      float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = p - i; f = f*f*(3. - 2.*f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
      float heap(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a*noise(p); p = mat2(1.6, 1.2, -1.2, 1.6)*p + 3.1; a *= .5; } return s; }

      // the sky a way along t (as tangents, up from where it meets the ground)
      vec3 sky(vec2 t, float detail){
        float up = max(t.y, 0.);
        vec3 c = mix(uLow, uTop, 1. - exp(-up*3.6));
        float d = length(t - uDisc.xy);
        c += uSun*(1. - uNight)*(.05*exp(-d*2.4) + .22*exp(-d*9.) + 1.5*exp(-d*30.))*step(uDisc.y, 8.);
        // fair-weather clouds, flat underneath and smaller the further they are, drifting with the wind
        vec2 p = vec2(t.x, 1.)*(.62/(up + .16)) + vec2(uTime*.0045, 0.);
        p.y *= 1.7;
        float k = heap(p*1.15 + 7.3), body = smoothstep(.52, .7, k)*smoothstep(.015, .12, up)*(1. - .55*uNight);
        if (body > .003 && detail > .5) {
          float lit = clamp((k - heap(p*1.15 + 7.3 + vec2(uSides.y - uSides.x, 1.1)*.13))*5. + .55, 0., 1.);
          vec3 cloud = mix(uSky*1.35 + uLow*.32, uSky*.9 + uSun*.52 + uLow*.12, lit);
          c = mix(c, cloud, body*.9);
        } else c = mix(c, uSky + uSun*.3 + uLow*.3, body*.75);
        if (uNight > .01) {
          vec2 g = t*78.; vec2 i = floor(g); float r = hash(i + 4.);
          vec2 o = g - i - .5 - (vec2(hash(i + 9.), hash(i + 17.)) - .5)*.7;
          c += uNight*(1. - body)*step(.86, r)*smoothstep(.0, .3, up)*exp(-dot(o, o)*70.)*(.25 + 2.2*pow(fract(r*51.), 5.))*vec3(.85, .92, 1.)*(.8 + .2*sin(uTime*1.7 + r*400.));
        }
        // the disc itself
        c += uDisc.z*mix(uSun*7., vec3(1.05, 1., .86), uNight)*smoothstep(.0215, .0195, d)*(1. - .8*body)*(uNight > .5 ? .86 + .26*noise(t*170.) : 1.);
        c += uNight*uDisc.z*vec3(.1, .13, .2)*exp(-d*11.);
        return c;
      }

      void main(){
        vec2 q = (vUv - .5)*1.7 + vec2(uAt, .46);
        if (uFit.z > 0.) { gl_FragColor = vec4(texture2D(uTex, (q - uFit.xy)*uFit.zw + .5).rgb*uGain, 1.); }
        else {
          vec2 t = (q - AHEAD)*WIDE, at = clamp(q, .002, .998);
          // (under the horizon, land is 1 and water three quarters at most)
          float wet = q.y < AHEAD.y ? step(texture2D(uPlace, at).g, .87) : 0.;
          vec2 s = vec2(0.); float down = max(-t.y, .004);
          if (wet > .5) {
            // the point of the river it is: 9 metres under the eye
            vec2 w = vec2(t.x, 1.)*(9./down);
            float fine = 1./(1. + fwidth(w.y)*1.6), mid = 1./(1. + fwidth(w.y)*.4);
            vec2 e = vec2(uTime*.35, uTime*.22);
            float a = noise(w*vec2(.42, .95) + e) - .5, b = noise(w*vec2(.5, 1.1) - e.yx*1.3 + 31.) - .5;
            float c = noise(w*vec2(1.5, 3.2) + e.yx*2.6) - .5, d = noise(w*vec2(1.7, 3.6) - e*2.2 + 11.) - .5;
            s = vec2(a - b, a + b)*mid + vec2(c - d, c + d)*.62*fine;
            // close by, the ripples on the waves
            float near = 1./(1. + fwidth(w.y)*9.);
            if (near > .3) { float g = noise(w*vec2(5.1, 9.7) + e.yx*5.) + noise(w*vec2(6.3, 8.1) - e*4.4 + 5.) - 1.; s += vec2(g*.6, g)*.55*near; }
            // here and there the wind lets go of it
            s *= .45 + .75*smoothstep(.3, .7, noise(w*vec2(.03, .07) + e*.12));
          }
          vec2 move = wet > .5 ? vec2(s.x*.022, s.y*.085)*(.35 + 1.3*smoothstep(.02, .4, down)) : vec2(0.);
          vec2 from = clamp(q + move/WIDE, vec2(.002), vec2(.998, wet > .5 ? AHEAD.y : .998));
          if (wet > .5 && texture2D(uPlace, from).g > .87) from = at;
          vec3 paint = pow(texture2D(uPaint, from).rgb, vec3(2.2)), light = pow(texture2D(uLight, from).rgb, vec3(2.2)), where = texture2D(uPlace, from).rgb;
          if (wet > .5) where.g = min(where.g/.75, 1.);
          float lamps = pow(where.r, 2.2)/.6, haze = pow(where.b, 2.2);
          vec3 c = paint*(uSky*light.r/.8 + uSun*2.*(light.g*uSides.x + light.b*uSides.y) + vec3(1.75, .82, .3)*lamps*uLamps*1.5);
          vec3 air = mix(uLow, uSky, .35);
          c = mix(c, air, haze*.42);
          vec2 look = wet > .5 ? vec2(t.x + move.x, down + move.y*1.6) : t;
          if (where.g < .996) c = mix(sky(look, 1. - wet), c, where.g);
          if (wet > .5) {
            float face = clamp(down*.95 + .05 + s.y*.34, .02, 1.);
            float mirror = .07 + .93*pow(1. - face, 4.2);
            vec3 body = uDeep*(1. + .5*s.y) + uDeep*uSun*.6;
            c = mix(body, c*vec3(.93, .97, .95), clamp(mirror, .16, .95));
            // the sun, or the moon, broken up on the waves under it
            float path = exp(-pow((t.x - uDisc.x)/(.07 + .22*down), 2.));
            float spark = smoothstep(.34, .62, s.y + .35*s.x + .2*path);
            c += spark*(path*.9 + .1*(1. - uNight))*mix(uSun*1.5, vec3(.34, .4, .5), uNight)*smoothstep(.0, .05, down);
          }
          gl_FragColor = vec4(c*uGain, 1.);
        }
      }`,
  });
  return {
    material,
    visit(t) {
      u.uTex.value = t;
    },
    light(h) {
      const e = h.elevation;
      const i = KEYS.findIndex((k) => k.e > e);
      const n = i < 0 ? KEYS.length - 1 : Math.max(1, i);
      const [a, b] = [KEYS[n - 1], KEYS[n]];
      const t = c01((e - a.e) / (b.e - a.e));
      const put = (c: Color, k: "top" | "low" | "sun" | "sky" | "deep") => c.setRGB(...([0, 1, 2].map((j) => a[k][j] + (b[k][j] - a[k][j]) * t) as Rgb));
      put(u.uTop.value, "top");
      put(u.uLow.value, "low");
      put(u.uSun.value, "sun");
      put(u.uSky.value, "sky");
      put(u.uDeep.value, "deep");
      const right = c01(h.toward.x * 1.6 + 0.5);
      u.uSides.value.set(1 - right, right);
      u.uLamps.value = c01((5 - e) / 8);
      const night = (u.uNight.value = c01((-5 - e) / 7));
      // (the moon hangs where the window has room for it)
      if (e < -4) u.uDisc.value.set(0.05, 0.215, night);
      else if (h.toward.z < -0.12) u.uDisc.value.set(-h.toward.x / h.toward.z, -h.toward.y / h.toward.z, c01((e + 1.5) / 2));
      else u.uDisc.value.set(0, 9, 0);
    },
  };
}
