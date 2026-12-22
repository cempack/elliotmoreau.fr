import * as THREE from "three";
import type { RepoInfo } from "@/lib/github";
import { colour } from "../apps/work/skyline";
import { BRICK, dice, Geo, LEAF, PLAIN, STONE } from "./geo";
import type { Actor, Shot, World } from "./world";

/** Projects: an island in the Garonne, a building for every repository. */
export const ISLAND = new THREE.Vector3(3, 0, 262);
export const ISLAND_SHOT: Shot = { eye: [-34, 74, 372], look: [2, 8, 246], fov: 38 };

const LOT = 14.5;
const WALLS = ["#dd8e70", "#e6b08e", "#cf7f66", "#ecd0a4", "#c06f64"];

export type Building = { repo: RepoInfo; mesh: THREE.Mesh; height: number };

function building(repo: RepoInfo, n: number) {
  const g = new Geo();
  const r = dice(632 + n * 7919);
  const c = colour(repo.language);
  const wall = WALLS[Math.floor(r() * WALLS.length)];
  const main = n === 0;
  const floors = main ? 11 : Math.min(8, 2 + Math.round(Math.log(1 + (repo.size ?? (repo.stars + 1) * 200) / 35) * 0.95));
  const w = main ? 7.4 : 8.6;
  const F = 2.5;
  g.box(0, 0, 0, 12.6, 0.6, 12.6, "#d9cab8", STONE);
  g.box(0, 0.6, 0, 10, 3.6, 10, wall, BRICK);
  g.box(0, 4.2, 0, 10.6, 0.5, 10.6, "#f3e4ca");
  const H = floors * F;
  g.box(0, 4.7, 0, w, H, w, wall, BRICK);
  const faces = [
    [0, 1, 0],
    [1, 0, Math.PI / 2],
    [0, -1, Math.PI],
    [-1, 0, -Math.PI / 2],
  ] as const;
  for (const [dx, dz, turn] of faces) {
    const on = (u: number, y: number, out: number, W: number, h: number, t: number, col: string, glow = 0) =>
      g.box(dx * out + (dz ? u * dz : 0), y, dz * out + (dx ? -u * dx : 0), W, h, t, col, PLAIN, glow, turn);
    // a shopfront under an awning in the language's colour
    for (const u of [-3, 0, 3]) on(u, 1, 5.02, 2.3, 2.3, 0.2, u ? "#54405e" : "#7a4038", 0.2);
    on(0, 3.4, 5.5, 9.2, 0.4, 1.3, c);
    for (let f = 0; f < floors; f++)
      for (let b = 0; b < 3; b++) {
        const u = (b - 1) * (w / 3.1);
        on(u, 5.2 + f * F, w / 2 + 0.03, 1.15, 1.6, 0.16, "#3c4a6b", r() < (main ? 0.85 : 0.6) ? 0.15 + r() * 0.6 : 0);
        on(u, 5 + f * F, w / 2 + 0.12, 1.5, 0.2, 0.36, "#f3e4ca");
      }
  }
  let top = 4.7 + H;
  g.box(0, top, 0, w + 0.9, 0.6, w + 0.9, "#f3e4ca");
  top += 0.6;
  if (main) {
    for (let k = 0; k < 3; k++) g.box(0, top + k * 1.9, 0, w - 1.4 - k * 1.7, 1.9, w - 1.4 - k * 1.7, k % 2 ? wall : c, k % 2 ? BRICK : PLAIN);
    g.cyl(0, top + 5.7, 0, 0.35, 0.12, 9, 5, "#e8c479");
    g.box(0, top + 14.7, 0, 0.9, 0.9, 0.9, "#ff7a55", PLAIN, 0.1);
    top += 16;
  } else if (n % 4 === 0) {
    g.cyl(0, top, 0, 2.3, 2.1, 3, 8, wall, BRICK);
    g.cyl(0, top + 3, 0, 2.7, 0.1, 3, 8, c);
    top += 6;
  } else if (n % 4 === 1) {
    g.roof(0, top, 0, w + 0.8, 3.4, w + 0.8, c, 0.4);
    top += 3.4;
  } else {
    g.box(0, top, 0, w, 0.9, w, c);
    g.box(-2, top + 0.9, -1.6, 2.4, 1.6, 2.4, "#eadcc4");
    if (n % 4 === 2) {
      // a water tank on legs
      for (const [a, b] of [[1, 1], [3, 1], [1, 3], [3, 3]]) g.box(a, top + 0.9, b - 1, 0.25, 1.6, 0.25, "#4a3a4c");
      g.cyl(2, top + 2.5, 1, 1.5, 1.5, 2.2, 8, "#a8674c");
      g.cyl(2, top + 4.7, 1, 1.7, 0.1, 1, 8, c);
    } else for (let k = 0; k < 3; k++) g.box(1.6, top + 1.2, -2 + k * 2, 3, 0.15, 1.5, "#4866a8", PLAIN, 0, 0);
    top += 3;
  }
  return { geo: g.done(), height: top };
}

export function island(world: World, repos: RepoInfo[]) {
  const group = new THREE.Group();
  group.position.copy(ISLAND);
  const dim = Math.max(4, Math.ceil(Math.sqrt(repos.length + 3)));
  const mid = (dim - 1) / 2;
  const cells = Array.from({ length: dim * dim }, (_, i) => ({ i: i % dim, j: Math.floor(i / dim) }));
  const far = (c: (typeof cells)[number]) => (c.i - mid) ** 2 + (c.j - mid + 0.4) ** 2 + (c.i * 7 + c.j * 3) * 0.001;
  const lots = [...cells].sort((a, b) => far(a) - far(b));
  const S = (dim * LOT) / 2 + 2.4;

  // the island itself: a brick quay, steps, a towpath, streets between lots
  const g = new Geo();
  const r = dice(88);
  g.box(0, -4, 0, S * 2 + 3, 5.2, S * 2 + 3, "#d9c3a2", STONE);
  g.box(0, -4, 0, S * 2, 8, S * 2, "#c86f59", BRICK);
  g.box(0, 4, 0, S * 2 + 0.8, 0.5, S * 2 + 0.8, "#f3e4ca", STONE);
  g.box(0, 4.5, 0, S * 2 - 1.4, 0.06, S * 2 - 1.4, "#8d8797");
  for (let s = 0; s < 2; s++)
    for (let k = 0; k < dim * 2; k++) {
      const u = -S + 4 + k * ((S * 2 - 8) / (dim * 2 - 1));
      if (s) g.box(S + 0.05, 0.2, u, 0.3, 2.6, 1.7, "#4c2c3c");
      else g.box(u, 0.2, S + 0.05, 1.7, 2.6, 0.3, "#4c2c3c");
    }
  for (let k = 0; k < 6; k++) g.box(-S + 5, 1.2, S + 1.5 - k * 0.1, 5, 3.4 - k * 0.55, 0.6 + k * 0.7, "#f3e4ca", STONE);
  const at = (c: { i: number; j: number }) => [(c.i - mid) * LOT, (c.j - mid) * LOT] as const;
  for (let i = 1; i < dim; i++)
    for (let u = -S + 3; u < S - 3; u += 3) {
      const v = (i - mid - 0.5) * LOT;
      g.box(v, 4.57, u, 0.18, 0.04, 1.5, "#f1e7d4");
      g.box(u, 4.57, v, 1.5, 0.04, 0.18, "#f1e7d4");
    }
  lots.forEach((c, n) => {
    const [x, z] = at(c);
    g.box(x + LOT / 2 - 0.9, 4.6, z + LOT / 2 - 0.9, 0.2, 3, 0.2, "#34303f");
    g.box(x + LOT / 2 - 0.9, 7.6, z + LOT / 2 - 0.9, 0.7, 0.8, 0.7, "#ffe6b0", PLAIN, 0.12);
    if (n < repos.length) return;
    // a garden where nothing has been built yet
    g.box(x, 4.5, z, 12.4, 0.5, 12.4, "#d9cab8", STONE);
    g.box(x, 5, z, 11.6, 0.1, 11.6, "#7fb35e", LEAF);
    g.box(x, 5.05, z, 1.5, 0.12, 11.6, "#ead9b6");
    g.box(x, 5.05, z, 11.6, 0.12, 1.5, "#ead9b6");
    g.cyl(x, 5, z, 1.9, 1.9, 0.7, 10, "#efe0c6", STONE);
    g.cyl(x, 5.7, z, 1.5, 1.5, 0.1, 10, "#7cc6dc");
    for (const [a, b] of [[-3.6, -3.6], [3.6, -3.4], [-3.4, 3.6], [3.6, 3.6]]) {
      const k = 0.8 + r() * 0.6;
      g.cyl(x + a, 5, z + b, 0.28, 0.2, 2 * k, 5, "#7c5c4c");
      const m = new THREE.Matrix4().makeRotationY(r() * 3).setPosition(x + a, 5 + 3.3 * k, z + b);
      g.add(new THREE.IcosahedronGeometry(1.75 * k, 0), ["#5f9a4c", "#7db45c", "#4c8148"][Math.floor(r() * 3)], LEAF, 0, m);
    }
  });
  const ground = new THREE.Mesh(g.done(), world.material);
  ground.castShadow = ground.receiveShadow = true;
  group.add(ground);

  const buildings: Building[] = repos.map((repo, n) => {
    const { geo, height } = building(repo, n);
    const mesh = new THREE.Mesh(geo, world.material);
    const [x, z] = at(lots[n]);
    mesh.position.set(x, 4.5, z);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData = { kind: "repo", name: repo.name };
    group.add(mesh);
    return { repo, mesh, height };
  });

  // the marker over the chosen one: a spinning gem
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb45e") }));
  gem.scale.y = 1.4;
  gem.visible = false;
  group.add(gem);

  let chosen = "";
  let matches: Set<string> | null = null;
  const actor: Actor = {
    group,
    targets: buildings.map((b) => b.mesh),
    tick(t, dt) {
      let moved = false;
      for (const b of buildings) {
        const want = matches && !matches.has(b.repo.name) ? -b.height - 1 : b.repo.name === chosen ? 3.2 : 0;
        const y = b.mesh.position.y - 4.5;
        if (Math.abs(y - want) > 0.02) {
          b.mesh.position.y = 4.5 + (dt ? y + (want - y) * (1 - Math.exp(-dt * 9)) : want);
          moved = true;
        }
        if (b.repo.name === chosen) gem.position.set(b.mesh.position.x, b.mesh.position.y + b.height + 3.2 + Math.sin(t * 2.4) * 0.5, b.mesh.position.z);
      }
      gem.rotation.y = t * 1.8;
      if (moved) world.shadows();
    },
  };
  return {
    actor,
    buildings,
    choose(name: string) {
      chosen = name;
      gem.visible = buildings.some((b) => b.repo.name === name);
    },
    /** the buildings that don't match sink into the quay */
    filter(names: Set<string> | null) {
      matches = names;
    },
    /** close on one of them, from the river side */
    shot(name: string): Shot | null {
      const b = buildings.find((x) => x.repo.name === name);
      if (!b) return null;
      const p = b.mesh.position.clone().add(ISLAND);
      const reach = 24 + b.height * 0.9;
      return { eye: [p.x - reach * 0.5, 9 + b.height * 0.95, p.z + reach], look: [p.x + reach * 0.3, 4 + b.height * 0.5, p.z], fov: 40 };
    },
    top(name: string) {
      const b = buildings.find((x) => x.repo.name === name);
      return b ? b.mesh.position.clone().add(ISLAND).add(new THREE.Vector3(0, b.height + 5.5, 0)) : null;
    },
  };
}
export type Island = ReturnType<typeof island>;
