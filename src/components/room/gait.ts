import { c01, smooth } from "./ease";

/** where Poupie is when something else than the nap decides: her paws, which way she faces, how squashed she is */
export type Perch = { x: number; y: number; z: number; turn: number; squash: number; /** next to her usual size */ size?: number };
export type Stand = Required<Perch>;

/** what she carries over from where she was; how squashed she is follows by itself */
const PARTS = ["x", "y", "z", "turn", "size"] as const;
type Part = (typeof PARTS)[number];
type Set = Record<Part, number>;
const none = (): Set => ({ x: 0, y: 0, z: 0, turn: 0, size: 0 });

/** a turn between −π and π */
export const round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * How Poupie gets from place to place. Each place only says where it wants
 * her (`to`), and may say something altogether different from one picture to
 * the next. She never jumps there: she hops over, from the very pose and
 * speed she is in, even when that is halfway through another hop.
 */
export class Gait {
  /** where she is, as drawn; null: nowhere yet */
  at: Stand | null = null;
  private asked: Stand | null = null;
  private readonly speed = none();
  /** how far she still is from where she's wanted, and how fast that was changing as she set off */
  private readonly off = none();
  private readonly pace = none();
  private t = 1;
  private lasts = 1;
  private high = 0;
  private aim = 0;
  /** seconds since her paws touched the ground */
  private landed = 9;

  get busy() {
    return this.t < 1 || this.landed < 0.5;
  }
  /** she is simply there */
  stand(at: Stand | null) {
    this.at = at && { ...at };
    this.asked = null;
    Object.assign(this.speed, none());
    this.t = 1;
    this.landed = 9;
  }

  step(to: Stand, dt: number): Stand {
    const was = this.at;
    if (!was || dt > 1) {
      this.stand(to);
      this.asked = { ...to };
      return this.at!;
    }
    const a = this.asked;
    // (more than any hop, ride or turn does by itself in that time)
    if (!a || Math.hypot(to.x - a.x, to.y - a.y, to.z - a.z) > 0.03 + 4.5 * dt || Math.abs(round(to.turn - a.turn)) > 0.06 + 9 * dt || Math.abs(to.size - a.size) > 0.02 + 2 * dt) this.leave(was, to);
    this.asked = { ...to };

    const next: Stand = { ...to };
    let squash = to.squash;
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.lasts);
      const u = this.t;
      const [stay, go] = [1 - u * u * u * (10 - 15 * u + 6 * u * u), u * (1 - u * u * (6 - 8 * u + 3 * u * u)) * this.lasts];
      for (const p of PARTS) next[p] += this.off[p] * stay + this.pace[p] * go;
      const arc = 4 * u * (1 - u);
      next.y = Math.max(Math.min(was.y, to.y), next.y) + this.high * arc;
      next.turn += this.aim * smooth(arc);
      if (this.high) squash *= 1 + 0.07 * arc;
      if (this.t === 1 && this.high) this.landed = 0;
    }
    if (this.landed < 0.5) {
      squash *= 1 - 0.15 * Math.exp(-this.landed * 11) * Math.cos(this.landed * 22);
      this.landed += dt;
    }
    next.squash = was.squash + (squash - was.squash) * (1 - Math.exp(-30 * dt));
    if (dt > 0) for (const p of PARTS) this.speed[p] = (p === "turn" ? round(next[p] - was[p]) : next[p] - was[p]) / dt;
    return (this.at = next);
  }

  /** she's wanted somewhere else */
  private leave(was: Stand, to: Stand) {
    for (const p of PARTS) {
      this.off[p] = p === "turn" ? round(was[p] - to[p]) : was[p] - to[p];
      this.pace[p] = this.speed[p];
    }
    // (a turn in the air is slower than what it interrupts)
    this.pace.turn = Math.max(-6, Math.min(6, this.pace.turn));
    const [dx, dz] = [-this.off.x, -this.off.z];
    const far = Math.hypot(dx, dz);
    const step = c01((far - 0.05) / 0.15);
    this.t = 0;
    this.lasts = 0.32 + 0.3 * Math.min(1.7, far);
    this.high = step * (0.07 + 0.17 * Math.min(1.8, far));
    // she looks where she's going, as far as her face still shows
    this.aim = step * 0.7 * (Math.max(-1.1, Math.min(1.1, Math.atan2(dx, Math.max(dz, 0.25)))) - to.turn);
  }
}
