/** A felt bass and a pair of electric piano tines, resolving the flight in A.
 *
 * Called from inside a user gesture (or with `onlyIfAllowed`, wherever the
 * browser still lets the page play sound). A touch `pointerdown` isn't
 * an activation event, so a context born suspended waits for the release
 * (pointerup / touchend / click) to resume, then plays.
 */
import { ambientAudio } from "@/lib/sfx/gate";

/** Works with a live context and with the offline recorder. */
export function chord(ctx: BaseAudioContext, dest: AudioNode, t0: number) {
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.setValueAtTime(1100, t0);
  damp.frequency.exponentialRampToValueAtTime(3800, t0 + 0.23);
  damp.frequency.exponentialRampToValueAtTime(910, t0 + 1.65);
  damp.connect(dest);
  // A short pitch drop on contact and a slightly stretched second
  // harmonic give each strike a bright attack and a soft, beating tail.
  for (const [at, hz, volume, length] of [
    [0, 110, 0.024, 1.86],
    [0.018, 220, 0.014, 1.62],
    [0.065, 329.63, 0.018, 1.52],
    [0.193, 554.37, 0.014, 1.28],
    [0.32, 493.88, 0.009, 1.58],
  ]) {
    for (const [ratio, weight, ring] of [
      [1, 1, 1],
      [1.004, 0.27, 0.87],
      [2.013, 0.29, 0.45],
      [4.12, 0.1, 0.18],
    ]) {
      const start = t0 + at;
      const end = start + length * ring;
      const source = ctx.createOscillator();
      const amp = ctx.createGain();
      source.frequency.setValueAtTime(hz * ratio * 1.013, start);
      source.frequency.exponentialRampToValueAtTime(hz * ratio, start + 0.044);
      amp.gain.value = 0;
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(volume * weight, start + 0.007);
      amp.gain.exponentialRampToValueAtTime(0.00001, end);
      source.connect(amp);
      amp.connect(damp);
      source.start(start);
      source.stop(end + 0.008);
    }
  }
}

/**
 * A context that may sound without a gesture, or null: the browser decides
 * (a first visit usually can't, a page the visitor clicked their way back
 * to, or a site they come to often, usually can). Never waits for a click:
 * in the intro, a click is a skip.
 */
export async function openAudio(): Promise<AudioContext | null> {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  let ctx: AudioContext;
  try {
    ambientAudio();
    ctx = new AC();
  } catch {
    return null;
  }
  if (ctx.state !== "running") {
    // some engines start suspended even where they'd allow it: one try, briefly
    await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => window.setTimeout(r, 400))]);
  }
  if (ctx.state === "running") return ctx;
  void ctx.close().catch(() => {});
  return null;
}

export function playStartupChord({ onlyIfAllowed = false }: { onlyIfAllowed?: boolean } = {}) {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  let ctx: AudioContext;
  try {
    // on iPhone: mixes with the music already playing, and the silent switch silences it
    ambientAudio();
    ctx = new AC();
  } catch {
    return;
  }

  const play = () => {
    chord(ctx, ctx.destination, ctx.currentTime + 0.03);
    window.setTimeout(() => void ctx.close().catch(() => {}), 3600);
  };

  if (ctx.state === "running") {
    play();
    return;
  }
  // outside a gesture (a boot after Restart reloaded the page): now or never, never on a later click
  if (onlyIfAllowed) {
    void ctx.close().catch(() => {});
    return;
  }

  // born suspended (touch pointerdown): resume on the release gesture
  const events = ["pointerup", "touchend", "click", "keydown"] as const;
  let settled = false;
  const resume = () => {
    if (settled) return;
    settled = true;
    events.forEach((e) => window.removeEventListener(e, resume, true));
    ctx
      .resume()
      .then(play)
      .catch(() => void ctx.close().catch(() => {}));
  };
  events.forEach((e) => window.addEventListener(e, resume, { capture: true, once: true }));
  // nobody let go in time: drop it rather than chime late
  window.setTimeout(() => {
    if (settled) return;
    settled = true;
    events.forEach((e) => window.removeEventListener(e, resume, true));
    void ctx.close().catch(() => {});
  }, 1200);
}
