import type { Bus } from "./voices";
import samples from "./contacts.json";

// Kenney Vleugels, UI SFX set (CC0), switch24, 33, 17, 13, 4, 35, 37, 12.
// https://opengameart.org/content/51-ui-sound-effects-buttons-switches-and-clicks
// Trimmed to the contact, band-limited and faded. Each string holds a
// mono 16 kHz clip with square-root companding, 26–95 ms. Keeping these
// with the lazy audio module avoids a fetch or codec delay on first use.
export type Contact = keyof typeof samples;
const clips = new WeakMap<BaseAudioContext, Map<Contact, AudioBuffer>>();

function clip(ctx: BaseAudioContext, name: Contact) {
  let bank = clips.get(ctx);
  if (!bank) {
    bank = new Map();
    clips.set(ctx, bank);
  }
  let buffer = bank.get(name);
  if (!buffer) {
    const bytes = atob(samples[name]);
    buffer = ctx.createBuffer(1, bytes.length, 16000);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bytes.length; i++) {
      const x = (bytes.charCodeAt(i) - 128) / 127;
      data[i] = x * Math.abs(x);
    }
    bank.set(name, buffer);
  }
  return buffer;
}

export function contact(bus: Bus, name: Contact, at: number, level: number, rate: number) {
  const { ctx } = bus;
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = clip(ctx, name);
  source.playbackRate.value = rate;
  gain.gain.value = level;
  source.connect(gain);
  gain.connect(bus.out);
  source.start(at);
  source.stop(at + source.buffer.duration / rate);
}
