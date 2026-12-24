import type { SoundKind, SoundOpts } from "./kinds";
import { contact, type Contact } from "./contact";
import { bell, breath, pluck, rng, type Bus } from "./voices";

export type PlayOpts = SoundOpts & { gain?: number; seed?: number };

// One short press for a launch, with a different switch under each icon.
const launches = new Map<string, [Contact, number]>([
  ["work", ["switch", 0.86]],
  ["writing", ["felt", 0.89]],
  ["atlas", ["press", 0.8]],
  ["now", ["latch", 0.93]],
  ["contact", ["clack", 0.91]],
  ["terminal", ["snap", 0.72]],
  ["admin", ["clack", 0.76]],
]);

export function play(b: Bus, kind: SoundKind, at: number, o: PlayOpts = {}) {
  const random = rng(o.seed ?? 0.5);
  const gain = (o.gain ?? 1) * (0.93 + random() * 0.11);
  const weight = Math.max(0, Math.min(1, o.amount ?? 0.5));
  const drift = 0.975 + random() * 0.05;
  // Offsets and lengths in ms. The two parts of a switch move together.
  const touch = (sound: Contact, level: number, rate = 1, delay = 0) =>
    contact(b, sound, at + delay / 1000, level * gain, rate * drift);
  const brush = (hz: number, level: number, ms: number, delay = 0) =>
    breath(b, {
      at: at + delay / 1000,
      dur: ms / 1000,
      level: level * gain,
      f0: hz * drift,
      q: 0.55,
      offset: random(),
      peak: 0.24,
    });
  const tone = (hz: number, level: number, ms: number, delay = 0) =>
    pluck(b, {
      at: at + delay / 1000,
      f: hz,
      level: level * gain,
      attack: 0.009,
      decay: ms / 1000,
      bright: 0.03,
      cutoff: 1600,
    });
  switch (kind) {
    case "tap":
      return touch("snap", 0.017, 0.85);
    case "tick":
      return touch("tick", 0.009, 0.95);
    case "select":
      return touch("press", 0.02, 0.94);
    case "toggle":
      return touch("switch", 0.026, 0.9);
    case "on":
      return touch("clack", 0.023, 0.98);
    case "off":
      return touch("clack", 0.02, 0.72);
    case "open":
      return touch("press", 0.024, 0.79);
    case "close":
      return touch("felt", 0.021, 0.71);
    case "menu":
      return touch("snap", 0.016, 0.72);
    case "launch": {
      const [name, rate] = launches.get(o.variant ?? "") ?? ["press", 0.72];
      return touch(name, 0.026, rate);
    }
    case "success":
      tone(493.88, 0.008, 225);
      return tone(739.99, 0.006, 230, 65);
    case "copy":
      touch("tick", 0.016, 0.86);
      return touch("snap", 0.011, 0.92, 34);
    case "send":
      brush(1400, 0.018, 164);
      return tone(659.25, 0.007, 250, 57);
    case "error":
      touch("felt", 0.028, 0.77);
      return touch("felt", 0.019, 0.69, 78);
    case "trash":
      brush(1330, 0.016, 100);
      return touch("felt", 0.018, 0.75, 54);
    case "snap":
      return touch("latch", 0.022, 1.05);
    case "page":
      brush(1900, 0.017, 112);
      return brush(980, 0.013, 116, 43);
    case "shutdown":
      tone(329.63, 0.011, 420);
      return tone(220, 0.013, 570, 90);
    case "lift":
      return touch("tick", 0.014, 0.72);
    case "drop":
      return touch("felt", 0.014 + weight * 0.015, 0.88 - weight * 0.15);
    case "dawn":
      return brush(1640, 0.013, 222);
    case "dusk":
      return brush(860, 0.016, 251);

    case "key":
      return touch(random() > 0.5 ? "press" : "felt", 0.012, 0.98 + random() * 0.08);
    case "enter":
      return touch("return", 0.013, 1.02);
    case "complete":
      return touch("switch", 0.019, 1.06);
    case "chime":
      tone(659.25, 0.007, 380);
      return tone(493.88, 0.007, 490, 163);
    case "type":
      touch(random() > 0.5 ? "clack" : "switch", 0.021, 0.89 + random() * 0.1);
      return touch("felt", 0.014, 0.9, 6 + random() * 3);
    case "space":
      return touch("press", 0.011, 0.75);
    case "ding":
      return bell(b, { at, f: 1320, level: 0.004 * gain, decay: 0.38, cutoff: 2900 });
    case "carriage":
      brush(950, 0.019, 119);
      return touch("latch", 0.014, 0.97, 52);
    case "seal":
      return touch("felt", 0.029, 0.62);
    case "fold":
      return brush(1600, 0.011, 95);

    case "flip":
      touch("latch", 0.018, 0.86);
      return touch("switch", 0.012, 0.75, 105);
    case "seat":
      return touch("return", 0.02, 1.08);
    case "brake":
      return brush(760, 0.018, 96);
    case "whirl":
      return brush(1060, 0.014, 172);
    case "sleeve":
      return brush(1640, 0.012, 65);
    case "flap":
      touch("snap", 0.01);
      return touch("press", 0.009, 1.14, 20 + random() * 7);
    case "clatter":
      // the magnets run across it: thick at first, then the last few
      for (let i = 0; i < 22; i++) touch(i % 3 ? "tick" : "snap", (0.0055 + random() * 0.004) * (1 - i / 34), 1.15 + random() * 0.5, i * i * 1.15 + random() * 22);
      return;
    case "power":
      return touch("switch", 0.022, 0.68);
    case "disk":
      touch("tick", 0.012, 1.05);
      return touch("tick", 0.008, 0.85, 42);
    case "zoom":
      return brush(800, 0.019, 110);
    case "spin":
      return brush(880 + weight * 410, 0.009 + weight * 0.009, 100 + weight * 118);
    case "stop":
      return touch("felt", 0.017, 0.86);
    case "glass":
      touch("tick", 0.014);
      return bell(b, { at, f: 1046.5, level: 0.003 * gain, decay: 0.18, cutoff: 2300 });
    case "shutter":
      return touch("latch", 0.022, 0.92);
    case "pin":
      return touch("snap", 0.019, 0.81);
    case "stamp":
      return touch("felt", 0.027, 0.7);
    case "card":
      return brush(2130, 0.014, 71);
    case "shatter":
      touch("latch", 0.019, 1.05);
      touch("tick", 0.014, 1.18, 54);
      return touch("clack", 0.011, 1.21, 96);
    case "mend":
      brush(1200, 0.014, 152);
      return touch("press", 0.024, 0.81, 88);
    case "brick":
      return touch("press", 0.012, 1.1);
    case "hour":
      return touch("tick", 0.012, 0.8);
    case "unlock":
      touch("switch", 0.02, 0.92);
      return touch("return", 0.013, 0.85, 54);
  }
}

// Upper bounds in seconds for the offline renderer, including rate variation.
export const LENGTH: Record<SoundKind, number> = {
  tap: 0.04,
  tick: 0.04,
  select: 0.06,
  toggle: 0.07,
  on: 0.06,
  off: 0.08,
  open: 0.07,
  close: 0.09,
  menu: 0.04,
  launch: 0.11,
  success: 0.34,
  copy: 0.07,
  send: 0.35,
  error: 0.18,
  trash: 0.15,
  snap: 0.08,
  page: 0.19,
  shutdown: 0.7,
  lift: 0.05,
  drop: 0.09,
  dawn: 0.25,
  dusk: 0.28,
  key: 0.07,
  enter: 0.1,
  complete: 0.06,
  chime: 0.7,
  type: 0.08,
  space: 0.07,
  ding: 0.51,
  carriage: 0.15,
  seal: 0.1,
  fold: 0.12,
  flip: 0.19,
  seat: 0.1,
  brake: 0.12,
  whirl: 0.2,
  sleeve: 0.09,
  flap: 0.08,
  clatter: 0.75,
  power: 0.09,
  disk: 0.08,
  zoom: 0.14,
  spin: 0.25,
  stop: 0.07,
  glass: 0.21,
  shutter: 0.09,
  pin: 0.04,
  stamp: 0.09,
  card: 0.1,
  shatter: 0.15,
  mend: 0.18,
  brick: 0.05,
  hour: 0.04,
  unlock: 0.18,
};
