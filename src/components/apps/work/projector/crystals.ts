import { BufferAttribute, BufferGeometry, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, RawShaderMaterial, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget, type WebGLRenderer } from "three";
import { FRAGMENT, glassOf, KINDS, seedOf, VERTEX } from "@/lib/crystal";

/**
 * The crystals for the canvas (lib/crystal.ts), drawn right where they are
 * used: made elsewhere, each would have to come back from one graphics
 * context and go to another, with everything standing still meanwhile.
 */
export class Crystals {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uSize: { value: new Vector2() }, uGlass: { value: new Vector3() }, uSeed: { value: 0 }, uKind: { value: 0 }, uRaw: { value: true } },
    depthTest: false,
    depthWrite: false,
  });
  private readonly built: Promise<unknown>;

  constructor(private readonly gl: WebGLRenderer) {
    // one triangle over everything; where its corners are the shader knows
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(9), 3));
    const m = new Mesh(g, this.material);
    m.frustumCulled = false;
    this.scene.add(m);
    this.built = gl.compileAsync(this.scene, this.camera).catch(() => {});
  }

  /** a slide's colours, and how its needles lie: one picture each, a frame apart */
  async grow(name: string, w: number, h: number) {
    await this.built;
    const ink = this.draw(name, w, h, "ink");
    await new Promise((f) => window.setTimeout(f, 30));
    return { ink, lie: this.draw(name, w, h, "lie") };
  }
  private draw(name: string, w: number, h: number, kind: "ink" | "lie") {
    const t = new WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8 });
    if (kind === "ink") t.texture.colorSpace = SRGBColorSpace;
    const u = this.material.uniforms;
    u.uSize.value.set(w, h);
    u.uGlass.value.fromArray(glassOf(name));
    u.uSeed.value = seedOf(name);
    u.uKind.value = KINDS.indexOf(kind);
    const was = this.gl.getRenderTarget();
    this.gl.setRenderTarget(t);
    this.gl.render(this.scene, this.camera);
    this.gl.setRenderTarget(was);
    return t;
  }
  dispose() {
    this.material.dispose();
  }
}
