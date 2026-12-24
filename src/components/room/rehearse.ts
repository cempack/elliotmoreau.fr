import { HalfFloatType, LinearSRGBColorSpace, WebGLRenderTarget, type Camera, type Light, type Object3D, type Scene, type WebGLRenderer } from "three";

/**
 * A shader is only really built when something is first drawn with it, and a
 * mesh is only sent over then: the first picture of the room does all of it in
 * one go, and Safari holds the whole page until it is done. So everything is
 * drawn once beforehand, a few things at a time, into a picture nobody sees,
 * with a pause after each for the page and for what plays on it.
 */

/** the layer the things being rehearsed are on, for the time of one drawing */
const STAGE = 30;
/** a turn shorter than this can take more, one longer must take less, in ms */
const [SHORT, LONG] = [10, 26];

/** Safari, and every browser on an iPhone: shaders are built one after the other, and asking about one waits for all */
export const oneByOne = () => /^Apple/.test(navigator.vendor);

const beat = () => new Promise<void>((f) => window.setTimeout(f, 4));

/** comes true once the graphics card has done all it was asked, without holding the page meanwhile; how long that took */
export async function drained(r: WebGLRenderer) {
  const gl = r.getContext() as WebGL2RenderingContext;
  const from = performance.now();
  const end = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  if (!end) return 0;
  for (let i = 0; i < 600; i++) {
    await beat();
    if (gl.isContextLost() || gl.clientWaitSync(end, 0, 0) !== gl.TIMEOUT_EXPIRED) break;
  }
  gl.deleteSync(end);
  return performance.now() - from;
}

type Drawn = Object3D & { isMesh?: boolean; isPoints?: boolean; isLine?: boolean; material?: { uuid: string } | { uuid: string }[] };
const nameOf = (x: Drawn) => (Array.isArray(x.material) ? x.material[0] : x.material)?.uuid ?? "";

export class Rehearsal {
  private readonly known = new WeakSet<Object3D>();
  private readonly built = new Set<string>();
  private readonly onto: WebGLRenderTarget[];

  /** `samples`: as in the picture the room is drawn into; the reflections are drawn without, `mirrored` says which things are in them */
  constructor(
    private readonly gl: WebGLRenderer,
    private readonly scene: Scene,
    private readonly lights: Light[],
    samples: number,
    private readonly mirrored: (x: Object3D) => boolean
  ) {
    const same = { type: HalfFloatType, colorSpace: LinearSRGBColorSpace } as const;
    this.onto = [samples, 0].map((n) => new WebGLRenderTarget(4, 4, { ...same, samples: n }));
  }

  /** everything in the scene that hasn't been through here yet; `pause` comes before each turn */
  async run(eye: Camera, gone: () => boolean, progress: (part: number) => void = () => {}, pause?: () => Promise<unknown>) {
    const all: Drawn[] = [];
    this.scene.traverse((x: Drawn) => {
      if ((x.isMesh || x.isPoints || x.isLine) && !this.known.has(x)) all.push(x);
    });
    const mine = eye.clone();
    // the first thing made of each material builds its shader, once for each kind of picture; the others are only sent over
    const first: [Drawn, WebGLRenderTarget][] = [];
    const rest: [Drawn, WebGLRenderTarget][] = [];
    const [seen, bare] = this.onto;
    for (const x of all) {
      this.known.add(x);
      const of = nameOf(x);
      const again = this.built.has(of);
      if (!again) first.push([x, seen]);
      else rest.push([x, seen]);
      this.built.add(of);
      if (this.mirrored(x) && !this.built.has(`${of} bare`)) {
        this.built.add(`${of} bare`);
        first.push([x, bare]);
      }
    }
    let n = 0;
    for (const [jobs, most] of [[first, 3], [rest, 24]] as const) {
      let turn = 1;
      for (let i = 0; i < jobs.length; ) {
        await pause?.();
        if (gone()) return;
        const some = jobs.slice(i, i + turn);
        for (const to of this.onto) {
          const these = some.filter((j) => j[1] === to).map((j) => j[0]);
          if (these.length) this.draw(these, to, mine);
        }
        i += some.length;
        n += some.length;
        const took = await drained(this.gl);
        turn = took < SHORT ? Math.min(most, turn * 2) : took > LONG ? Math.max(1, turn >> 1) : turn;
        progress(n / (first.length + rest.length));
      }
    }
  }

  private draw(some: Drawn[], to: WebGLRenderTarget, eye: Camera) {
    const { gl, scene, lights } = this;
    const hidden = new Set<Object3D>();
    const culled = some.filter((x) => x.frustumCulled);
    for (const x of some) {
      x.layers.enable(STAGE);
      x.frustumCulled = false;
      for (let up: Object3D | null = x; up; up = up.parent)
        if (!up.visible) {
          hidden.add(up);
          up.visible = true;
        }
    }
    lights.forEach((l) => l.layers.enable(STAGE));
    eye.layers.set(STAGE);
    // (the shadows are for the real picture)
    const due = gl.shadowMap.needsUpdate;
    gl.shadowMap.needsUpdate = false;
    const was = gl.getRenderTarget();
    gl.setRenderTarget(to);
    gl.render(scene, eye);
    gl.setRenderTarget(was);
    gl.shadowMap.needsUpdate = due;
    for (const x of some) x.layers.disable(STAGE);
    for (const x of culled) x.frustumCulled = true;
    hidden.forEach((x) => (x.visible = false));
  }

  dispose() {
    this.onto.forEach((t) => t.dispose());
  }
}
