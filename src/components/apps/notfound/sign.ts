import { CatmullRomCurve3, Group, type Material, Mesh, type ShaderMaterial, TubeGeometry, Vector3 } from "three";
import type { Fixture, Host } from "@/components/room/fixture";

/**
 * The neon over the desk on a wrong address: the glass that spells the
 * name goes, and the same glass spells 404 instead, badly. The tubes take
 * the name's own material, so they glow, bloom and die the way it does.
 */

/** each digit's tubes, in a box 0.6 wide and 1 high, drawn the way glass is bent: no sharp corner */
const FOUR = [
  [[0.36, 1], [0.24, 0.72], [0.1, 0.42], [0.06, 0.33], [0.1, 0.29], [0.3, 0.29], [0.6, 0.29]],
  [[0.44, 0.56], [0.44, 0.3], [0.44, 0]],
];
const ring = (n: number) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.PI * (0.5 + (i / n) * 1.97);
    // squarer than an ellipse, like the letters of the name
    const p = (v: number) => Math.sign(v) * Math.abs(v) ** 0.72;
    return [0.3 + 0.29 * p(Math.cos(a)), 0.5 + 0.5 * p(Math.sin(a))];
  });
const DIGITS = [FOUR, [ring(28)], FOUR];
/** metres */
const HIGH = 0.46;
const STEP = 0.43;
export const SIGN = new Vector3(1.95, 2.21, 0.075);

export type Sign = Fixture & {
  /** 404 instead of the name; `glow` hears how much light the sign gives off */
  fail(glow: (v: number) => void): void;
  mend(): void;
};

export function makeSign(host: Host): Sign {
  // its glass, and the hooks and wires that hold it
  const name = host.part("neon");
  const lit = name.find((m) => (m.material as ShaderMaterial).uniforms?.uOn)!.material as ShaderMaterial;
  const group = new Group();
  const lamps = DIGITS.map((strokes, i) => {
    const glass = lit.clone();
    for (const s of strokes) {
      const path = new CatmullRomCurve3(
        s.map(([x, y]) => new Vector3((x - 0.3) * HIGH + (i - 1) * STEP, (y - 0.5) * HIGH, 0)),
        false,
        "centripetal"
      );
      group.add(new Mesh(new TubeGeometry(path, s.length * 6, 0.0105, host.small ? 6 : 10), glass));
    }
    return { glass, on: 0, next: 0, tries: 0 };
  });
  group.position.copy(SIGN);
  group.visible = false;
  host.scene.add(group);

  let glow: ((v: number) => void) | null = null;
  let since = 0;
  const show = (l: (typeof lamps)[number], on: number) => {
    l.on = on;
    l.glass.uniforms.uOn.value = on;
  };
  const tell = () => glow?.(0.16 + 0.28 * (lamps[0].on + lamps[1].on + lamps[2].on));

  return {
    fail(to) {
      glow = to;
      since = 0;
      group.visible = true;
      // (`away`: the room lights its name again with every change of light, room.ts)
      for (const m of name) m.visible = !(m.userData.away = true);
      lamps.forEach((l, i) => {
        l.tries = host.calm ? 0 : 5 + i * 2;
        l.next = 120 + i * 260;
        show(l, host.calm ? 1 : 0);
      });
      tell();
    },
    mend() {
      glow = null;
      group.visible = false;
      for (const m of name) m.visible = !(m.userData.away = false);
      host.redraw();
    },
    frame(now) {
      if (!glow || host.calm) return false;
      since ||= now;
      let changed = false;
      lamps.forEach((l, i) => {
        if (now - since < l.next) return;
        changed = true;
        if (l.tries > 0) {
          // it strikes a few times before it holds
          l.tries--;
          show(l, l.tries === 0 ? 1 : l.on > 0.3 ? 0.03 : 0.35 + Math.random() * 0.6);
          l.next = now - since + 40 + Math.random() * 150;
        } else {
          // and now and then the last one lets go again, for a moment
          show(l, 1);
          l.tries = i === 2 ? 2 : 0;
          l.next = i === 2 ? now - since + 5000 + Math.random() * 8000 : Infinity;
        }
      });
      if (changed) tell();
      return changed;
    },
    dispose() {
      group.removeFromParent();
      group.traverse((m) => m instanceof Mesh && m.geometry.dispose());
      for (const l of lamps) (l.glass as Material).dispose();
    },
  };
}
