import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Matrix3, Mesh, MeshStandardMaterial, SRGBColorSpace, Texture, type WebGLProgramParametersWithUniforms } from "three";
import type { Fixture, Host } from "@/components/room/fixture";
import type { Perch, Stand } from "@/components/room/gait";
import { c01, smooth } from "@/components/room/ease";
import { lay, RUG, wool } from "@/components/room/rug";
import { dress } from "@/components/room/surface";

/**
 * The rug turns into the record that's playing: it spins up, its corners
 * round off, and from the middle outwards the wool becomes grooves and the
 * cover. Poupie rides it, and jumps when it's turned over for another song.
 */

const R = 0.98;
const RINGS = 40;
const ROUND = 120;
const LOW = 0.014;
const THICK = 0.022;
/** Poupie sits this far from the middle */
const SEAT = 0.68;
/** how long turning it over takes (s) */
const FLIP = 0.78;


export class Disc implements Fixture {
  private readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly rug: Mesh[];
  private readonly u;
  private cover: CanvasTexture | null = null;
  private coming: CanvasTexture | null = null;
  private up = false;
  /** 0: a rug, 1: a record */
  private k = 0;
  private spin = 0;
  private speed = 0;
  private goal = 0.5;
  /** where Poupie is on it, against its turning */
  private flip = 1;
  private way = 1;
  private landed = 9;
  private live = true;
  /** the place it gave Poupie last: another scene may have taken over since */
  private mine: Perch | null = null;

  constructor(
    private readonly host: Host,
    private readonly dog: { perch: Perch | null; readonly stands: Stand; readonly unseen: boolean }
  ) {
    this.rug = host.part("rug");
    const rug = wool(host);
    const l = lay(rug);
    const blank = new Texture();
    this.u = {
      uDisc: { value: 0 },
      uWool: { value: rug?.material.map ?? blank },
      uCover: { value: blank as Texture },
      uPlayed: { value: 0 },
      uTurn: { value: 0 },
      uLay: { value: new Matrix3().set(l[0], l[1], l[2], l[3], l[4], l[5], 0, 0, 1) },
      uSheen: { value: 1 },
      /** its cover: nothing yet, then printed from the middle out */
      uArt: { value: 0 },
    };
    const m = new MeshStandardMaterial({ roughness: 0.5, metalness: 0, lightMap: host.light, lightMapIntensity: 0, side: DoubleSide });
    dress(m, host.shared, host.file.groups.length, { mapped: true });
    const inner = m.onBeforeCompile;
    m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms, gl) => {
      inner.call(m, s, gl);
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\nattribute vec2 aAt; uniform float uDisc; uniform mat3 uLay; varying vec2 vAt; varying vec2 vWool;`)
        .replace(
          "#include <begin_vertex>",
          `vec2 dir = vec2(cos(aAt.y), sin(aAt.y));
          float box = 1./max(abs(dir.x)/${(RUG.w / 2).toFixed(3)}, abs(dir.y)/${(RUG.d / 2).toFixed(3)});
          float far = mix(box, ${R.toFixed(3)}, uDisc)*min(aAt.x, 1.);
          vec3 transformed = vec3(dir.x*far, aAt.x > 1. ? -${THICK.toFixed(3)}*uDisc : 0., dir.y*far);
          vAt = vec2(aAt.x, aAt.y); vWool = vec2(.5 + dir.x*box*min(aAt.x, 1.)/${RUG.w}, .5 - dir.y*box*min(aAt.x, 1.)/${RUG.d});`
        )
        .replace(
          "#include <worldpos_vertex>",
          `#include <worldpos_vertex>
          { vec3 w = (modelMatrix*vec4(transformed, 1.)).xyz; vec2 half_ = vec2(${(RUG.w / 2 - 0.05).toFixed(3)}, ${(RUG.d / 2 - 0.05).toFixed(3)});
            vec2 mid = vec2(${RUG.x}, ${RUG.z}); vLightMapUv = (uLay*vec3(mid + clamp(w.xz - mid, -half_, half_), 1.)).xy; }`
        );
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uDisc, uPlayed, uTurn, uSheen, uArt; uniform sampler2D uWool, uCover; varying vec2 vAt; varying vec2 vWool; float isVinyl;")
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          float r = vAt.x;
          vec2 on = vec2(cos(vAt.y), sin(vAt.y))*r;
          // the change runs from the middle to the edge
          isVinyl = smoothstep(-.12, 0., uDisc*1.25 - r - .06*sin(vAt.y*9.));
          vec3 wool = texture2D(uWool, vWool).rgb;
          float label = 1. - smoothstep(.418, .424, r);
          vec3 art = texture2D(uCover, .5 + vec2(on.x, -on.y)/.42*.5).rgb;
          art = mix(vec3(.9, .82, .66), art, smoothstep(0., .12, uArt*.56 - r));
          // the gaps between the songs, and how far the needle has come
          float gap = 0.; for (int i = 0; i < 4; i++) gap = max(gap, 1. - smoothstep(.0, .006, abs(r - (.52 + .125*float(i)))));
          float fine = sin(r*620.)*(1. - smoothstep(.0, .012, fwidth(r)*3.));
          vec3 black = vec3(.018, .014, .03)*(1. + .5*fine) + vec3(.02)*gap;
          float heard = smoothstep(.0, .004, r - mix(.985, .45, uPlayed))*step(.43, r)*step(.0001, uPlayed);
          black += vec3(.05, .045, .075)*heard;
          vec3 disc = mix(black, art, label);
          disc = mix(disc, vec3(.6), 1. - smoothstep(.018, .021, r));
          if (r > .992) disc = vec3(.02);
          diffuseColor.rgb = mix(wool, disc, isVinyl);`
        )
        // the sun lies on the grooves as a sheen; it doesn't turn them white
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= mix(1., .07, isVinyl);")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.95, vAt.x < .42 ? .5 : .34, isVinyl);")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          // two fans of light that stay where they are while it turns under them
          { float a = vAt.y - uTurn; float fan = pow(abs(cos(a - .9)), 26.) + .55*pow(abs(cos(a + .55)), 40.);
            totalEmissiveRadiance += isVinyl*step(.424, vAt.x)*step(vAt.x, .99)*fan*(.55 + .45*sin(vAt.x*310.))*(.02 + gBaked*.13)*uSheen; }`
        );
      // the light has to be known before it can glitter
      const lit = s.fragmentShader.match(/gBaked = [^;]+;/)?.[0] ?? "";
      s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `${lit}\n#include <color_fragment>`);
    };
    m.customProgramCacheKey = () => "disc";
    this.mesh = new Mesh(round(), m);
    this.mesh.position.set(RUG.x, LOW, RUG.z);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    host.scene.add(this.mesh);
  }

  /** where Poupie sets off from */
  private from: Stand | null = null;

  show(on: boolean) {
    if (on && !this.up) this.from = { ...this.dog.stands };
    this.up = on;
    // (a record already, if that's how the photo in front of the room has it)
    if (this.host.calm || this.dog.unseen) this.k = on ? 1 : 0;
    this.wake();
  }
  /** a picture for the middle; `way`: which side it's turned over to, 0 to just put it there */
  put(art: HTMLCanvasElement, way: number) {
    const t = new CanvasTexture(art);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    this.coming?.dispose();
    this.coming = t;
    if (!way || this.host.calm || this.k < 0.6) return this.swap();
    this.way = way;
    this.flip = 0;
    this.wake();
  }
  private swap() {
    if (!this.coming) return;
    this.cover?.dispose();
    this.cover = this.u.uCover.value = this.coming;
    this.coming = null;
    this.wake();
  }
  /** turning because something plays, or only idling */
  play(on: boolean) {
    this.goal = on ? 1 : 0;
    this.wake();
  }
  /** 0 to 1: how far into the song */
  played(v: number) {
    if (Math.abs(v - this.u.uPlayed.value) < 0.001) return;
    this.u.uPlayed.value = v;
    this.live = true;
    if (this.host.calm) this.host.redraw();
  }
  private beat = 0;
  private wake() {
    this.live = true;
    this.host.redraw();
  }

  frame(_now: number, dt: number) {
    if (!this.up && this.k === 0 && !this.mesh.visible) return false;
    const calm = this.host.calm;
    const before = this.k;
    this.k = c01(this.k + (this.up ? dt / 1.15 : -dt / 0.7));
    const changing = this.k !== before || (this.k > 0 && this.k < 1);
    const k = smooth(this.k);
    // a good push at the start, then the pace of the music
    const push = changing ? Math.sin(this.k * Math.PI) * 5.5 : 0;
    this.speed += (this.goal * 0.75 + push - this.speed) * (1 - Math.exp(-(push ? 9 : 2.6) * dt));
    if (calm) this.speed = 0;
    if (!this.up && this.k < 0.35) this.spin *= Math.exp(-14 * dt);
    this.spin = (this.spin - this.speed * dt) % (Math.PI * 2);
    this.landed += dt;
    const art = this.u.uArt.value;
    const printing = !!this.cover && art < 1 && this.k > 0.4;
    if (printing) this.u.uArt.value = calm || this.dog.unseen ? 1 : c01(art + dt / 0.8);
    let tilt = 0;
    let lift = 0;
    if (this.flip < 1) {
      const was = this.flip;
      this.flip = Math.min(1, this.flip + dt / FLIP);
      if (was < 0.5 && this.flip >= 0.5) this.swap();
      const e = smooth(this.flip);
      // once round, so the new cover comes up from below
      tilt = (e < 0.5 ? e : e - 1) * Math.PI * this.way;
      lift = Math.sin(this.flip * Math.PI) * 0.9;
      if (this.flip === 1) this.landed = 0;
    }
    const ripple = this.landed < 0.6 ? Math.exp(-this.landed * 8) * Math.sin(this.landed * 26) * 0.012 : 0;
    this.mesh.visible = this.k > 0;
    for (const m of this.rug) m.visible = this.k === 0;
    this.mesh.rotation.set(0, this.spin, tilt, "ZYX");
    this.mesh.position.y = LOW + THICK * k + lift + ripple;
    this.u.uDisc.value = k;
    this.u.uTurn.value = this.spin;

    // the rider: up in the air while it's turned over
    if (this.k > 0 && this.up) {
      const a = 0.62 - this.spin;
      const hop = this.flip < 1 ? Math.sin(c01(this.flip * 1.08) * Math.PI) * 1.05 : changing ? Math.sin(k * Math.PI) * 0.3 : 0;
      const { x, y, z, turn } = this.from!;
      this.dog.perch = this.mine = {
        x: x + (RUG.x + Math.cos(a) * SEAT - x) * k,
        y: y + (LOW + THICK + 0.002 - y) * k + hop + ripple,
        z: z + (RUG.z + Math.sin(a) * SEAT * 0.92 - z) * k,
        // looking out over the edge, then ahead when it goes behind
        turn: Math.max(-0.9, Math.min(0.9, Math.cos(a) * 0.75)) * k + turn * (1 - k),
        squash: this.flip < 1 ? 1.07 : 1 - 0.14 * Math.exp(-this.landed * 12) * Math.cos(this.landed * 20),
      };
    } else if (!this.up && this.dog.perch === this.mine) this.dog.perch = null;
    const moves = changing || printing || this.flip < 1 || this.landed < 0.6 || (!calm && (this.goal > 0 || Math.abs(this.speed) > 0.01));
    // (while it only turns, slowly, the shadows can be a picture or two behind: they draw the whole room again)
    if (changing || this.flip < 1 || this.landed < 0.6 || (moves && ++this.beat % 3 === 0)) this.host.gl.shadowMap.needsUpdate = true;
    const drew = moves || this.live;
    this.live = false;
    return drew;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.cover?.dispose();
    this.coming?.dispose();
    for (const m of this.rug) m.visible = true;
  }
}

/** rings of points: how far out (0 to 1, a little more for the edge that goes down) and at which angle */
function round() {
  const at: number[] = [];
  const id: number[] = [];
  for (let i = 0; i <= RINGS + 1; i++) for (let j = 0; j <= ROUND; j++) at.push(i > RINGS ? 1.001 : i / RINGS, (j / ROUND) * Math.PI * 2);
  const w = ROUND + 1;
  for (let i = 0; i <= RINGS; i++)
    for (let j = 0; j < ROUND; j++) {
      const a = i * w + j;
      id.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  const g = new BufferGeometry();
  const n = at.length / 2;
  g.setAttribute("aAt", new BufferAttribute(new Float32Array(at), 2));
  g.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0))), 3));
  g.setAttribute("uv1", new BufferAttribute(new Float32Array(n * 2), 2));
  g.setIndex(id);
  return g;
}
