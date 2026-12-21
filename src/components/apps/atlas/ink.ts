/* The Atlas globe's inks, on their own so the pixel scenes that share the
   palette (pixel3d, the room) don't pull the planet and its landmass in. */

export type RGB = [number, number, number];

export const INK = {
  oceanDeep: [29, 42, 63],
  ocean: [42, 64, 88],
  oceanLit: [62, 92, 113],
  oceanNight: [13, 17, 29],
  oceanNight2: [18, 23, 36],
  grid: [67, 94, 117],
  gridNight: [27, 35, 51],
  landLo: [76, 115, 109],
  land: [116, 161, 139],
  landHi: [177, 201, 164],
  ice: [183, 199, 205],
  iceHi: [245, 239, 223],
  landNight: [37, 54, 68],
  landNight2: [46, 67, 79],
  light: [255, 181, 115],
  lightHot: [255, 235, 197],
} satisfies Record<string, RGB>;
