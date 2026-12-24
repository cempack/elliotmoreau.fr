import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector2, Vector3 } from "three";
import type { Fixture, Host } from "./fixture";
import { c01 } from "./ease";
import { RUG } from "./rug";

/** Where something can be on its way to: the rug, or the canvas in front of the window. */
export type Stage = "rug" | "canvas";
const AT: Record<Stage, { at: [number, number, number]; r: [number, number]; flat: number }> = {
  rug: { at: [RUG.x, 0.05, RUG.z], r: [1.12, 0.8], flat: 1 },
  canvas: { at: [0.2, 1.56, 1.02], r: [1.35, 0.76], flat: 0 },
};
/** seconds: nothing is said about a wait shorter than this; the dust coming up, and settling on what has arrived */
const PATIENCE = 0.16;
const UP = 0.5;
const SETTLE = 0.62;

const vertex = `
attribute vec3 aSeed; uniform float uTime, uUp, uIn, uFlat, uPx; uniform vec2 uR; varying float vK;
void main(){
  float a = aSeed.x*6.2832 + uTime*(.35 + .55*aSeed.z) + uIn*uIn*2.4;
  float far = mix(sqrt(aSeed.y)*(1.25 - .25*uUp), .12 + .5*aSeed.y, uIn*uIn);
  float off = (.03 + .5*aSeed.z*aSeed.z*uUp)*(1. - uIn*uIn);
  vec2 q = vec2(cos(a), sin(a))*far*uR;
  vec3 p = uFlat > .5 ? vec3(q.x, off, q.y) : vec3(q, off*.35);
  float glint = .45 + .55*pow(.5 + .5*sin(uTime*(1.2 + 2.*aSeed.y) + aSeed.x*50.), 2.);
  vK = uUp*glint*(1. - smoothstep(.55, 1., uIn))*(1. + 1.6*uIn);
  vec4 v = modelViewMatrix*vec4(p, 1.);
  gl_Position = projectionMatrix*v; gl_PointSize = uPx*(.5 + 1.1*aSeed.z)/ -v.z;
}`;
const fragment = `
varying float vK;
void main(){
  float d = length(gl_PointCoord - .5)*2.;
  float a = exp(-d*d*4.)*vK;
  if (a < .004) discard;
  gl_FragColor = vec4(vec3(2.4, 1.72, .78)*a, 1.);
}`;

/**
 * The dust of the opening, for whatever is late: it gathers where the thing
 * will be, and settles on it when it comes.
 */
export class Gather implements Fixture {
  private readonly dust: Points<BufferGeometry, ShaderMaterial>;
  private readonly u = {
    uTime: { value: 0 },
    uUp: { value: 0 },
    uIn: { value: 0 },
    uFlat: { value: 1 },
    uPx: { value: 30 },
    uR: { value: new Vector2(1, 1) },
  };
  /** who is still waiting, and for how long */
  private readonly waits = new Set<symbol>();
  private t = 0;
  private readonly size = new Vector2();

  constructor(private readonly host: Host) {
    const n = host.small ? 130 : 260;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aSeed", new BufferAttribute(Float32Array.from({ length: n * 3 }, () => Math.random()), 3));
    const m = new ShaderMaterial({ uniforms: this.u, vertexShader: vertex, fragmentShader: fragment, blending: AdditiveBlending, transparent: true, depthWrite: false });
    this.dust = new Points(g, m);
    this.dust.frustumCulled = false;
    this.dust.visible = false;
    this.dust.renderOrder = 5;
    host.scene.add(this.dust);
  }

  /** something is on its way there; call what this returns once it is there, or no longer wanted */
  wait(stage: Stage) {
    const me = Symbol(stage);
    if (this.host.calm) return () => {};
    if (!this.waits.size) {
      const { at, r, flat } = AT[stage];
      this.dust.position.copy(new Vector3(...at));
      this.u.uR.value.set(...r);
      this.u.uFlat.value = flat;
      this.u.uIn.value = 0;
      if (!this.dust.visible) this.t = this.u.uUp.value = 0;
    }
    this.waits.add(me);
    this.host.redraw();
    return () => {
      this.waits.delete(me);
      this.host.redraw();
    };
  }

  frame(_now: number, dt: number) {
    const { uUp, uIn, uTime, uPx } = this.u;
    const waiting = this.waits.size > 0;
    if (!waiting && !this.dust.visible) return false;
    this.t += dt;
    uTime.value += dt;
    if (waiting && this.t < PATIENCE) return true;
    if (waiting) uUp.value = c01(uUp.value + dt / UP);
    else uIn.value = c01(uIn.value + dt / SETTLE);
    this.dust.visible = uUp.value > 0 && uIn.value < 1;
    uPx.value = this.host.gl.getDrawingBufferSize(this.size).y * 0.034;
    return true;
  }

  dispose() {
    this.dust.removeFromParent();
    this.dust.geometry.dispose();
    this.dust.material.dispose();
  }
}
