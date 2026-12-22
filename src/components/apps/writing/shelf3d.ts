import { BufferAttribute, Matrix4, Mesh, PlaneGeometry, Raycaster, ShaderMaterial, Vector3 } from "three";
import type { Fixture, Host } from "@/components/room/fixture";
import type { Shelved } from "@/components/room/room";
import { BOOK } from "./shelf";

/**
 * The posts' shelf, swept clean. The room's light was baked with three books
 * standing on it, and their shadows stay behind when the books don't: this
 * lays the bare end of the same shelf and wall over the whole length, and
 * gives each book that is there a shadow of its own.
 */
export type Shelf3d = Fixture & { stand(row: readonly Shelved[]): void };

/** from the left side to the place, near the right one, where nothing ever stood */
const [LEFT, BARE] = [-2.895, -1.735];
const [TOP, CEILING, WALL, FRONT] = [1.489, 1.888, 0.0, 0.313];

export function makeShelf(host: Host): Shelf3d {
  const { scene } = host;
  const solid = host.part("library").filter((m) => m.geometry.hasAttribute("uv1"));
  const made: Mesh[] = [];
  const ray = new Raycaster();

  /** a strip along the shelf; every point of it looks like the point of the bare end at its height or depth */
  const strip = (place: Matrix4, long: number, steps: number, from: (p: Vector3) => Vector3, way: Vector3) => {
    const g = new PlaneGeometry(BARE - LEFT, long, 1, steps).applyMatrix4(place);
    const p = g.getAttribute("position");
    let model: Mesh | null = null;
    const take: Record<string, BufferAttribute> = {};
    for (let i = 0; i < p.count; i++) {
      const at = new Vector3().fromBufferAttribute(p, i);
      ray.set(from(at.clone().setX(BARE)), way);
      const hit = ray.intersectObjects(solid, false).find((h) => h.uv1 && h.face);
      if (!hit) return void g.dispose();
      // (the same side of the same board: one material for all of it)
      model ??= hit.object as Mesh;
      const src = model.geometry;
      for (const name of ["aColor", "aSurface"]) {
        const a = src.getAttribute(name) as BufferAttribute | undefined;
        if (!a) continue;
        const to = (take[name] ??= new BufferAttribute(new Uint8Array(p.count * 4), 4, true));
        to.setXYZW(i, a.getX(hit.face!.a), a.getY(hit.face!.a), a.getZ(hit.face!.a), a.getW(hit.face!.a));
      }
      const uv = (take.uv1 ??= new BufferAttribute(new Float32Array(p.count * 2), 2));
      uv.setXY(i, hit.uv1!.x, hit.uv1!.y);
    }
    for (const [name, a] of Object.entries(take)) g.setAttribute(name, a);
    const m = new Mesh(g, model!.material);
    m.receiveShadow = true;
    scene.add(m);
    made.push(m);
  };
  const middle = (LEFT + BARE) / 2;
  strip(new Matrix4().makeTranslation(middle, (TOP + CEILING) / 2, WALL + 0.004), CEILING - TOP, 8, (p) => p.setZ(0.1), new Vector3(0, 0, -1));
  strip(new Matrix4().makeRotationX(-Math.PI / 2).setPosition(middle, TOP + 0.0015, (WALL + FRONT) / 2), FRONT - WALL, 6, (p) => p.setY(1.6), new Vector3(0, -1, 0));

  const soft = (deep: number) =>
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uDeep: { value: deep } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec2 vUv; uniform float uDeep; void main(){ vec2 q = smoothstep(0., .3, vUv)*smoothstep(0., .3, 1. - vUv); gl_FragColor = vec4(.03, .02, .01, uDeep*q.x*q.y); }`,
    });
  const [ground, back] = [soft(0.86), soft(0.5)];
  const flat = new PlaneGeometry(1, 1);
  const shades = [0, 1, 2].map(() => {
    const [a, b] = [new Mesh(flat, ground), new Mesh(flat, back)];
    a.rotation.x = -Math.PI / 2;
    a.renderOrder = b.renderOrder = 1;
    scene.add(a, b);
    return [a, b] as const;
  });

  return {
    stand(row) {
      shades.forEach(([a, b], i) => {
        const at = row[i];
        a.visible = b.visible = !!at;
        if (!at) return;
        const [w, h] = [BOOK.wide * at.size, BOOK.tall * at.size];
        a.position.set(at.x, TOP + 0.003, 0.205);
        a.scale.set(w * 1.22, 0.19, 1);
        b.position.set(at.x + 0.01, TOP + h * 0.44, WALL + 0.007);
        b.scale.set(w * 1.5, h * 1.12, 1);
      });
      host.redraw();
    },
    frame: () => false,
    dispose() {
      ground.dispose();
      back.dispose();
      flat.dispose();
      made.forEach((m) => m.geometry.dispose());
    },
  };
}
