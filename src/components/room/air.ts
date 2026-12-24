import { AdditiveBlending, BufferAttribute, BufferGeometry, type DirectionalLight, type IUniform, type Mesh, Points, ShaderMaterial, Vector2, Vector3 } from "three";

/**
 * The window is open: the curtains breathe, the paper lamp turns a little on
 * its cord, and dust floats where the sun comes in. All of it so slow that
 * one only notices the room isn't a picture.
 */

/** where the lamp's cord comes out of the ceiling */
const HOOK = new Vector3(0.08, 2.86, 2.3);

/** for the vertices of a curtain, in metres: x time in seconds, y how much wind */
export const SWAY = /* glsl */ `
  uniform vec2 uAir;
  vec3 sway(vec3 p){
    if (uAir.y < .001) return vec3(0.);
    float t = uAir.x, gust = .45 + .55*sin(t*.31 + p.x*.4)*sin(t*.173 + 1.) + .25*sin(t*.53);
    // hung at the top, held by a cord at the middle, free at the hem
    float free = .3*smoothstep(2.75, 1.9, p.y)*smoothstep(1.02, 1.5, p.y) + smoothstep(1., .05, p.y);
    float a = sin(t*.95 + p.x*3.1 + p.y*1.7), b = sin(t*1.63 - p.x*6.3 + p.y*2.6);
    return vec3((.35*b + .3*gust)*.016, 0., (.65*a + .35*b + .9*gust)*.024)*free*uAir.y;
  }`;

/** the lamp, that far up out of the picture */
export function swing(lamp: Mesh[], t: number, wind: number, up: number) {
  const x = wind * 0.011 * Math.sin(t * 1.21) * (0.6 + 0.4 * Math.sin(t * 0.17));
  const z = wind * 0.013 * Math.sin(t * 1.33 + 1) * (0.6 + 0.4 * Math.sin(t * 0.23 + 2));
  for (const m of lamp) {
    m.rotation.set(x, 0, z);
    m.position.copy(HOOK).multiplyScalar(-1).applyEuler(m.rotation).add(HOOK);
    m.position.y += up;
  }
}

/** what the window leaves open: from and to, across and up */
const OPEN = [-1.05, 0.35, 0.2, 2.4];

export class Motes extends Points<BufferGeometry, ShaderMaterial> {
  constructor(
    air: IUniform<Vector2>,
    private readonly sun: DirectionalLight,
    many: number
  ) {
    const at = new Float32Array(many * 3);
    const kind = new Float32Array(many * 3);
    // (always the same dust)
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < many; i++) {
      at.set([r(), r(), r()], i * 3);
      kind.set([r(), r(), r()], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(at, 3));
    g.setAttribute("aKind", new BufferAttribute(kind, 3));
    super(
      g,
      new ShaderMaterial({
        uniforms: { uAir: air, uSun: { value: new Vector3() }, uFrom: { value: new Vector3() }, uTall: { value: 800 } },
        vertexShader: /* glsl */ `
          uniform vec2 uAir; uniform vec3 uSun; uniform vec3 uFrom; uniform float uTall;
          const vec4 OPEN = vec4(${OPEN.map((v) => v.toFixed(2)).join()});
          attribute vec3 aKind; varying vec3 vLit; varying float vSoft;
          void main(){
            // from somewhere in the window, down the beam until it meets the floor
            float t = uAir.x, h = fract(position.z + t*(.002 + .003*aKind.x));
            vec3 p = vec3(OPEN.x + (OPEN.y - OPEN.x)*position.x, OPEN.z + (OPEN.w - OPEN.z)*position.y, 0.);
            p -= uFrom*h*min(5.5, p.y/max(uFrom.y, .05));
            p += .1*vec3(sin(t*(.11 + .1*aKind.y) + aKind.z*40.), .5*sin(t*(.17 + .1*aKind.z) + aKind.x*40.), cos(t*(.09 + .1*aKind.x) + aKind.y*40.));
            float lit = smoothstep(0., .12, h)*smoothstep(1., .85, h);
            vec4 v = viewMatrix*vec4(p, 1.);
            float px = uTall*projectionMatrix[1][1]*.5*(.006 + .012*aKind.y*aKind.y)/-v.z;
            // one smaller than a pixel is a fainter pixel
            vSoft = max(px, 1.6); vLit = uSun*lit*min(1., px*px/2.56)*(.55 + .45*sin(t*(.5 + aKind.x) + aKind.y*30.));
            gl_PointSize = vSoft; gl_Position = projectionMatrix*v;
          }`,
        fragmentShader: "varying vec3 vLit; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(vLit*smoothstep(1., .2, d), 1.); }",
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
      })
    );
    this.frustumCulled = false;
    this.renderOrder = 6;
  }
  /** as bright as the sun is, in a picture this many pixels tall */
  light(much: number, tall: number) {
    const u = this.material.uniforms;
    const c = this.sun.color;
    u.uSun.value.set(c.r, c.g, c.b).multiplyScalar(much);
    const from = u.uFrom.value.copy(this.sun.position).sub(this.sun.target.position).normalize() as Vector3;
    u.uTall.value = tall;
    this.visible = much > 0.01 && c.r > 0.02 && from.y > 0.04 && from.z < -0.12;
  }
}
