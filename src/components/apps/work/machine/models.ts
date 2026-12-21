import type { ProjectKind } from "../kind";

/**
 * The machines, one per shelf, built from boxes: a luggable computer for
 * apps, an arcade cabinet for games, a folding workstation for the desktop
 * add-ons, a field terminal for tools and a handheld for experiments.
 *
 * Object space, y up, the screen facing +z. Every screen is 16:10, like the
 * pictures Projects shows, and sits on the front (+z) face of the box behind
 * it, framed by bezel boxes that stand a little proud of it, so the light
 * leaves a real shadow in the recess. Faces can paint details (keys, vents,
 * a coin door) through `faces`, in that face's own u (left to right as you
 * face it) and v (top to bottom; back to front on a top face).
 */

export type Vec3 = [number, number, number];
export type Ramp = "body" | "dark" | "key" | "ember" | "flare";
export type Face = "px" | "nx" | "py" | "ny" | "pz" | "nz";
/** a lit material, an unlit colour (0xAABBGGRR), or the marquee's lights */
export type Paint = Ramp | { emit: number } | "marquee";
export type Box = { a: Vec3; b: Vec3; ramp: Ramp; faces?: Partial<Record<Face, (u: number, v: number) => Paint | null>> };
export type Screen = { x0: number; x1: number; y0: number; y1: number; z: number; tint?: "phosphor" | "pocket" };
export type Model = {
  boxes: Box[];
  screen: Screen;
  /** the turntable: its height and radius */
  floorY: number;
  turn: number;
  /** what the camera looks at, at rest */
  center: Vec3;
};

/* unlit colours, little-endian RGBA as ImageData's Uint32 view reads them */
const rgba = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const LIME = rgba(198, 255, 94);
const EMBER = rgba(255, 184, 107);
const ION = rgba(139, 233, 255);

/** a keyboard seen from above: cols × rows keys with gaps, `hot` keys in ember */
const keys = (cols: number, rows: number, hot: [number, number][] = []) => (u: number, v: number): Paint => {
  const cu = u * cols, cv = v * rows;
  if (cu % 1 < 0.2 || cv % 1 < 0.24) return "dark";
  return hot.some(([c, r]) => (cu | 0) === c && (cv | 0) === r) ? "ember" : "key";
};
/** slots across a face (vents, a speaker) */
const slots = (n: number, u0: number, u1: number, v0: number, v1: number) => (u: number, v: number): Paint | null =>
  u > u0 && u < u1 && v > v0 && v < v1 && ((u - u0) / (u1 - u0)) * n % 1 < 0.5 ? "dark" : null;
const inside = (u: number, v: number, u0: number, u1: number, v0: number, v1: number) => u > u0 && u < u1 && v > v0 && v < v1;

/** a frame of four bezel boxes around a screen, from z to z + depth */
function bezel(s: Screen, outer: [number, number, number, number], depth: number, ramp: Ramp, bottom?: Box["faces"]): Box[] {
  const [x0, x1, y0, y1] = outer;
  const z0 = s.z, z1 = s.z + depth;
  return [
    { a: [x0, s.y1, z0], b: [x1, y1, z1], ramp },
    { a: [x0, y0, z0], b: [x1, s.y0, z1], ramp, faces: bottom },
    { a: [x0, s.y0, z0], b: [s.x0, s.y1, z1], ramp },
    { a: [s.x1, s.y0, z0], b: [x1, s.y1, z1], ramp },
  ];
}

/* A portable luggable. The keyboard unclips from the front and folds
   down, leaving the two drives and inset display in the case. */
const crtScreen: Screen = { x0: -1.32, x1: 0.6, y0: -.26, y1: .94, z: .45 };
const CRT: Model = {
  screen: crtScreen, floorY: -.82, turn: 2.25, center: [0,.16,.28],
  boxes: [
    {a:[-1.6,-.75,-.86],b:[1.6,1.15,.45],ramp:"body",faces:{py:slots(18,.12,.87,.28,.62),px:slots(12,.25,.85,.25,.72)}},
    ...bezel(crtScreen,[-1.43,.71,-.37,1.05],.09,"dark"),
    {a:[.82,-.36,.45],b:[1.48,1.04,.5],ramp:"dark"},
    ...[.37,-.31].map((y):Box=>({a:[.86,y,.5],b:[1.44,y+.61,.54],ramp:"key",faces:{pz:(u,v)=>v>.46&&v<.58?"dark":inside(u,v,.12,.28,.7,.8)?{emit:EMBER}:null}})),
    ...[-1.4,1.1].map((x):Box=>({a:[x,-.82,-.72],b:[x+.3,-.75,.34],ramp:"dark"})),
    ...[-.65,.53].map((x):Box=>({a:[x,1.15,-.27],b:[x+.12,1.47,-.08],ramp:"dark"})),
    {a:[-.65,1.42,-.28],b:[.65,1.54,-.07],ramp:"ember"},
    {a:[-1.4,-.64,.45],b:[1.38,-.46,.46],ramp:"body",faces:{pz:slots(16,.73,.96,.08,.92)}},
    {a:[-1.58,-.82,.48],b:[1.58,-.66,1.69],ramp:"body"},
    {a:[-1.47,-.66,.56],b:[1.47,-.61,1.56],ramp:"dark",faces:{py:keys(17,5,[[0,0],[15,3],[16,3]])}},
  ],
};

/* Twin-stick arcade with a flared base and illuminated marquee. */
const cabScreen: Screen = { x0: -0.58, x1: 0.58, y0: 0.45, y1: 1.175, z: 0.42 };
const CABINET: Model = {
  screen: cabScreen,
  floorY: -1.9,
  turn: 1.55,
  center: [0, -0.15, 0.25],
  boxes: [
    {
      a: [-0.75, -1.9, -0.55], b: [0.75, 1.3, 0.42], ramp: "body",
      faces: {
        pz: (u, v) => {
          if (v > 0.93) return "dark";
          if (inside(u, v, 0.38, 0.62, 0.64, 0.8)) {
            if (inside(u, v, 0.44, 0.47, 0.67, 0.73) || inside(u, v, 0.53, 0.56, 0.67, 0.73)) return { emit: EMBER };
            return "dark";
          }
          return null;
        },
        px: (u, v) => (v > 0.42 && ((u * 10 + v * 7) | 0) % 3 === 0 ? "ember" : null),
        nx: (u, v) => (v > 0.42 && ((u * 10 + v * 7) | 0) % 3 === 0 ? "ember" : null),
      },
    },
    ...[-0.77,0.72].map((x):Box=>({a:[x,-1.85,0.41], b:[x+0.05,1.3,0.48],ramp:"flare"})),
    {a:[-0.81,-0.14,0.42],b:[0.81,-0.06,1],ramp:"ember"},
    {a:[-0.8,-1.9,-0.56],b:[0.8,-1.75,0.45],ramp:"dark"},
    {a:[-.86,1.76,-.66],b:[.86,1.85,.68],ramp:"flare"},
    {a:[-.86,1.22,-.66],b:[.86,1.3,.68],ramp:"ember"},
    {a:[-.82,-1.68,.42],b:[.82,-1.61,.48],ramp:"flare"},
    ...[-.65,.52].map((x):Box=>({a:[x,-1.54,.42],b:[x+.13,-.25,.48],ramp:"dark", faces:{pz:(_,v)=>v%.12<.035?{emit:EMBER}:null}})),
    {a:[.4,.2,.79],b:[.45,.32,.84],ramp:"dark"},
    {a:[.37,.32,.76],b:[.48,.42,.87],ramp:"key"},
    ...bezel(cabScreen, [-0.75, 0.75, 0.2, 1.3], 0.08, "dark"),
    { a: [-0.8, 1.3, -0.62], b: [0.8, 1.76, 0.6], ramp: "body", faces: { pz: (u, v) => (inside(u, v, 0.04, 0.96, 0.14, 0.86) ? "marquee" : null) } },
    {
      a: [-0.8, -0.06, 0.42], b: [0.8, 0.2, 1.0], ramp: "body",
      faces: {
        py: (u, v) => {
          const dot = (cu: number, cv: number, r: number) => (u - cu) ** 2 * 3 + (v - cv) ** 2 < r * r;
          if (dot(0.22, 0.5, 0.2)) return "dark";
          if (dot(0.55, 0.38, 0.11)) return "flare";
          if (dot(0.68, 0.6, 0.11)) return "ember";
          if (dot(0.82, 0.4, 0.11)) return { emit: ION };
          return null;
        },
      },
    },
    { a: [-0.5, 0.2, 0.66], b: [-0.45, 0.32, 0.71], ramp: "dark" },
    { a: [-0.53, 0.32, 0.63], b: [-0.42, 0.42, 0.74], ramp: "flare" },
  ],
};

/* A folding workstation. Walnut wrist rests, split grilles, open
   hinges and a recessed touchpad give each face its own silhouette. */
const wideScreen: Screen = { x0:-1.4,x1:1.4,y0:-.29,y1:1.46,z:-.65 };
const WIDE: Model = {
  screen:wideScreen, floorY:-.8,turn:2.26,center:[0,.28,.19],
  boxes:[
    {a:[-1.57,-.8,-.94],b:[1.57,-.68,1.23],ramp:"dark"},
    {a:[-1.61,-.72,-.92],b:[1.61,-.57,1.27],ramp:"body",faces:{
      px:slots(5,.25,.42,.18,.8), nx:slots(4,.25,.4,.18,.8),
      pz:(u,v)=>inside(u,v,.83,.88,.3,.7)?{emit:LIME}:null}},
    {a:[-1.31,-.57,-.36],b:[1.31,-.51,.64],ramp:"dark",faces:{py:keys(15,6,[[0,0],[14,2],[14,3]])}},
    {a:[-.41,-.57,.73],b:[.41,-.557,1.17],ramp:"key"},
    {a:[-.39,-.557,.75],b:[.39,-.55,1.15],ramp:"body"},
    ...[-1.54,1.35].map((x):Box=>({a:[x,-.57,-.34],b:[x+.19,-.56,.63],ramp:"body",faces:{py:slots(5,.1,.9,.03,.97)}})),
    ...[-1.36,.87].map((x):Box=>({a:[x,-.57,-.87],b:[x+.49,-.41,-.59],ramp:"dark"})),
    {a:[-1.56,-.44,-.8],b:[1.56,1.61,-.65],ramp:"body",faces:{
      nz:(u,v)=>inside(u,v,.44,.56,.42,.58)?"ember":null}},
    ...bezel(wideScreen,[-1.52,1.52,-.41,1.57],.045,"dark"),
    {a:[-.04,1.49,-.6],b:[.04,1.54,-.59],ramp:"key"},
    {a:[-1.37,-.57,.84],b:[-1.05,-.56,1.14],ramp:"ember"},
  ],
};

/* A field terminal in a steel rack, with a bank of patch sockets and
   raised rocker switches. */
const termScreen: Screen = {x0:-.78,x1:.78,y0:-.12,y1:.855,z:.63,tint:"phosphor"};
const TERMINAL: Model = {
  screen:termScreen,floorY:-1.02,turn:1.93,center:[0,.09,.16],
  boxes:[
    {a:[-1.38,-1.02,-.9],b:[1.38,1.2,.63],ramp:"dark",faces:{py:slots(12,.12,.88,.1,.78),nz:slots(18,.1,.9,.1,.8)}},
    ...bezel(termScreen,[-1,1,-.28,1.04],.13,"body"),
    ...[-1.35,1.07].map((x):Box=>({a:[x,-.96,.63],b:[x+.28,1.13,.77],ramp:"key",faces:{pz:slots(3,.16,.84,.12,.88)}})),
    {a:[-1,-.9,.63],b:[1,-.4,.74],ramp:"body"},
    ...Array.from({length:8},(_,i):Box=>({a:[-.93+.235*i,-.78,.74],b:[-.78+.235*i,-.52,.88],ramp:i<2?"ember":"dark",faces:{pz:()=>i%3?null:{emit:ION}}})),
    ...[-1.31,1.15].map((x):Box=>({a:[x,-.75,.77],b:[x+.16,.93,.91],ramp:"ember"})),
  ],
};

/* Landscape console on a charging stand. */
const pocketScreen: Screen = {x0:-.99,x1:.99,y0:-.46,y1:.7775,z:.16,tint:"pocket"};
const HANDHELD:Model = {
  screen:pocketScreen,floorY:-1.05,turn:2.16,center:[0,.02,0],
  boxes:[
    {a:[-1.18,-.64,-.2],b:[1.18,.95,.16],ramp:"body"},
    ...bezel(pocketScreen,[-1.12,1.12,-.57,.9],.03,"dark"),
    {a:[-.92,-1.05,-.42],b:[.92,-.92,.28],ramp:"dark"},
    {a:[-.74,-.92,-.34],b:[.74,.19,-.18],ramp:"key"},
    ...[-1.84,1.18].map((x):Box=>({a:[x,-.69,-.27],b:[x+.66,1,.17],ramp:x<0?"key":"ember"})),
    {a:[-1.73,.26,.17],b:[-1.28,.39,.27],ramp:"dark"},
    {a:[-1.57,.1,.17],b:[-1.44,.55,.27],ramp:"dark"},
    ...[0,1,2,3].map((i):Box=>{
      const x=1.44+.18*Math.cos(Math.PI*i/2),y=.23+.18*Math.sin(Math.PI*i/2);
      return {a:[x,y,.17],b:[x+.14,y+.14,.26],ramp:i===1?"flare":"dark"};
    }),
  ],
};

export const MODELS: Record<ProjectKind, Model> = { app: CRT, game: CABINET, desktop: WIDE, tool: TERMINAL, lab: HANDHELD };
