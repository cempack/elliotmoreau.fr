import { BufferAttribute, Color, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector3 } from "three";
import { cubeMaterial } from "./cubes";
import type { Fixture, Host } from "./fixture";
import { round, type Perch, type Stand } from "./gait";
import { wool } from "./rug";

/** a little bigger than a real one, so a finger finds it */
const R = 0.058;
const FLOOR = 0.012 + R;
/** it falls as if the room were under water, a little: there's time to see it */
const PULL = 6.4;
/** where it may roll: left, back, right, front */
const FIELD = [-1.75, 1.0, 1.95, 4.05] as const;
/** what stands in the way: the middle of each foot, and how far it reaches */
const LEGS = [
  [-1.42, 1.5, 0.5],
  [-0.94, 2.0, 0.2],
  [2.47, 2.0, 0.46],
  [1.6, 0.75, 0.42],
] as const;
/** how fast she runs (m/s), and how quickly she turns */
const RUN = 2.1;
const TURN = 8;
/** seconds between two hops that ask to be played with */
const ASK = 9;

/** Poupie, as far as the ball is concerned */
export type Dog = { perch: Perch | null; readonly stands: Stand; readonly place: Stand; readonly at: string; readonly elsewhere: boolean; /** what she looks at */ eyeing: Vector3 | null; pet(): void };

/** felt, and the one white line that runs all the way round */
function skin() {
  const g = new SphereGeometry(R, 72, 52);
  const p = g.getAttribute("position");
  const line = Array.from({ length: 360 }, (_, i) => {
    const t = (i / 180) * Math.PI;
    return new Vector3(0.74 * Math.cos(t) + 0.26 * Math.cos(3 * t), 0.74 * Math.sin(t) - 0.26 * Math.sin(3 * t), 0.877 * Math.sin(2 * t)).normalize();
  });
  const [felt, white, c, v] = [new Color("#cdea1c"), new Color("#fbfdf0"), new Color(), new Vector3()];
  const ink = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let near = 9;
    for (const q of line) near = Math.min(near, v.distanceToSquared(q));
    const on = Math.min(1, Math.max(0, (0.115 - Math.sqrt(near)) / 0.03));
    c.copy(felt).multiplyScalar(0.93 + 0.14 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1)).lerp(white, on).toArray(ink, i * 3);
  }
  g.setAttribute("color", new BufferAttribute(ink, 3));
  // (less than nothing: round, and lit from above; cubes.ts)
  g.setAttribute("aGlow", new BufferAttribute(new Float32Array(p.count).fill(-1), 1));
  return g;
}

/**
 * Poupie's ball: pick it up and throw it, or just tap it. She runs after it,
 * brings it back and puts it down where she was. Left alone it hops now and
 * then, and she looks at it: that's how one knows.
 */
export class Ball implements Fixture {
  readonly mesh: Mesh;
  private readonly shade: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly at = new Vector3();
  private readonly speed = new Vector3();
  private readonly hand = new Vector3();
  private held = false;
  private carried = false;
  /** what she's doing about it */
  private chase: "no" | "wait" | "go" | "back" = "no";
  private wait = 0;
  private asleep = true;
  private idle = 5;
  private put = false;
  private paces = 0;
  private ran = 0;
  private stride = 0;
  private odd = 0;

  constructor(
    private readonly h: Host,
    private readonly dog: Dog
  ) {
    this.mesh = Object.assign(new Mesh(skin(), cubeMaterial(h, wool(h))), { castShadow: true, receiveShadow: true, name: "ball/felt" });
    this.shade = new Mesh(
      new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uOn: { value: 1 } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: "varying vec2 vUv; uniform float uOn; void main(){ float d = length(vUv - .5)*2.; gl_FragColor = vec4(.004, .002, .003, uOn*pow(max(1. - d, 0.), 1.5)); }",
      })
    );
    this.shade.renderOrder = 1;
    h.scene.add(this.mesh, this.shade);
    this.mesh.quaternion.set(0.35, 0.5, 0.2, 0.76).normalize();
  }

  /** the room round it that a finger may miss by */
  get box(): readonly number[] | null {
    if (!this.mesh.visible) return null;
    const { x, y, z } = this.at;
    return [x - R, y - R, z - R, x + R, y + R, z + R];
  }
  get still() {
    return this.asleep && this.chase === "no" && !this.held;
  }

  /** a finger or a mouse has it; x and y from −1 to 1 across the window */
  take(x: number, y: number) {
    this.held = true;
    this.asleep = this.carried = false;
    this.chase = "no";
    this.speed.set(0, 0, 0);
    this.drag(x, y);
    this.dog.pet();
    this.h.redraw();
  }
  drag(x: number, y: number) {
    if (!this.held) return;
    const { camera } = this.h;
    // as far away as it lay, but for the floor
    const ray = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    const ahead = camera.getWorldDirection(new Vector3());
    let far = Math.max(1.5, this.at.clone().sub(camera.position).dot(ahead)) / ray.dot(ahead);
    if (ray.y < 0) far = Math.min(far, (FLOOR - camera.position.y) / ray.y);
    this.hand.copy(ray).multiplyScalar(far).add(camera.position);
    this.h.redraw();
  }
  /** let go of; hardly moved, it's thrown for whoever only tapped it */
  drop(tapped: boolean) {
    if (!this.held) return;
    this.held = false;
    if (tapped) return this.toss();
    const s = this.speed;
    // (what goes up on a screen goes away in a room)
    s.z -= Math.max(0, s.y) * 0.5;
    s.clampLength(0, 5.2);
    this.off(0.2);
  }
  toss() {
    const from = this.dog.place;
    this.asleep = this.carried = false;
    // somewhere she has to run to, in what can be seen of the room
    const side = this.at.x > from.x ? -1 : 1;
    const wide = this.h.small ? 0.42 : 1.7;
    const to = new Vector3(from.x + side * wide * (0.75 + Math.random() * 0.25), 0, from.z + 0.2 + Math.random() * 0.8);
    this.speed.set((to.x - this.at.x) * 0.72, 2.9, (to.z - this.at.z) * 0.72);
    this.dog.pet();
    this.off(0.62);
  }
  private off(after: number) {
    this.asleep = false;
    this.chase = "wait";
    this.wait = after;
    this.h.redraw();
  }

  /** it lies in front of her, a little to one side */
  private lay() {
    const { x, z } = this.dog.place;
    // (on a phone in front of her is behind the Dock, and curled up at night she reaches further)
    this.at.set(x - (this.h.small ? 0.68 : 0.5), FLOOR, z + (this.h.small ? -0.12 : 0.3));
    this.speed.set(0, 0, 0);
    this.asleep = true;
    this.idle = 4;
  }

  frame(_: number, dt: number) {
    const { dog, h, at } = this;
    const here = dog.at === "home" && !dog.elsewhere;
    if (this.mesh.visible !== here || !this.put) {
      this.mesh.visible = this.shade.visible = here;
      if (this.chase !== "no" || this.held || !this.put) {
        if (this.chase !== "no" || this.held) this.let();
        this.lay();
      }
      this.put = true;
      this.place(0);
      h.gl.shadowMap.needsUpdate = true;
      return true;
    }
    if (!here) return false;
    if (h.calm) return false;

    if (this.still) {
      // (her place is another one on a phone turned on its side)
      if (Math.abs(at.x - dog.place.x) > 2.4) this.lay();
      if ((this.idle -= dt) > 0) return false;
      this.idle = ASK + Math.random() * 4;
      this.asleep = false;
      this.speed.set((Math.random() - 0.5) * 0.12, 1.05, (Math.random() - 0.5) * 0.12);
    }
    const was = at.clone();
    if (this.held) {
      at.lerp(this.hand, 1 - Math.exp(-26 * dt));
      at.y = Math.max(FLOOR, at.y);
      if (dt > 0) this.speed.lerp(at.clone().sub(was).divideScalar(dt), 1 - Math.exp(-16 * dt));
    } else if (!this.carried && !this.asleep) this.fall(dt);
    this.run(dt);
    dog.eyeing = this.carried ? null : at;
    this.place(this.carried ? 0 : dt, was);
    if (this.still) {
      this.idle = ASK;
      dog.eyeing = null;
    }
    // (the shadows draw the whole room once more: a phone's may lag a picture or two behind)
    if (!h.small || ++this.odd % 3 === 0 || this.still) h.gl.shadowMap.needsUpdate = true;
    return true;
  }

  private fall(dt: number) {
    const { at, speed: s } = this;
    s.y -= PULL * dt;
    at.addScaledVector(s, dt);
    const [x0, z0, x1, z1] = FIELD;
    if (at.x < x0) [at.x, s.x] = [x0, Math.abs(s.x) * 0.55];
    if (at.x > x1) [at.x, s.x] = [x1, -Math.abs(s.x) * 0.55];
    if (at.z < z0) [at.z, s.z] = [z0, Math.abs(s.z) * 0.55];
    if (at.z > z1) [at.z, s.z] = [z1, -Math.abs(s.z) * 0.55];
    if (at.y > 2.7) [at.y, s.y] = [2.7, -Math.abs(s.y) * 0.4];
    if (at.y < 0.8)
      for (const [x, z, r] of LEGS) {
        const [dx, dz] = [at.x - x, at.z - z];
        const d = Math.hypot(dx, dz) || 1;
        if (d > r + R) continue;
        const [nx, nz] = [dx / d, dz / d];
        at.x = x + nx * (r + R);
        at.z = z + nz * (r + R);
        const into = s.x * nx + s.z * nz;
        if (into < 0) {
          s.x -= 1.5 * into * nx;
          s.z -= 1.5 * into * nz;
        }
      }
    if (at.y > FLOOR) return;
    at.y = FLOOR;
    // a bounce, until it's hardly worth one; then it rolls out
    s.y = s.y < -0.55 ? -s.y * 0.6 : 0;
    const drag = Math.exp(-(s.y ? 0.6 : 1.5) * dt);
    s.x *= drag;
    s.z *= drag;
    if (!s.y && Math.hypot(s.x, s.z) < 0.05) {
      s.set(0, 0, 0);
      this.asleep = true;
    }
  }

  /** after it, and back */
  private run(dt: number) {
    const { dog, at } = this;
    if (this.chase === "no") {
      // taken out of her mouth, or on her way: she waits where she is
      if (this.held && dog.perch) dog.perch = { ...dog.perch, y: 0.012, turn: dog.perch.turn };
      return;
    }
    if (this.chase === "wait") {
      if ((this.wait -= dt) > 0) return;
      this.chase = "go";
      this.ran = 0;
      this.paces = 0;
    }
    const me = dog.perch ?? dog.stands;
    const home = dog.place;
    const to = this.chase === "go" ? at : home;
    const [dx, dz] = [to.x - me.x, to.z - me.z];
    const far = Math.hypot(dx, dz);
    const near = this.chase === "go" ? 0.29 : 0.03;
    const there = far < near;
    let turn = me.turn;
    const face = there && this.chase === "back" ? home.turn : Math.atan2(dx, dz);
    const off = round(face - turn);
    turn += Math.sign(off) * Math.min(Math.abs(off), TURN * dt);
    // she turns on the spot first, then goes; and slows down before she's there
    const want = there ? 0 : Math.min(RUN, 0.35 + (far - near) * 5) * Math.max(0, Math.cos(off)) ** 2;
    this.ran += (want - this.ran) * (1 - Math.exp(-9 * dt));
    let x = me.x + Math.sin(turn) * this.ran * dt;
    let z = me.z + Math.cos(turn) * this.ran * dt;
    // (the last bit straight there: she would circle round it otherwise)
    if (this.chase === "back" && far < 0.2) {
      const k = 1 - Math.exp(-10 * dt);
      x = me.x + dx * k;
      z = me.z + dz * k;
    }
    for (const [ox, oz, r] of LEGS) {
      const d = Math.hypot(x - ox, z - oz) || 1;
      if (d >= r + 0.12) continue;
      x = ox + ((x - ox) / d) * (r + 0.12);
      z = oz + ((z - oz) / d) * (r + 0.12);
    }
    this.stride += dt * (5 + this.ran * 4.2);
    this.paces += dt;
    const leap = Math.min(1, this.ran / 1.2);
    dog.perch = { x, y: 0.012 + Math.abs(Math.sin(this.stride)) * 0.075 * leap, z, turn, squash: 1 - 0.07 * leap * Math.cos(this.stride * 2), size: 1 };
    if (this.chase === "go") {
      // (whatever goes wrong, she doesn't run for ever)
      if ((there && at.y < 0.17 && Math.abs(off) < 0.7) || this.paces > 9) {
        this.chase = "back";
        this.carried = true;
        this.asleep = true;
        this.speed.set(0, 0, 0);
      }
    } else if (far < 0.05 && Math.abs(off) < 0.05 && Math.abs(round(turn - home.turn)) < 0.06) {
      this.let();
      // put down, and nudged towards whoever threw it
      this.asleep = false;
      this.speed.set(-0.42, 0.5, 0.42);
      dog.pet();
    }
  }
  private let() {
    this.chase = "no";
    this.carried = this.held = false;
    this.ran = 0;
    this.dog.perch = null;
    this.dog.eyeing = null;
  }

  private place(dt: number, was?: Vector3) {
    const { at, mesh, dog } = this;
    if (this.carried) {
      const m = dog.stands;
      const to = new Vector3(m.x + Math.sin(m.turn) * 0.24, m.y + 0.315, m.z + Math.cos(m.turn) * 0.24);
      at.lerp(to, 0.55);
    } else if (was && dt > 0) {
      // it rolls as far as it goes
      const [dx, dz] = [at.x - was.x, at.z - was.z];
      const d = Math.hypot(dx, dz);
      if (d > 1e-5) mesh.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(dz / d, 0, -dx / d), d / R));
    }
    mesh.position.copy(at);
    const up = Math.max(0, at.y - FLOOR);
    this.shade.position.set(at.x, 0.0146, at.z);
    this.shade.scale.setScalar(R * (3.1 + up * 7));
    this.shade.material.uniforms.uOn.value = 0.85 / (1 + up * 9);
  }

  dispose() {
    for (const m of [this.mesh, this.shade]) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    (this.mesh.material as { dispose(): void }).dispose();
    this.shade.material.dispose();
  }
}
