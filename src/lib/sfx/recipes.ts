import type { SoundKind, SoundOpts } from "./kinds";
import {
  bell,
  breath,
  motor,
  impact,
  pluck,
  rng,
  thump,
  GLASS,
  BELL,
  SHARD,
  type Bus,
  type Material,
  type Partials,
} from "./voices";

export type PlayOpts = SoundOpts & { gain?: number; seed?: number };

// A felt hammer on a tine. The second mode beats against the first,
// then the short metallic partials die away, leaving the fundamental.
export const TINE: Partials = [
  [1, 1, 1],
  [1.006, 0.32, 0.82],
  [2.017, 0.29, 0.49],
  [3.96, 0.14, 0.19],
  [6.23, 0.09, 0.13],
];
const BOWL: Partials = [
  [1, 1, 1],
  [1.49, 0.28, 0.8],
  [2.03, 0.22, 0.36],
  [3.71, 0.14, 0.28],
];
const SPRING: Partials = [
  [1, 0.78, 1],
  [1.122, 0.49, 0.79],
  [1.96, 0.35, 0.34],
  [3.42, 0.19, 0.25],
];

// Match perceived levels across the short transients and sustained notes.
// The repeated keys and pointer sounds sit behind single confirmations.
const TRIM: Partial<Record<SoundKind, number>> = {
  tick: 1.55,
  brick: 1.4,
  tap: 1.26,
  key: 1.17,
  menu: 1.35,
  lift: 1.35,
  space: 1.3,
  carriage: 0.68,
  ding: 0.77,
  dawn: 0.65,
  dusk: 0.6,
  shutdown: 0.56,
  mend: 0.65,
  error: 0.72,
  chime: 0.77,
  close: 0.83,
  glass: 0.82,
};

export function play(b: Bus, kind: SoundKind, at: number, o: PlayOpts = {}) {
  const r = rng(o.seed ?? 0.5);
  const pressure = Math.min(1, Math.max(0, o.amount ?? 0.5));
  const volume = (o.gain ?? 1) * (TRIM[kind] ?? 1) * (0.93 + r() * 0.13);
  const drift = 0.975 + r() * 0.05;
  // Offsets and lengths in milliseconds. Pitch jitter is shared by the
  // moving parts of the same object. Tuned notes stay in key.
  const hit = (material: Material, ms: number, hz: number, level: number, length: number) =>
    impact(b, material, at + ms / 1000, hz * drift, level * volume, length / 1000, r());
  const note = (ms: number, hz: number, level: number, length: number, modes: Partials = TINE) =>
    bell(b, {
      at: at + ms / 1000,
      f: hz,
      level: level * volume,
      decay: length / 1000,
      partials: modes,
      room: length > 200 ? 0.28 : 0,
      cutoff: 4300,
    });
  const slide = (ms: number, from: number, to: number, level: number, length: number, peak = 0.35) =>
    breath(b, {
      at: at + ms / 1000,
      dur: length / 1000,
      f0: from * drift,
      f1: to * drift,
      level: level * volume,
      peak,
      offset: r(),
    });
  const roll = (ms: number, from: number, to: number, level: number, length: number) =>
    motor(b, {
      at: at + ms / 1000,
      dur: length / 1000,
      f0: from * drift,
      f1: to * drift,
      level: level * volume,
      wobble: 0.024,
      cutoff: 980,
      type: "triangle",
    });
  const bass = (ms: number, hz: number, level: number, length: number) =>
    thump(b, {
      at: at + ms / 1000,
      f: hz * drift,
      level: level * volume,
      decay: length / 1000,
      drop: 0.51,
      cutoff: 780,
    });
  const soft = (ms: number, hz: number, level: number, length: number) =>
    pluck(b, {
      at: at + ms / 1000,
      f: hz,
      level: level * volume,
      attack: 0.019,
      decay: length / 1000,
      bright: 0.18,
      cutoff: 1600,
      room: 0.38,
      type: "triangle",
    });
  const ratchet = (ms: number, count: number, spacing: number, hz: number, level: number) => {
    for (let i = 0; i < count; i++) {
      hit("steel", ms + i * spacing + r() * 2, hz * (1 - i * 0.035), level * (1 - (0.6 * i) / count), 23);
    }
  };
  switch (kind) {
    case "tap":
      hit("maple", 0, 515, 0.022, 49);
      hit("felt", 12, 213, 0.016, 55);
      return;
    case "tick":
      hit("enamel", 0, 1080, 0.011, 24);
      hit("maple", 7, 486, 0.009, 30);
      return;
    case "select":
      hit("keycap", 0, 570, 0.018, 46);
      note(12, 554.37, 0.012, 138, BOWL);
      return;
    case "toggle":
      hit("steel", 0, 972, 0.014, 32);
      hit("enamel", 28, 468, 0.028, 72);
      hit("felt", 39, 196, 0.021, 76);
      return;
    case "on":
      hit("keycap", 0, 645, 0.02, 43);
      hit("steel", 27, 1010, 0.013, 39);
      note(31, 739.99, 0.012, 205);
      return;
    case "off":
      hit("steel", 0, 903, 0.012, 33);
      hit("felt", 29, 233, 0.036, 95);
      hit("maple", 38, 367, 0.015, 68);
      return;
    case "open":
      hit("enamel", 0, 363, 0.023, 50);
      slide(1, 380, 1620, 0.029, 129);
      note(32, 369.99, 0.018, 236);
      hit("maple", 91, 786, 0.011, 39);
      return;
    case "close":
      slide(0, 1290, 285, 0.028, 112);
      hit("felt", 65, 230, 0.032, 115);
      hit("keycap", 74, 538, 0.011, 36);
      return;
    case "launch":
      // The sound of each app's object coming to life.
      hit("maple", 0, 292, 0.027, 80);
      switch (o.variant) {
        case "work":
          roll(6, 88, 232, 0.015, 220);
          ratchet(110, 3, 27, 950, 0.016);
          note(185, 554.37, 0.011, 226);
          return;
        case "writing":
          slide(8, 870, 3520, 0.031, 96);
          slide(59, 2660, 510, 0.038, 147);
          hit("maple", 153, 265, 0.022, 88);
          note(172, 440, 0.012, 244, BOWL);
          return;
        case "atlas":
          slide(5, 300, 1550, 0.032, 275);
          note(18, 293.66, 0.018, 425, BOWL);
          note(108, 659.25, 0.009, 345, GLASS);
          return;
        case "now":
          hit("keycap", 34, 617, 0.023, 56);
          roll(39, 112, 185, 0.018, 257);
          note(110, 329.63, 0.016, 300);
          note(137, 493.88, 0.01, 310);
          return;
        case "contact":
          slide(11, 540, 2170, 0.04, 165);
          ratchet(33, 5, 21, 860, 0.013);
          hit("felt", 147, 174, 0.034, 111);
          note(158, 987.77, 0.009, 300, BELL);
          return;
        case "terminal":
          hit("keycap", 26, 702, 0.024, 52);
          hit("keycap", 75, 468, 0.021, 45);
          note(107, 369.99, 0.013, 154, SPRING);
          return;
        case "admin":
          hit("steel", 17, 593, 0.025, 67);
          slide(32, 1050, 380, 0.027, 120);
          hit("enamel", 121, 293, 0.029, 96);
          return;
        default:
          soft(12, 220, 0.023, 361);
          note(53, 369.99, 0.015, 385);
          note(137, 554.37, 0.012, 317);
          return;
      }
    case "success":
      hit("maple", 0, 432, 0.019, 66);
      note(4, 440, 0.018, 301);
      note(72, 659.25, 0.013, 459);
      soft(114, 554.37, 0.013, 363);
      return;
    case "copy":
      slide(0, 1280, 3020, 0.024, 75);
      hit("keycap", 6, 810, 0.018, 42);
      hit("maple", 49, 611, 0.023, 72);
      return;
    case "send":
      hit("felt", 0, 194, 0.037, 126);
      slide(29, 440, 3400, 0.035, 277, 0.52);
      note(184, 369.99, 0.014, 401);
      note(244, 554.37, 0.013, 461);
      return;
    case "error":
      hit("enamel", 0, 238, 0.028, 144);
      note(6, 246.94, 0.014, 224, SPRING);
      hit("felt", 96, 169, 0.037, 155);
      return;
    case "trash":
      slide(0, 920, 3710, 0.033, 83);
      slide(28, 2630, 630, 0.035, 123);
      hit("enamel", 109, 355, 0.021, 64);
      hit("felt", 160, 154, 0.024, 84);
      return;
    case "snap":
      slide(0, 562, 1780, 0.028, 48);
      hit("steel", 28, 572, 0.023, 61);
      hit("felt", 35, 189, 0.031, 77);
      return;
    case "page":
      slide(0, 950, 3520, 0.038, 82, 0.6);
      slide(45, 2650, 530, 0.047, 133, 0.18);
      hit("felt", 134, 312, 0.017, 59);
      return;
    case "shutdown":
      soft(0, 369.99, 0.021, 660);
      soft(116, 277.18, 0.016, 860);
      note(198, 220, 0.017, 1120);
      roll(254, 129, 54, 0.015, 957);
      hit("enamel", 901, 321, 0.016, 99);
      return;
    case "menu":
      hit("maple", 0, 477, 0.021, 78);
      hit("enamel", 17, 874, 0.012, 44);
      slide(0, 471, 1420, 0.02, 101);
      return;
    case "lift":
      hit("felt", 0, 246, 0.021, 57);
      slide(0, 510, 2160, 0.033, 84, 0.27);
      return;
    case "drop":
      bass(0, 240, 0.021 + pressure * 0.021, 107);
      hit("maple", 3, 394, 0.012 + pressure * 0.013, 70);
      hit("felt", 43 + pressure * 15, 181, 0.01 + pressure * 0.012, 99);
      return;
    case "dawn":
      soft(0, 220, 0.02, 1175);
      note(85, 329.63, 0.014, 984, BOWL);
      note(248, 493.88, 0.012, 1100);
      slide(16, 310, 1700, 0.012, 857);
      return;
    case "dusk":
      note(0, 369.99, 0.012, 937, BOWL);
      soft(89, 277.18, 0.018, 934);
      soft(126, 164.81, 0.023, 1113);
      slide(0, 1370, 345, 0.017, 757);
      return;
    case "key":
      hit("felt", 0, 226, 0.014, 51);
      hit("keycap", 3, 470 + r() * 146, 0.014, 42);
      hit("keycap", 32 + r() * 9, 773, 0.006, 26);
      return;
    case "enter":
      hit("keycap", 0, 315, 0.022, 66);
      hit("steel", 4, 768, 0.009, 36);
      hit("felt", 13, 152, 0.026, 72);
      hit("keycap", 53, 441, 0.01, 33);
      return;
    case "complete":
      hit("keycap", 0, 485, 0.012, 33);
      hit("keycap", 19, 691, 0.012, 31);
      note(31, 739.99, 0.009, 83);
      return;
    case "chime":
      note(0, 440, 0.017, 790, BOWL);
      note(214, 554.37, 0.016, 890, BOWL);
      soft(233, 277.18, 0.014, 960);
      return;
    case "type":
      // Key lever, metal slug, rubber platen, escapement.
      hit("maple", 0, 341, 0.015, 53);
      hit("steel", 8, 951 + r() * 160, 0.018, 62);
      hit("felt", 10, 176, 0.025, 67);
      hit("steel", 35 + r() * 7, 605, 0.009, 34);
      return;
    case "space":
      hit("maple", 0, 254, 0.017, 69);
      hit("steel", 17, 672, 0.011, 43);
      return;
    case "ding":
      hit("steel", 0, 1140, 0.012, 47);
      note(3, 1244.51, 0.012, 1140, BELL);
      note(8, 1237, 0.004, 674, GLASS);
      return;
    case "carriage":
      hit("steel", 0, 664, 0.015, 65);
      ratchet(9, 8, 13, 1423, 0.011);
      slide(2, 1890, 420, 0.025, 155, 0.4);
      hit("felt", 143, 194, 0.034, 98);
      hit("enamel", 148, 426, 0.017, 74);
      return;
    case "seal":
      bass(0, 227, 0.038, 147);
      hit("maple", 4, 296, 0.021, 92);
      slide(115, 410, 2340, 0.027, 125, 0.78);
      hit("felt", 221, 418, 0.014, 71);
      return;
    case "fold":
      slide(0, 776, 3260, 0.043, 88, 0.56);
      slide(47, 2950, 1350, 0.02, 66);
      hit("maple", 86, 630, 0.012, 32);
      return;
    case "flip":
      hit("keycap", 0, 357, 0.018, 82);
      ratchet(53, 4, 24, 1389, 0.012);
      roll(5, 150, 355, 0.013, 218);
      hit("enamel", 216, 332, 0.022, 126);
      return;
    case "seat":
      hit("keycap", 0, 489, 0.027, 54);
      hit("felt", 9, 195, 0.03, 85);
      hit("steel", 33, 1100, 0.008, 54);
      return;
    case "brake":
      roll(0, 366, 68, 0.027, 149);
      slide(2, 2810, 498, 0.024, 136);
      hit("felt", 120, 142, 0.023, 68);
      return;
    case "whirl":
      roll(0, 77, 267, 0.021, 372);
      slide(40, 310, 2030, 0.024, 456);
      hit("steel", 38, 627, 0.011, 49);
      return;
    case "sleeve":
      slide(0, 2200, 640, 0.033, 76, 0.18);
      hit("maple", 11, 673, 0.01, 33);
      return;
    case "flap":
      hit("keycap", 0, 625, 0.012, 38);
      hit("keycap", 26 + r() * 9, 428, 0.014, 54);
      hit("felt", 49 + r() * 9, 254, 0.01, 47);
      return;
    case "power":
      hit("enamel", 0, 321, 0.022, 83);
      bass(16, 202, 0.039, 176);
      slide(28, 4240, 960, 0.019, 264);
      roll(42, 95, 147, 0.012, 488);
      return;
    case "disk":
      roll(0, 177, 212, 0.01, 366);
      ratchet(14, 3, 17, 985, 0.013);
      ratchet(103, 2, 14, 730, 0.014);
      hit("steel", 218, 527, 0.013, 80);
      return;
    case "zoom":
      slide(0, 315, 1440, 0.029, 185, 0.51);
      roll(0, 208, 383, 0.012, 178);
      hit("felt", 135, 178, 0.026, 112);
      return;
    case "spin":
      roll(0, 153 + pressure * 178, 83, 0.009 + 0.011 * pressure, 224 + pressure * 593);
      slide(0, 860 + pressure * 1720, 495, 0.02, 213 + pressure * 640, 0.12);
      for (let i = 0; i < 4; i++)
        hit("enamel", i * i * 29, 788 - i * 70, (0.011 - i * 0.002) * (0.5 + pressure), 39);
      return;
    case "stop":
      hit("felt", 0, 179, 0.034, 77);
      hit("enamel", 9, 470, 0.018, 43);
      return;
    case "glass":
      hit("maple", 0, 899, 0.012, 33);
      note(2, 880, 0.013, 1410, GLASS);
      note(10, 885.1, 0.005, 1058, BOWL);
      return;
    case "shutter":
      hit("steel", 0, 1331, 0.016, 42);
      slide(0, 3170, 1080, 0.036, 71);
      hit("keycap", 51, 385, 0.023, 62);
      hit("steel", 63, 897, 0.014, 44);
      return;
    case "pin":
      slide(0, 1110, 2860, 0.026, 42);
      hit("felt", 22, 216, 0.024, 99);
      note(27, 739.99, 0.011, 228, SPRING);
      return;
    case "stamp":
      bass(1, 270, 0.035, 106);
      hit("maple", 4, 447, 0.026, 82);
      slide(5, 1920, 517, 0.028, 79);
      return;
    case "card":
      slide(0, 880, 3540, 0.029, 64);
      hit("keycap", 26, 801, 0.012, 47);
      return;
    case "shatter":
      hit("enamel", 0, 874, 0.023, 73);
      for (let i = 0; i < 6; i++)
        note(i * 23 + r() * 17, 795 + r() * 1600, 0.009 - i * 0.0009, 212 - i * 13, SHARD);
      slide(16, 3820, 830, 0.02, 244);
      return;
    case "mend":
      slide(0, 361, 2971, 0.025, 430, 0.88);
      for (let i = 0; i < 5; i++) note(i * 73, 1620 - i * 225, 0.005 + i * 0.001, 282, SHARD);
      hit("enamel", 363, 428, 0.017, 90);
      note(375, 554.37, 0.015, 1221, GLASS);
      soft(414, 369.99, 0.017, 857);
      return;
    case "brick":
      hit("maple", 0, 468, 0.012, 49);
      hit("enamel", 5, 817, 0.011, 42);
      return;
    case "hour":
      hit("steel", 0, 733, 0.009, 42);
      note(10, 493.88, 0.01, 284, BOWL);
      return;
    case "unlock":
      hit("steel", 0, 896, 0.017, 74);
      ratchet(39, 3, 21, 731, 0.014);
      slide(79, 1700, 415, 0.031, 126);
      hit("enamel", 156, 312, 0.028, 113);
      hit("felt", 203, 202, 0.021, 89);
      return;
  }
}
/** how long each sound rings (for offline rendering and tests) */
export const LENGTH: Record<SoundKind, number> = {
  tap: 0.08,
  tick: 0.06,
  select: 0.3,
  toggle: 0.25,
  on: 0.3,
  off: 0.25,
  open: 0.45,
  close: 0.3,
  launch: 0.5,
  success: 0.6,
  copy: 0.2,
  send: 0.75,
  error: 0.4,
  trash: 0.25,
  snap: 0.12,
  page: 0.2,
  shutdown: 1.6,
  menu: 0.12,
  lift: 0.1,
  drop: 0.2,
  dawn: 1.5,
  dusk: 1.3,
  key: 0.08,
  enter: 0.1,
  complete: 0.12,
  chime: 1.4,
  type: 0.08,
  space: 0.08,
  ding: 1.3,
  carriage: 0.35,
  seal: 0.4,
  fold: 0.12,
  flip: 0.45,
  seat: 0.1,
  brake: 0.2,
  whirl: 0.55,
  sleeve: 0.08,
  flap: 0.2,
  power: 0.6,
  disk: 0.45,
  zoom: 0.35,
  spin: 0.95,
  stop: 0.08,
  glass: 1.7,
  shutter: 0.12,
  pin: 0.33,
  stamp: 0.12,
  card: 0.08,
  shatter: 0.4,
  mend: 1.8,
  brick: 0.05,
  hour: 0.33,
  unlock: 0.3,
};
