import {
  AddEquation,
  AlwaysDepth,
  CustomBlending,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NoBlending,
  OneFactor,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  type Scene,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

/**
 * The room as a photograph. While nothing but Poupie moves, everything else
 * is drawn again and again, each time a fraction of a pixel aside, and added
 * up: every edge and thread comes out as fine as the screen can show it. From
 * then on a picture costs next to nothing: the photograph, and what is alive
 * in front of it.
 */
const ALIVE = 1;
/** the points of a sequence that never clumps, in −½…½ */
const spread = (i: number, base: number) => {
  let [f, r] = [1, 0];
  for (let n = i; n > 0; n = Math.floor(n / base)) r += (f /= base) * (n % base);
  return r - 0.5;
};

export class Still {
  /** the photograph with Poupie in it, as it was last drawn */
  full: WebGLRenderTarget | null = null;
  private sum: WebGLRenderTarget | null = null;
  private n = 0;
  private strip = 0;
  /** how far it has come over the room as it is drawn on the way: 0 to 1 */
  shown = 0;
  /** a picture is drawn in so many strips, for a machine that would stumble over a whole one */
  strips = 1;
  private readonly many: number;
  private readonly add = new ShaderMaterial({
    uniforms: { uTex: { value: null } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    // (weighed by how bright it is: one glint would outshine all its neighbours otherwise)
    fragmentShader: "uniform sampler2D uTex; varying vec2 vUv; void main(){ vec3 c = max(texture2D(uTex, vUv).rgb, 0.); float w = 1./(1. + max(c.r, max(c.g, c.b))); gl_FragColor = vec4(c*w, w); }",
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  private readonly lay = new ShaderMaterial({
    uniforms: { uTex: { value: null }, uDepth: { value: null }, uEnds: { value: new Vector2() } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    // (a centimetre further than it was: what lies flat on the floor isn't lost in it)
    fragmentShader: `uniform sampler2D uTex, uDepth; uniform vec2 uEnds; varying vec2 vUv;
      void main(){ vec4 c = texture2D(uTex, vUv); gl_FragColor = vec4(c.rgb/max(c.a, 1e-4), 1.);
        float n = uEnds.x, f = uEnds.y, z = n*f/(f - texture2D(uDepth, vUv).r*(f - n)) + .01;
        gl_FragDepth = clamp((f - n*f/z)/(f - n), 0., 1.); }`,
    depthFunc: AlwaysDepth,
    blending: NoBlending,
  });
  private readonly sheet = new Mesh(new PlaneGeometry(2, 2), this.lay);

  constructor(
    private readonly scene: Scene,
    private readonly small: boolean
  ) {
    this.many = small ? 10 : 8;
    this.sheet.frustumCulled = false;
    this.sheet.renderOrder = -1000;
    this.sheet.visible = false;
    this.sheet.layers.set(ALIVE);
    scene.add(this.sheet);
  }

  /** something moved: that photograph is over */
  reset() {
    this.n = this.strip = this.shown = 0;
  }
  get ready() {
    return this.n >= this.many;
  }

  size(w: number, h: number) {
    if (this.full?.width === w && this.full.height === h) return;
    this.drop();
    this.wanted = [w, h];
  }
  private wanted: [number, number] = [1, 1];
  private drop() {
    this.full?.depthTexture?.dispose();
    this.full?.dispose();
    this.sum?.dispose();
    this.full = this.sum = null;
    this.reset();
  }

  /** draws the next bit of it; `add` puts one flat picture into another */
  step(gl: WebGLRenderer, eye: PerspectiveCamera, alive: Iterable<Object3D>, pass: (m: ShaderMaterial, to: WebGLRenderTarget) => void) {
    const [W, H] = this.wanted;
    const opt = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: LinearSRGBColorSpace } as const;
    const full = (this.full ??= new WebGLRenderTarget(W, H, { ...opt, samples: this.small ? 2 : 4, depthTexture: new DepthTexture(W, H, UnsignedIntType) }));
    const sum = (this.sum ??= new WebGLRenderTarget(W, H, { ...opt, depthBuffer: false }));
    // a hair to the side, and all of the room but who lives in it
    const lens = eye.projectionMatrix.elements;
    const [a, b] = [lens[8], lens[9]];
    lens[8] += (spread(this.n + 1, 2) * 2) / W;
    lens[9] += (spread(this.n + 1, 3) * 2) / H;
    const out: Object3D[] = [];
    for (const x of alive)
      x.traverse((y) => {
        if (!y.layers.isEnabled(0)) return;
        y.layers.disable(0);
        out.push(y);
      });
    const from = Math.round((H * this.strip) / this.strips);
    const to = Math.round((H * (this.strip + 1)) / this.strips);
    full.resolveDepthBuffer = this.n === 0;
    full.scissor.set(0, from, W, to - from);
    full.scissorTest = this.strips > 1;
    gl.setRenderTarget(full);
    gl.render(this.scene, eye);
    full.scissorTest = false;
    for (const y of out) y.layers.enable(0);
    lens[8] = a;
    lens[9] = b;
    if (++this.strip < this.strips) return;
    this.strip = 0;
    this.add.uniforms.uTex.value = full.texture;
    const clear = gl.autoClear;
    gl.autoClear = false;
    // (the first one takes the place of whatever was there)
    this.add.blending = this.n ? CustomBlending : NoBlending;
    pass(this.add, sum);
    gl.autoClear = clear;
    this.n++;
  }

  /** the photograph, and in front of it those who are alive */
  compose(gl: WebGLRenderer, eye: PerspectiveCamera, alive: Iterable<Object3D>, lights: Iterable<Object3D>) {
    const full = this.full!;
    for (const x of alive) x.traverse((y) => y.layers.enable(ALIVE));
    for (const l of lights) l.layers.enable(ALIVE);
    const u = this.lay.uniforms;
    u.uTex.value = this.sum!.texture;
    u.uDepth.value = full.depthTexture;
    u.uEnds.value.set(eye.near, eye.far);
    this.sheet.visible = true;
    eye.layers.set(ALIVE);
    full.resolveDepthBuffer = false;
    gl.setRenderTarget(full);
    gl.render(this.scene, eye);
    eye.layers.set(0);
    this.sheet.visible = false;
  }

  dispose() {
    this.drop();
    this.add.dispose();
    this.lay.dispose();
    this.sheet.geometry.dispose();
  }
}
